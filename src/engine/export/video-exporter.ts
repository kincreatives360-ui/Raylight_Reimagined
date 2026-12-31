import { OffscreenRenderHost } from '@/engine/webgl/OffscreenRenderHost';
import type { CompNode, FrameRate } from '@/model/project-document';
import { useDawStore } from '@/stores/daw-store';

export type VideoCodecId =
  | 'standard-mp4'
  | 'prores-422-hq'
  | 'prores-4444'
  | 'dnxhr-hqx'
  | 'hevc-10bit'
  | 'h264-10bit'
  | 'vp9-10bit';

export interface VideoExportOptions {
  comp: CompNode;
  codec: VideoCodecId;
  fps: FrameRate;
  resolution: '720p' | '1080p' | '4K';
  compression: 'studio' | 'social' | 'web' | 'web-low';
  onProgress?: (pct: number) => void;
}

const BITRATE_MAP: Record<VideoExportOptions['compression'], number> = {
  studio: 18_000_000,
  social: 10_000_000,
  web: 6_000_000,
  'web-low': 3_000_000,
};

const AUDIO_SAMPLE_RATE = 48_000;
const AUDIO_CHANNELS = 2;

export function resolveExportDimensions(
  comp: CompNode,
  resolution: '480p' | '720p' | '1080p' | '4K',
): { width: number; height: number } {
  const targetH = resolution === '4K' ? 2160 : resolution === '1080p' ? 1080 : resolution === '720p' ? 720 : 480;
  const aspect = comp.width / Math.max(1, comp.height);
  const height = targetH;
  const width = Math.round((targetH * aspect) / 2) * 2;
  return { width, height };
}

function dbToGain(db: number): number {
  return db <= -59 ? 0 : Math.pow(10, db / 20);
}

/**
 * Mixes all active unmuted DAW audio clips offline via `OfflineAudioContext`
 * so exported MP4/WebM files include synchronized stereo audio.
 */
async function renderOfflineAudioMix(durationSec: number): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined') return null;
  const daw = useDawStore.getState();
  const hasSolo = daw.tracks.some((t) => t.solo);
  const playableClips: Array<{ url: string; startSec: number; offsetSec: number; durationSec: number; gain: number }> = [];

  for (const track of daw.tracks) {
    if (track.muted || (hasSolo && !track.solo)) continue;
    const trackGain = dbToGain(track.volumeDb) * dbToGain(daw.masterVolumeDb);
    if (trackGain <= 0.0001) continue;
    for (const clip of track.clips) {
      if (!clip.muted && clip.url) {
        playableClips.push({
          url: clip.url,
          startSec: Math.max(0, clip.startSec),
          offsetSec: Math.max(0, clip.offsetSec ?? 0),
          durationSec: Math.max(0.05, clip.durationSec),
          gain: trackGain,
        });
      }
    }
  }

  if (playableClips.length === 0) return null;

  try {
    const length = Math.max(1, Math.ceil(durationSec * AUDIO_SAMPLE_RATE));
    const offlineCtx = new OfflineAudioContext(AUDIO_CHANNELS, length, AUDIO_SAMPLE_RATE);

    await Promise.all(
      playableClips.map(async (clip) => {
        try {
          const res = await fetch(clip.url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          const decoded = await offlineCtx.decodeAudioData(arr);
          const src = offlineCtx.createBufferSource();
          src.buffer = decoded;
          const gainNode = offlineCtx.createGain();
          gainNode.gain.value = clip.gain;
          src.connect(gainNode);
          gainNode.connect(offlineCtx.destination);
          src.start(clip.startSec, clip.offsetSec, clip.durationSec);
        } catch {
          // Skip unreadable clips cleanly
        }
      }),
    );

    return await offlineCtx.startRendering();
  } catch {
    return null;
  }
}

/**
 * Encodes an `AudioBuffer` through WebCodecs `AudioEncoder` into the target muxer.
 */
