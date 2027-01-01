import { useEffect, useRef } from 'react';
import { dawAudioEngine, dbToLinear } from '@/engine/audio/DawAudioEngine';
import { useDawStore } from '@/stores/daw-store';
import { usePlaybackStore } from '@/stores/playback-store';

/** Keeps DAW clips and the metronome synchronized with project playback in every workspace. */
export function useDawPlaybackScheduler(): void {
  const isPlaying = usePlaybackStore((state) => state.isPlaying);
  const metronomeEnabled = useDawStore((state) => state.metronomeEnabled);
  const bpm = useDawStore((state) => state.bpm);
  const lastBeatRef = useRef(-1);
  const lastTimeRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isPlaying) {
      dawAudioEngine.stopAllClips();
      lastBeatRef.current = -1;
      lastTimeRef.current = null;
      return;
    }

    const triggerClip = (clip: { url?: string; name: string; durationSec: number; offsetSec?: number }, trackGain: number) => {
      if (clip.url) {
        const url = clip.url;
        const offsetSec = clip.offsetSec ?? 0;
        if (!dawAudioEngine.playBuffer(url, trackGain, offsetSec, clip.durationSec)) {
          void dawAudioEngine.decodeAudioUrl(url).then((buffer) => {
            if (!usePlaybackStore.getState().isPlaying) return;
            if (buffer) dawAudioEngine.playBuffer(url, trackGain, offsetSec, clip.durationSec);
            else dawAudioEngine.auditionSfx(clip.name, trackGain);
          });
        }
      } else {
        dawAudioEngine.auditionSfx(clip.name, trackGain);
      }
    };

    const initialTime = usePlaybackStore.getState().currentTime;
    lastTimeRef.current = initialTime;
    const initialState = useDawStore.getState();
    const hasSoloAtStart = initialState.tracks.some((track) => track.solo);
    for (const track of initialState.tracks) {
      if (track.muted || (hasSoloAtStart && !track.solo)) continue;
      const trackGain = dbToLinear(track.volumeDb);
      if (trackGain <= 0) continue;
      for (const clip of track.clips) {
        if (!clip.muted && Math.abs(clip.startSec - initialTime) < 0.001) triggerClip(clip, trackGain);
      }
    }

    return usePlaybackStore.getState().subscribeTime((time) => {
      if (metronomeEnabled) {
        const beatIndex = Math.floor((time * bpm) / 60);
        if (beatIndex !== lastBeatRef.current) {
          lastBeatRef.current = beatIndex;
          dawAudioEngine.playMetronomeTick(beatIndex % 4 === 0);
        }
      }
      const previousTime = lastTimeRef.current;
      lastTimeRef.current = time;
      const playback = usePlaybackStore.getState();
      const wrapped = previousTime !== null && playback.loop && previousTime > playback.duration - 0.1 && time < Math.min(0.1, playback.duration * 0.1);
      if (previousTime === null) return;

      const { tracks } = useDawStore.getState();
      const anySolo = tracks.some((track) => track.solo);
      for (const track of tracks) {
        if (track.muted || (anySolo && !track.solo)) continue;
        const trackGain = dbToLinear(track.volumeDb);
        if (trackGain <= 0) continue;
        for (const clip of track.clips) {
          if (clip.muted) continue;
          if ((wrapped && clip.startSec <= time) || (!wrapped && clip.startSec > previousTime && clip.startSec <= time)) {
            triggerClip(clip, trackGain);
          }
        }
      }
    });
  }, [bpm, isPlaying, metronomeEnabled]);
}
