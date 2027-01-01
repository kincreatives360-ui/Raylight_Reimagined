import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { HoverScrubGuide } from '@/components/timeline/HoverScrubGuide';
import { Playhead } from '@/components/timeline/Playhead';

const EffectGraphCanvas = lazy(() =>
  import('@/components/effect-graph/EffectGraphCanvas').then((m) => ({ default: m.EffectGraphCanvas })),
);
import { ShotTimelineView } from '@/components/timeline/ShotTimelineView';
import { ShotTrack } from '@/components/timeline/ShotTrack';
import { TimelineRuler } from '@/components/timeline/TimelineRuler';
import { TransportBar } from '@/components/timeline/TransportBar';
import { Button } from '@/components/ui/Button';
import { addCompMarker, rippleShotStartTimes } from '@/engine/timeline/timeline-ops';
import { createEmptyShot } from '@/model/factories';
import type { CompNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface TimelineDockProps {
  comp: CompNode;
}

export function TimelineDock({ comp }: TimelineDockProps) {
  const compScrollRef = useRef<HTMLDivElement>(null);
  const [compHoverX, setCompHoverX] = useState<number | null>(null);
  const mutate = useDocumentStore((s) => s.mutate);
  const bottomPanel = useEditorUIStore((s) => s.bottomPanel);
  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const selectShot = useEditorUIStore((s) => s.selectShot);
  const timelineZoom = usePlaybackStore((s) => s.timelineZoom);
  const seek = usePlaybackStore((s) => s.seek);
  const setHoverTime = usePlaybackStore((s) => s.setHoverTime);
  const setDuration = usePlaybackStore((s) => s.setDuration);
  const setFps = usePlaybackStore((s) => s.setFps);

  useEffect(() => {
    return () => setHoverTime(null);
  }, [setHoverTime]);

  const totalDuration = Math.max(
    1,
    comp.shots.reduce((sum, s) => sum + s.duration, 0),
  );

  useEffect(() => {
    setDuration(totalDuration);
    setFps(comp.fps);
  }, [totalDuration, comp.fps, setDuration, setFps]);

  // Pixels per second matches reference (~39px/s at Comp zoom 0, ~120px/s in Shot view)
  const pixelsPerSecond = activeShotId ? 90 + timelineZoom * 1.4 : 38 + timelineZoom * 0.75;
  const activeShot = activeShotId ? comp.shots.find((s) => s.id === activeShotId) ?? null : null;

  const handleAddShot = () => {
    let newShotId: string | null = null;
    let newShotStart = 0;
    let newTotalDuration = totalDuration;
    mutate('Add shot', (draft) => {
      const target = draft.canvas.comps.find((c) => c.id === comp.id);
      if (!target) return;
      const nextNum = target.shots.length + 1;
      const shot = createEmptyShot(`Shot ${nextNum}`, 0, 4);
      target.shots.push(shot);
      rippleShotStartTimes(target);
      newShotId = shot.id;
      newShotStart = shot.startTime;
      newTotalDuration = target.shots.reduce((sum, s) => sum + s.duration, 0);
    });
    setDuration(Math.max(1, newTotalDuration));
    if (newShotId) selectShot(newShotId);
    seek(newShotStart);
  };

  const handleAddMarker = () => {
    const t = usePlaybackStore.getState().currentTime;
    mutate('Add marker', (draft) => {
      const target = draft.canvas.comps.find((c) => c.id === comp.id);
      if (target) addCompMarker(target, t);
    });
    toast.success(`Marker added at ${t.toFixed(2)}s`);
  };

  return (
    <div className="flex h-full flex-col">
      <TransportBar comp={comp} onAddShot={handleAddShot} onAddMarker={handleAddMarker} />

      {bottomPanel === 'node-view' ? (
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
              Loading Node View...
            </div>
          }
        >
          <EffectGraphCanvas comp={comp} onAddShot={handleAddShot} />
        </Suspense>
      ) : comp.shots.length === 0 ? (
        <div data-ui="timeline.empty.no-shots" className="flex flex-1 items-center justify-center bg-background text-center">
          <div className="max-w-xs px-5">
            <h2 className="text-sm font-medium text-foreground">No shots yet</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Add a shot to start building the timeline for this comp.
            </p>
            <Button data-ui="timeline.empty.add-shot" size="sm" className="mt-4" onClick={handleAddShot}>
              Add shot
            </Button>
          </div>
        </div>
      ) : activeShot ? (
        <ShotTimelineView comp={comp} shot={activeShot} pixelsPerSecond={pixelsPerSecond} />
      ) : (
        <div
          ref={compScrollRef}
          onPointerMove={(e) => {
            const el = compScrollRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            const x = Math.max(0, e.clientX - rect.left + el.scrollLeft - 6);
            setCompHoverX(x);
            setHoverTime(Math.min(totalDuration, x / Math.max(1, pixelsPerSecond)));
          }}
          onPointerLeave={() => {
            setCompHoverX(null);
            setHoverTime(null);
          }}
          className="relative flex-1 overflow-auto px-1.5"
        >
          <div
            style={{ width: Math.max(520, Math.ceil((totalDuration + 4) * pixelsPerSecond)) }}
            className="relative min-h-full"
          >
            <TimelineRuler
              durationSec={totalDuration}
              pixelsPerSecond={pixelsPerSecond}
              fps={comp.fps}
              markers={comp.markers}
              onSeek={(t) => {
                setHoverTime(null);
                seek(t);
              }}
            />
            <HoverScrubGuide hoverX={compHoverX} pixelsPerSecond={pixelsPerSecond} fps={comp.fps} />
            <Playhead pixelsPerSecond={pixelsPerSecond} maxDurationSec={totalDuration} fps={comp.fps} />
            <ShotTrack comp={comp} pixelsPerSecond={pixelsPerSecond} onAddTrack={handleAddShot} />
          </div>
        </div>
      )}
    </div>
  );
}