async function encodeAudioBufferToMuxer(
  audioBuffer: AudioBuffer,
  codecString: string,
  addChunk: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void,
): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return false;

  const config: AudioEncoderConfig = {
    codec: codecString,
    sampleRate: audioBuffer.sampleRate,
    numberOfChannels: audioBuffer.numberOfChannels,
    bitrate: 192_000,
  };
  let encoderError: Error | null = null;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      try {
        addChunk(chunk, meta);
      } catch (error) {
        encoderError = error instanceof Error ? error : new Error(String(error));
      }
    },
    error: (error) => {
      encoderError = error;
    },
  });

  try {
    encoder.configure(config);
    const numChannels = audioBuffer.numberOfChannels;
    const totalSamples = audioBuffer.length;
    const chunkFrames = 4096;
    const planar = new Float32Array(chunkFrames * numChannels);

    for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
      if (encoderError) throw encoderError;
      const frames = Math.min(chunkFrames, totalSamples - offset);
      const slice = frames === chunkFrames ? planar : new Float32Array(frames * numChannels);
      for (let ch = 0; ch < numChannels; ch++) {
        const chData = audioBuffer.getChannelData(ch);
        slice.set(chData.subarray(offset, offset + frames), ch * frames);
      }
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: audioBuffer.sampleRate,
        numberOfFrames: frames,
        numberOfChannels: numChannels,
        timestamp: Math.round((offset / audioBuffer.sampleRate) * 1_000_000),
        data: slice,
      });
      try {
        encoder.encode(audioData);
      } finally {
        audioData.close();
      }
    }

    await encoder.flush();
    if (encoderError) throw encoderError;
    return true;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}

/**
 * Deterministic WebCodecs `VideoEncoder` + `mp4-muxer` / `webm-muxer` exporter with
 * optional offline DAW stereo audio muxing (0 KB initial bundle — dynamically imported).
 */
