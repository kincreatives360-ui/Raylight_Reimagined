import { useEffect, useRef, type PointerEvent } from 'react';
import type { FrameRate } from '@/model/project-document';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';
import { formatTimecode, usePlaybackStore } from '@/stores/playback-store';

export interface PlayheadProps {
  pixelsPerSecond: number;
  offsetSec?: number;
  maxDurationSec?: number;
  fps: FrameRate;
}

/**
 * Exact Raylight Playhead: `1.75px` top-to-bottom fading primary needle (`from-primary to-primary/10`)
 * + draggable `12px` (`h-3`) `rounded-sm` primary timecode pill (`9px` mono `tabular-nums`, `0.00s`).
 * Subscribes imperatively to playback-store for 60fps updates with 0 React re-renders.
 */
export function Playhead({ pixelsPerSecond, offsetSec = 0, maxDurationSec, fps }: PlayheadProps) {
  const lineRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; initialTime: number } | null>(null);
  const timeFormat = useEditorSettingsStore((s) => s.timeFormat);

  useEffect(() => {
    const updateDom = (t: number) => {
      const localT = Math.max(0, t - offsetSec);
      const px = localT * pixelsPerSecond;
      if (lineRef.current) lineRef.current.style.transform = `translateX(${px}px)`;
      if (pillRef.current) {
        pillRef.current.textContent = formatTimecode(t, timeFormat, fps);
        pillRef.current.style.transform = px < 18 ? 'translate(0, -50%)' : 'translate(-50%, -50%)';
      }
    };

    updateDom(usePlaybackStore.getState().currentTime);
    return usePlaybackStore.getState().subscribeTime(updateDom);
  }, [pixelsPerSecond, offsetSec, fps, timeFormat]);

  const handlePillDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pb = usePlaybackStore.getState();
    pb.setHoverTime(null);
    dragRef.current = { startX: e.clientX, initialTime: pb.currentTime };
  };

  const handlePillMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    const dx = e.clientX - dragRef.current.startX;
    const nextT = dragRef.current.initialTime + dx / Math.max(1, pixelsPerSecond);
    const minT = offsetSec;
    const maxT = maxDurationSec !== undefined ? offsetSec + maxDurationSec : usePlaybackStore.getState().duration;
    usePlaybackStore.getState().seek(Math.min(maxT, Math.max(minT, nextT)));
  };

  const handlePillUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  return (
    <div
      ref={lineRef}
      data-ui="timeline.playhead"
      className="pointer-events-none absolute bottom-0 left-0 top-3.5 z-30 w-[1.75px] bg-gradient-to-b from-primary to-primary/10"
    >
      <div
        ref={pillRef}
        role="slider"
        aria-label="Playhead"
        onPointerDown={handlePillDown}
        onPointerMove={handlePillMove}
        onPointerUp={handlePillUp}
        onPointerCancel={handlePillUp}
        className="pointer-events-auto absolute left-0 top-0 -translate-y-1/2 flex h-3 cursor-ew-resize items-center rounded-sm bg-primary px-1 font-mono text-[9px] font-medium leading-none text-white tabular-nums shadow-sm select-none"
      >
        0.00s
      </div>
    </div>
  );
}
