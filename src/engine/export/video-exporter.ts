import { OffscreenRenderHost } from '@/engine/webgl/OffscreenRenderHost';
import type { CompNode, FrameRate } from '@/model/project-document';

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

/**
 * In-browser deterministic frame-pumping video exporter (`Standard MP4` / `VP9 10-bit WebM`).
 * Acquires Screen Wake Lock during encoding and triggers file download on completion.
 */
export async function exportVideoInBrowser(opts: VideoExportOptions): Promise<string> {
  const { width, height } = resolveExportDimensions(opts.comp, opts.resolution);
  const totalDuration = Math.max(0.5, opts.comp.shots.reduce((s, sh) => s + sh.duration, 0));
  const totalFrames = Math.max(1, Math.round(totalDuration * opts.fps));

  const host = new OffscreenRenderHost(width, height);
  let wakeLock: { release: () => Promise<void> } | null = null;

  try {
    const navWake = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (navWake) {
      wakeLock = await navWake.request('screen').catch(() => null);
    }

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
      if (supportsManualFrame) {
        videoTrack?.requestFrame?.();
      }
      opts.onProgress?.(Math.round(((i + 1) / totalFrames) * 100));
      await new Promise((r) => setTimeout(r, frameIntervalMs));
    }

    recorder.stop();
    const blob = await donePromise;
    const ext = recorder.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${opts.comp.name.replace(/\s+/g, '-').toLowerCase()}-${opts.resolution}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return url;
  } finally {
    await wakeLock?.release().catch(() => {});
    host.dispose();
  }
}