async function exportWithWebCodecs(
  host: OffscreenRenderHost,
  opts: VideoExportOptions,
  width: number,
  height: number,
  totalFrames: number,
  totalDuration: number,
): Promise<{ blob: Blob; ext: 'mp4' | 'webm' } | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  const isWebM = opts.codec === 'vp9-10bit';
  const candidateVideoCodecs = isWebM
    ? ['vp09.00.10.08', 'vp8']
    : ['avc1.640028', 'avc1.4d002a', 'avc1.42001f'];

  let selectedVideoCodec: string | null = null;
  for (const codecStr of candidateVideoCodecs) {
    const support = await VideoEncoder.isConfigSupported({
      codec: codecStr,
      width,
      height,
      bitrate: BITRATE_MAP[opts.compression],
      framerate: opts.fps,
    }).catch(() => ({ supported: false }));
    if (support.supported) {
      selectedVideoCodec = codecStr;
      break;
    }
  }
  if (!selectedVideoCodec) return null;

  const mixedAudio = await renderOfflineAudioMix(totalDuration);
  let audioConfig: AudioEncoderConfig | null = null;
  if (mixedAudio && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
    const candidate: AudioEncoderConfig = {
      codec: isWebM ? 'opus' : 'mp4a.40.2',
      sampleRate: mixedAudio.sampleRate,
      numberOfChannels: mixedAudio.numberOfChannels,
      bitrate: 192_000,
    };
    const support = await AudioEncoder.isConfigSupported(candidate).catch(() => ({ supported: false }));
    if (support.supported) audioConfig = candidate;
  }
  const canMuxAudio = audioConfig !== null;

  if (isWebM) {
    const { Muxer, ArrayBufferTarget } = await import('webm-muxer');
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: selectedVideoCodec.startsWith('vp09') ? 'V_VP9' : 'V_VP8',
        width,
        height,
        frameRate: opts.fps,
      },
      ...(canMuxAudio && mixedAudio
        ? {
            audio: {
              codec: 'A_OPUS',
              sampleRate: mixedAudio.sampleRate,
              numberOfChannels: mixedAudio.numberOfChannels,
            },
          }
        : {}),
    });

    let encoderError: Error | null = null;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          muxer.addVideoChunk(chunk, meta);
        } catch (error) {
          encoderError = error instanceof Error ? error : new Error(String(error));
        }
      },
      error: (error) => {
        encoderError = error;
      },
    });
    try {
      videoEncoder.configure({
        codec: selectedVideoCodec,
        width,
        height,
        bitrate: BITRATE_MAP[opts.compression],
        framerate: opts.fps,
      });

      const frameDurUs = Math.round((1 / opts.fps) * 1_000_000);
      const keyInterval = Math.max(1, opts.fps * 2);

      for (let i = 0; i < totalFrames; i++) {
        if (encoderError) throw encoderError;
        const t = i / opts.fps;
        const canvas = host.renderFrame(opts.comp, t, width, height);
        const frame = new VideoFrame(canvas, {
          timestamp: Math.round(t * 1_000_000),
          duration: frameDurUs,
        });
        try {
          videoEncoder.encode(frame, { keyFrame: i % keyInterval === 0 });
        } finally {
          frame.close();
        }

        while (videoEncoder.encodeQueueSize > 8) {
          if (encoderError) throw encoderError;
          await new Promise((r) => setTimeout(r, 4));
        }
        opts.onProgress?.(Math.round(((i + 1) / totalFrames) * (canMuxAudio ? 92 : 100)));
        if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
      }

      await videoEncoder.flush();
      if (encoderError) throw encoderError;
    } finally {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    }

    if (canMuxAudio && mixedAudio) {
      await encodeAudioBufferToMuxer(mixedAudio, audioConfig!.codec, (chunk, meta) =>
        muxer.addAudioChunk(chunk, meta),
      );
      opts.onProgress?.(100);
    }

    muxer.finalize();
    return { blob: new Blob([target.buffer], { type: 'video/webm' }), ext: 'webm' };
  }

  // Standard MP4 via mp4-muxer (H.264 + optional AAC audio)
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer');
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    ...(canMuxAudio && mixedAudio
      ? {
          audio: {
            codec: 'aac',
            sampleRate: mixedAudio.sampleRate,
            numberOfChannels: mixedAudio.numberOfChannels,
          },
        }
      : {}),
    fastStart: 'in-memory',
  });

  let encoderError: Error | null = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      try {
        muxer.addVideoChunk(chunk, meta);
      } catch (error) {
        encoderError = error instanceof Error ? error : new Error(String(error));
      }
    },
    error: (error) => {
      encoderError = error;
    },
  });
  try {
    videoEncoder.configure({
      codec: selectedVideoCodec,
      width,
      height,
      bitrate: BITRATE_MAP[opts.compression],
      framerate: opts.fps,
    });

    const frameDurUs = Math.round((1 / opts.fps) * 1_000_000);
    const keyInterval = Math.max(1, opts.fps * 2);

    for (let i = 0; i < totalFrames; i++) {
      if (encoderError) throw encoderError;
      const t = i / opts.fps;
      const canvas = host.renderFrame(opts.comp, t, width, height);
      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(t * 1_000_000),
        duration: frameDurUs,
      });
      try {
        videoEncoder.encode(frame, { keyFrame: i % keyInterval === 0 });
      } finally {
        frame.close();
      }

      while (videoEncoder.encodeQueueSize > 8) {
        if (encoderError) throw encoderError;
        await new Promise((r) => setTimeout(r, 4));
      }
      opts.onProgress?.(Math.round(((i + 1) / totalFrames) * (canMuxAudio ? 92 : 100)));
      if (i % 4 === 0) await new Promise((r) => setTimeout(r, 0));
    }

    await videoEncoder.flush();
    if (encoderError) throw encoderError;
  } finally {
    if (videoEncoder.state !== 'closed') videoEncoder.close();
  }

  if (canMuxAudio && mixedAudio) {
    await encodeAudioBufferToMuxer(mixedAudio, audioConfig!.codec, (chunk, meta) =>
      muxer.addAudioChunk(chunk, meta),
    );
    opts.onProgress?.(100);
  }

  muxer.finalize();
  return { blob: new Blob([target.buffer], { type: 'video/mp4' }), ext: 'mp4' };
}

