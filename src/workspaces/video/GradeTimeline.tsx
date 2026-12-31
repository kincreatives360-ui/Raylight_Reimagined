import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Slider } from '@/components/ui/Slider';
import type { CompNode } from '@/model/project-document';
import { formatTimecode, usePlaybackStore } from '@/stores/playback-store';
import { isGradeModified, useVideoGradeStore } from '@/stores/video-grade-store';

export interface GradeTimelineProps {
  comp: CompNode | null;
  selectedShotId: string | null;
  onSelectShot: (shotId: string) => void;
}

/**
 * Video Workspace transport bar, time ruler, and reference-styled colored shot strip
 * positioned directly ABOVE the live Color Scopes panel (Stage S13 F-094).
 */
export function GradeTimeline({ comp, selectedShotId, onSelectShot }: GradeTimelineProps) {
  const stripRef = useRef<HTMLDivElement>(null);
  const playheadPillRef = useRef<HTMLDivElement>(null);
  const playheadNeedleRef = useRef<HTMLDivElement>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const timelineZoom = usePlaybackStore((s) => s.timelineZoom);
  const togglePlay = usePlaybackStore((s) => s.togglePlay);
  const seek = usePlaybackStore((s) => s.seek);
  const setTimelineZoom = usePlaybackStore((s) => s.setTimelineZoom);

  const bypassGrade = useVideoGradeStore((s) => s.bypassGrade);
  const toggleBypassGrade = useVideoGradeStore((s) => s.toggleBypassGrade);
  const showMask = useVideoGradeStore((s) => s.showMask);
  const toggleShowMask = useVideoGradeStore((s) => s.toggleShowMask);
  const showScopes = useVideoGradeStore((s) => s.showScopes);
  const toggleShowScopes = useVideoGradeStore((s) => s.toggleShowScopes);
  const gradesByKey = useVideoGradeStore((s) => s.gradesByKey);

  const activeGradeKey = `shot:${selectedShotId ?? comp?.shots[0]?.id ?? 'default'}`;
  const maskEnabled = gradesByKey[activeGradeKey]?.maskEnabled ?? false;

  const pxPerSec = 22 + timelineZoom * 0.75;
  const padLeft = 12;
  const totalDuration = Math.max(
    18,
    (comp?.shots ?? []).reduce((acc, s) => Math.max(acc, s.startTime + s.duration), 0) + 4,
  );
  const trackWidth = Math.max(640, Math.ceil(totalDuration * pxPerSec) + padLeft * 2);
  const fps = comp?.fps ?? 30;

  // Imperatively position playhead pill & needle at 60fps with zero React re-renders
  useEffect(() => {
    const syncPlayhead = (t: number) => {
      const x = padLeft + Math.max(0, t) * pxPerSec;
      if (playheadPillRef.current) {
        playheadPillRef.current.style.transform = `translate3d(${Math.max(22, x)}px, 0, 0) translateX(-50%)`;
        playheadPillRef.current.textContent = formatTimecode(t, 'seconds', fps);
      }
      if (playheadNeedleRef.current) {
        playheadNeedleRef.current.style.transform = `translate3d(${x}px, 0, 0)`;
      }
    };
    syncPlayhead(usePlaybackStore.getState().currentTime);
    return usePlaybackStore.getState().subscribeTime(syncPlayhead);
  }, [pxPerSec, fps]);

  const tickStep = pxPerSec >= 60 ? 2 : 5;
  const ticks: number[] = [];
  for (let t = 0; t <= totalDuration; t += tickStep) {
    ticks.push(t);
  }

  const timeFromPointer = (e: PointerEvent<HTMLDivElement>): number => {
    const rect = stripRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    const x = e.clientX - rect.left + (stripRef.current?.scrollLeft ?? 0) - padLeft;
    return Math.max(0, x / pxPerSec);
  };

  const scrubFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const nextTime = timeFromPointer(e);
    seek(nextTime);
    const hitShot = comp?.shots.find(
      (s) => nextTime >= s.startTime && nextTime < s.startTime + s.duration,
    );
    if (hitShot && hitShot.id !== selectedShotId) {
      onSelectShot(hitShot.id);
    }
  };

  return (
    <div data-ui="footage.timeline" className="flex shrink-0 flex-col border-t border-border bg-[#0f0f12]">
      {/* Transport Bar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border/70 px-3 text-xs">
        <div className="flex items-center gap-2">
          <Button
            size="icon-sm"
            variant={isPlaying ? 'primary' : 'ghost'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            onClick={togglePlay}
          >
            <Icon name={isPlaying ? 'pause' : 'play'} size={13} />
          </Button>
        </div>

        <div className="flex items-center gap-2.5">
          {maskEnabled ? (
            <Button
              data-ui="footage.transport.show-mask"
              size="xs"
              variant={showMask ? 'primary' : 'secondary'}
              aria-pressed={showMask}
              onClick={toggleShowMask}
            >
              Show mask
            </Button>
          ) : null}
          <Button
            data-ui="footage.transport.bypass-grade"
            size="xs"
            variant={bypassGrade ? 'primary' : 'secondary'}
            aria-pressed={bypassGrade}
            onClick={toggleBypassGrade}
          >
            Bypass grade (\)
          </Button>
          <Button
            data-ui="footage.transport.scopes"
            size="xs"
            variant={showScopes ? 'primary' : 'secondary'}
            aria-pressed={showScopes}
            onClick={toggleShowScopes}
          >
            Scopes
          </Button>
          <Slider
            aria-label="Timeline zoom"
            value={[timelineZoom]}
            min={10}
            max={100}
            onValueChange={([v]) => setTimelineZoom(v)}
            className="w-24"
          />
        </div>
      </div>

      {/* Ruler + Reference-Styled Colored Shot Strip */}
      <div
        ref={stripRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          scrubFromPointer(e);
        }}
        onPointerMove={(e) => {
          setHoverTime(timeFromPointer(e));
          if (e.buttons === 1) {
            scrubFromPointer(e);
          }
        }}
        onPointerLeave={() => setHoverTime(null)}
        className="relative h-[86px] cursor-ew-resize overflow-x-auto select-none"
      >
        <div className="relative h-full" style={{ width: trackWidth }}>
          {/* Time Ruler */}
          <div className="relative h-6 border-b border-border/50">
            {ticks.map((t) => (
              <div
                key={t}
                className="pointer-events-none absolute top-0 flex flex-col items-start"
                style={{ left: padLeft + t * pxPerSec }}
              >
                <span className="mt-1 font-mono text-[10px] text-muted-foreground/80">
                  {t}s
                </span>
              </div>
            ))}

            {/* Hover Timestamp Pill */}
            {hoverTime !== null ? (
              <div
                className="pointer-events-none absolute top-0.5 z-10 -translate-x-1/2 rounded-full bg-[#27272c] px-2 py-0.5 font-mono text-[10px] text-foreground/90 shadow"
                style={{ left: padLeft + hoverTime * pxPerSec }}
              >
                {formatTimecode(hoverTime, 'seconds', comp?.fps ?? 30)}
              </div>
            ) : null}

            {/* Active Blue Playhead Pill (imperatively driven at 60fps) */}
            <div
              ref={playheadPillRef}
              className="pointer-events-none absolute left-0 top-0.5 z-20 rounded-full bg-[#0b84fe] px-2 py-0.5 font-mono text-[10px] font-medium text-white shadow will-change-transform"
            >
              {formatTimecode(usePlaybackStore.getState().currentTime, 'seconds', fps)}
            </div>
          </div>

          {/* Colored Shot Pills (matching Canvas ShotBlock colorToken + top-right blue Graded dot) */}
          <div className="relative mt-2.5 h-10">
            {(comp?.shots ?? []).map((shot) => {
              const isSelected = shot.id === selectedShotId;
              const shotGrade = gradesByKey[`shot:${shot.id}`];
              const isGraded = Boolean(shot.graded || (shotGrade && isGradeModified(shotGrade)));
              const leftPx = padLeft + shot.startTime * pxPerSec;
              const widthPx = Math.max(36, shot.duration * pxPerSec - 3);
              return (
                <button
                  key={shot.id}
                  type="button"
                  data-ui="footage.timeline.shot"
                  title={shot.name}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectShot(shot.id);
                    const rect = stripRef.current?.getBoundingClientRect();
                    if (rect) {
                      const clickT = Math.max(
                        shot.startTime,
                        (e.clientX - rect.left + (stripRef.current?.scrollLeft ?? 0) - padLeft) / pxPerSec,
                      );
                      seek(clickT);
                    } else {
                      seek(shot.startTime);
                    }
                  }}
                  style={
                    {
                      left: leftPx,
                      width: widthPx,
                      '--layer-color': `var(${shot.colorToken})`,
                    } as CSSProperties
                  }
                  className={`absolute top-0 flex h-9 cursor-pointer items-start justify-end rounded-lg border-[1.5px] bg-gradient-to-b p-1.5 transition-all ${
                    isSelected
                      ? 'border-(--layer-color) from-(--layer-color)/35 via-(--layer-color)/12 to-transparent shadow-[0_0_0_1px_rgba(255,255,255,0.06)]'
                      : 'border-(--layer-color)/75 from-(--layer-color)/22 via-(--layer-color)/6 to-transparent hover:border-(--layer-color)'
                  }`}
                >
                  {isGraded ? (
                    <span
                      title="Graded"
                      className="size-2 rounded-full bg-[#0b84fe] shadow-[0_0_6px_rgba(11,132,254,0.85)]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Hover Ghost Needle */}
          {hoverTime !== null ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 top-6 z-10 w-px bg-white/25"
              style={{ left: padLeft + hoverTime * pxPerSec }}
            />
          ) : null}

          {/* Active Blue Playhead Needle (imperatively driven at 60fps) */}
          <div
            ref={playheadNeedleRef}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 top-6 z-20 w-[1.5px] bg-[#0b84fe] shadow-[0_0_6px_rgba(11,132,254,0.85)] will-change-transform"
          />
        </div>
      </div>
    </div>
  );
}
