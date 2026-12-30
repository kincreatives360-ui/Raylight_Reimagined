import type { PointerEvent } from 'react';
import type { FrameRate } from '@/model/project-document';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';
import { formatTimecode } from '@/stores/playback-store';

export interface TimelineRulerProps {
  durationSec: number;
  pixelsPerSecond: number;
  fps: FrameRate;
  markers?: Array<{ id: string; time: number; label: string }>;
  onSeek: (timeSec: number) => void;
}

/**
 * Exact 20px (`h-5`) Raylight Time Ruler with `1px × 6px` tick hairlines
 * and `9px` mono `tabular-nums` labels (`0s, 2s, 4s...` Comp / `0s, 1s, 2s...` Shot).
 */
export function TimelineRuler({
  durationSec,
  pixelsPerSecond,
  fps,
  markers = [],
  onSeek,
}: TimelineRulerProps) {
  const timeFormat = useEditorSettingsStore((s) => s.timeFormat);

  const stepSec = pixelsPerSecond < 30 ? 5 : pixelsPerSecond < 75 ? 2 : 1;
  const totalWidth = Math.max(480, Math.ceil((durationSec + 2) * pixelsPerSecond));
  const ticks: number[] = [];
  for (let t = 0; t <= durationSec + stepSec; t += stepSec) {
    ticks.push(t);
  }

  const seekFromEvent = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    onSeek(Math.min(durationSec, x / pixelsPerSecond));
  };

  return (
    <div
      data-timeline-ruler=""
      data-ui="timeline.ruler"
      style={{ width: totalWidth }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromEvent(e);
      }}
      onPointerMove={(e) => {
        if (e.buttons === 1) seekFromEvent(e);
      }}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      className="sticky top-0 z-20 relative h-5 shrink-0 cursor-ew-resize border-b border-border bg-sidebar select-none"
    >
      {ticks.map((t) => (
        <div
          key={t}
          style={{ left: t * pixelsPerSecond }}
          className="absolute bottom-0 top-0 flex flex-col justify-between"
        >
          <span className="mt-[1px] pl-1 font-mono text-[9px] leading-none text-muted-foreground tabular-nums">
            {timeFormat === 'seconds' ? `${t}s` : formatTimecode(t, 'frames', fps)}
          </span>
          <span className="h-1.5 w-px bg-border" />
        </div>
      ))}

      {/* Timeline Markers (M) */}
      {markers.map((m) => (
        <div
          key={m.id}
          title={m.label}
          style={{ left: m.time * pixelsPerSecond }}
          className="absolute top-0.5 size-2 -translate-x-1/2 rotate-45 bg-prototype shadow-xs"
        />
      ))}
    </div>
  );
}