/**
 * Fallback MediaRecorder exporter for browsers without WebCodecs `VideoEncoder`.
 */
async function exportWithMediaRecorderFallback(
  host: OffscreenRenderHost,
  opts: VideoExportOptions,
  width: number,
  height: number,
  totalFrames: number,
): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const canvas = host.renderFrame(opts.comp, 0, width, height);
  const stream = canvas.captureStream(0);
  const videoTrack = stream.getVideoTracks()[0] as
    | (MediaStreamTrack & { requestFrame?: () => void })
    | undefined;
  const supportsManualFrame = typeof videoTrack?.requestFrame === 'function';
  const captureStream = supportsManualFrame ? stream : canvas.captureStream(opts.fps);

  const preferredMime =
    opts.codec === 'vp9-10bit'
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/mp4')
        ? 'video/mp4'
        : 'video/webm;codecs=vp9';

  const recorder = new MediaRecorder(captureStream, {
    mimeType: MediaRecorder.isTypeSupported(preferredMime) ? preferredMime : 'video/webm',
    videoBitsPerSecond: BITRATE_MAP[opts.compression],
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
  });

  recorder.start();
  const frameIntervalMs = Math.max(4, Math.round(1000 / opts.fps));

  for (let i = 0; i < totalFrames; i++) {
    const t = i / opts.fps;
    host.renderFrame(opts.comp, t, width, height);
    if (supportsManualFrame) videoTrack?.requestFrame?.();
    opts.onProgress?.(Math.round(((i + 1) / totalFrames) * 100));
    await new Promise((r) => setTimeout(r, frameIntervalMs));
  }

  recorder.stop();
  const blob = await donePromise;
  const ext = recorder.mimeType.includes('mp4') ? 'mp4' : 'webm';
  return { blob, ext };
}

/**
 * In-browser deterministic frame-pumping video exporter (`Standard MP4` / `VP9 10-bit WebM`).
 * Uses WebCodecs `VideoEncoder` + `mp4-muxer` / `webm-muxer` with offline DAW stereo audio muxing,
 * falling back cleanly to `MediaRecorder` on unsupported browsers.
 */
export async function exportVideoInBrowser(opts: VideoExportOptions): Promise<string> {
  const { width, height } = resolveExportDimensions(opts.comp, opts.resolution);
  const totalDuration = Math.max(0.5, opts.comp.shots.reduce((s, sh) => s + sh.duration, 0));
  const totalFrames = Math.max(1, Math.round(totalDuration * opts.fps));

  const host = new OffscreenRenderHost(width, height);
  let wakeLock: { release: () => Promise<void> } | null = null;

  try {
    const navWake = (
      navigator as unknown as {
        wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> };
      }
    ).wakeLock;
    if (navWake) {
      wakeLock = await navWake.request('screen').catch(() => null);
    }

    const result =
      (await exportWithWebCodecs(host, opts, width, height, totalFrames, totalDuration).catch(
        () => null,
      )) ??
      (await exportWithMediaRecorderFallback(host, opts, width, height, totalFrames));

    const downloadUrl = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `${opts.comp.name.replace(/\s+/g, '-').toLowerCase()}-${opts.resolution}.${result.ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(downloadUrl), 5_000);

    // Return a dedicated session-lived playback URL for `/videos` so the video player never breaks
    return URL.createObjectURL(result.blob);
  } finally {
    await wakeLock?.release().catch(() => {});
    host.dispose();
  }
}
