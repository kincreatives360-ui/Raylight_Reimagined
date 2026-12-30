import { useEffect, useRef } from 'react';
import type { FrameRate } from '@/model/project-document';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';
import { formatTimecode, usePlaybackStore } from '@/stores/playback-store';

export interface PlayheadProps {
  pixelsPerSecond: number;
  offsetSec?: number;
  fps: FrameRate;
}

/**
 * Exact Raylight Playhead: `1.75px` top-to-bottom fading primary needle (`from-primary to-primary/10`)
 * + `12px` (`h-3`) `rounded-sm` primary timecode pill (`9px` mono `tabular-nums`, `0.00s`).
 * Subscribes imperatively to playback-store for 60fps updates with 0 React re-renders.
 */
export function Playhead({ pixelsPerSecond, offsetSec = 0, fps }: PlayheadProps) {
  const lineRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const timeFormat = useEditorSettingsStore((s) => s.timeFormat);

  useEffect(() => {
    const updateDom = (t: number) => {
      const localT = Math.max(0, t - offsetSec);
      const px = localT * pixelsPerSecond;
      if (lineRef.current) lineRef.current.style.transform = `translateX(${px}px)`;
      if (pillRef.current) pillRef.current.textContent = formatTimecode(t, timeFormat, fps);
    };

    updateDom(usePlaybackStore.getState().currentTime);
    return usePlaybackStore.getState().subscribeTime(updateDom);
  }, [pixelsPerSecond, offsetSec, fps, timeFormat]);

  return (
    <div
      ref={lineRef}
      data-ui="timeline.playhead"
      className="pointer-events-none absolute bottom-0 left-0 top-3.5 z-30 w-[1.75px] bg-gradient-to-b from-primary to-primary/10"
    >
      <div
        ref={pillRef}
        className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 flex h-3 items-center rounded-sm bg-primary px-1 font-mono text-[9px] font-medium leading-none text-white tabular-nums shadow-sm"
      >
        0.00s
      </div>
    </div>
  );
}
