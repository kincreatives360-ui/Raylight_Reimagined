import { create } from 'zustand';
import type { FrameRate } from '@/model/project-document';

type TimeListener = (timeSec: number) => void;
const timeListeners = new Set<TimeListener>();
const previewTimeListeners = new Set<TimeListener>();

let rafId: number | null = null;
let lastFrameMs = 0;

export function formatTimecode(
  seconds: number,
  mode: 'seconds' | 'frames',
  fps: FrameRate = 30,
): string {
  const clamped = Math.max(0, seconds);
  if (mode === 'seconds') {
    return `${clamped.toFixed(2)}s`;
  }
  const wholeSeconds = Math.floor(clamped);
  const frame = Math.floor((clamped - wholeSeconds) * fps);
  return `${wholeSeconds}:${String(frame).padStart(2, '0')}`;
}

export interface PlaybackState {
  isPlaying: boolean;
  currentTime: number;
  hoverTime: number | null;
  duration: number;
  fps: FrameRate;
  playbackRate: number; // -8, -4, -2, -1, 0, 1, 2, 4, 8
  loop: boolean;
  timelineZoom: number; // 10..100

  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  seek: (timeSec: number) => void;
  setHoverTime: (timeSec: number | null) => void;
  getPreviewTime: () => number;
  setDuration: (durationSec: number) => void;
  setFps: (fps: FrameRate) => void;
  setLoop: (loop: boolean) => void;
  setTimelineZoom: (zoom: number) => void;
  shuttleForward: () => void; // L: 1x -> 2x -> 4x -> 8x
  shuttleBackward: () => void; // J: -1x -> -2x -> -4x -> -8x
  shuttleStop: () => void; // K
  stepFrames: (deltaFrames: number) => void;
  subscribeTime: (listener: TimeListener) => () => void;
  subscribePreviewTime: (listener: TimeListener) => () => void;
}

function emitTime(t: number) {
  for (const fn of timeListeners) fn(t);
  for (const fn of previewTimeListeners) fn(t);
}

function emitPreviewTime(t: number) {
  for (const fn of previewTimeListeners) fn(t);
}

function stopLoop() {
  if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(rafId);
  }
  rafId = null;
}

export const usePlaybackStore = create<PlaybackState>((set, get) => {
  const tick = (nowMs: number) => {
    const state = get();
    if (!state.isPlaying) {
      stopLoop();
      return;
    }
    const dt = lastFrameMs === 0 ? 0 : Math.min(0.1, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    let next = state.currentTime + dt * state.playbackRate;
    if (next >= state.duration) {
      if (state.loop && state.duration > 0) {
        next = ((next % state.duration) + state.duration) % state.duration;
      } else {
        next = state.duration;
        set({ currentTime: next, isPlaying: false, playbackRate: 1 });
        emitTime(next);
        stopLoop();
        return;
      }
    } else if (next < 0) {
      if (state.loop && state.duration > 0) {
        next = ((next % state.duration) + state.duration) % state.duration;
      } else {
        next = 0;
        set({ currentTime: 0, isPlaying: false, playbackRate: 1 });
        emitTime(0);
        stopLoop();
        return;
      }
    }

    set({ currentTime: next });
    emitTime(next);
    rafId = requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (typeof requestAnimationFrame === 'undefined') return;
    stopLoop();
    lastFrameMs = performance.now();
    rafId = requestAnimationFrame(tick);
  };

  return {
    isPlaying: false,
    currentTime: 0,
    hoverTime: null,
    duration: 18,
    fps: 30,
    playbackRate: 1,
    loop: true,
    timelineZoom: 45,

    play: () => {
      const state = get();
      const rate = state.playbackRate === 0 ? 1 : state.playbackRate;
      const shouldRewind = !state.loop && rate > 0 && state.currentTime >= state.duration;
      if (shouldRewind) {
        set({ currentTime: 0, hoverTime: null, isPlaying: true, playbackRate: rate });
        emitTime(0);
      } else {
        set({ hoverTime: null, isPlaying: true, playbackRate: rate });
      }
      startLoop();
    },

    pause: () => {
      stopLoop();
      set({ isPlaying: false });
    },

    togglePlay: () => {
      if (get().isPlaying) get().pause();
      else get().play();
    },

    seek: (timeSec) => {
      const clamped = Math.min(Math.max(0, timeSec), get().duration);
      set({ currentTime: clamped });
      emitTime(clamped);
    },

    setHoverTime: (timeSec) => {
      const state = get();
      if (timeSec === null) {
        if (state.hoverTime === null) return;
        set({ hoverTime: null });
        emitPreviewTime(state.currentTime);
        return;
      }
      if (state.isPlaying) return;
      const clamped = Math.min(Math.max(0, timeSec), state.duration);
      if (state.hoverTime !== null && Math.abs(state.hoverTime - clamped) < 1e-4) return;
      set({ hoverTime: clamped });
      emitPreviewTime(clamped);
    },

    getPreviewTime: () => {
      const state = get();
      return state.hoverTime !== null && !state.isPlaying ? state.hoverTime : state.currentTime;
    },

    setDuration: (durationSec) => {
      const nextDuration = Math.max(0.1, durationSec);
      const current = get().currentTime;
      if (current > nextDuration) {
        set({ duration: nextDuration, currentTime: nextDuration });
        emitTime(nextDuration);
      } else {
        set({ duration: nextDuration });
      }
    },
    setFps: (fps) => set({ fps }),
    setLoop: (loop) => set({ loop }),
    setTimelineZoom: (zoom) => set({ timelineZoom: Math.min(100, Math.max(10, zoom)) }),

    shuttleForward: () => {
      const { isPlaying, playbackRate } = get();
      let nextRate = 1;
      if (isPlaying && playbackRate >= 1) {
        nextRate = Math.min(8, playbackRate * 2);
      }
      set({ isPlaying: true, playbackRate: nextRate });
      startLoop();
    },

    shuttleBackward: () => {
      const { isPlaying, playbackRate } = get();
      let nextRate = -1;
      if (isPlaying && playbackRate <= -1) {
        nextRate = Math.max(-8, playbackRate * 2);
      }
      set({ isPlaying: true, playbackRate: nextRate });
      startLoop();
    },

    shuttleStop: () => {
      stopLoop();
      set({ isPlaying: false, playbackRate: 1 });
    },

    stepFrames: (deltaFrames) => {
      const { currentTime, fps } = get();
      get().seek(currentTime + deltaFrames / fps);
    },

    subscribeTime: (listener) => {
      timeListeners.add(listener);
      return () => {
        timeListeners.delete(listener);
      };
    },

    subscribePreviewTime: (listener) => {
      previewTimeListeners.add(listener);
      return () => {
        previewTimeListeners.delete(listener);
      };
    },
  };
});
