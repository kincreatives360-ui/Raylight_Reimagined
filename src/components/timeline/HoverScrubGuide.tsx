import type { FrameRate } from '@/model/project-document';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';
import { formatTimecode } from '@/stores/playback-store';

export interface HoverScrubGuideProps {
  hoverX: number | null;
  pixelsPerSecond: number;
  offsetSec?: number;
  fps: FrameRate;
}

/**
 * Raylight cursor-tracking 1px hover scrub hairline + 12px muted timecode pill (`9px` mono).
 */
export function HoverScrubGuide({
  hoverX,
  pixelsPerSecond,
  offsetSec = 0,
  fps,
}: HoverScrubGuideProps) {
  const timeFormat = useEditorSettingsStore((s) => s.timeFormat);
  if (hoverX === null || hoverX < 0) return null;

  const hoverTime = offsetSec + hoverX / Math.max(1, pixelsPerSecond);

  return (
    <div
      aria-hidden="true"
      data-ui="timeline.hover-scrub"
      style={{ transform: `translateX(${hoverX}px)` }}
      className="pointer-events-none absolute bottom-0 left-0 top-0 z-25 w-px bg-muted-foreground/30"
    >
      <div className="absolute left-0 top-3.5 -translate-x-1/2 rounded-sm bg-muted px-1 font-mono text-[9px] leading-3 text-muted-foreground tabular-nums shadow-xs">
        {formatTimecode(hoverTime, timeFormat, fps)}
      </div>
    </div>
  );
}
