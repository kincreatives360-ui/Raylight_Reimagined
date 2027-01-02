import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimationLane } from '@/components/timeline/AnimationLane';
import { CameraLane } from '@/components/timeline/CameraLane';
import { ClipBlock } from '@/components/timeline/ClipBlock';
import { HoverScrubGuide } from '@/components/timeline/HoverScrubGuide';
import { LightLane } from '@/components/timeline/LightLane';
import { Playhead } from '@/components/timeline/Playhead';
import { TimelineRuler } from '@/components/timeline/TimelineRuler';
import {
  emitTimelineScrollTop,
  subscribeTimelineScrollTop,
} from '@/components/timeline/timeline-scroll-sync';
import { buildShotTrackRows } from '@/components/timeline/TrackGutter';
import { Button } from '@/components/ui/Button';
import type { CompNode, ShotNode } from '@/model/project-document';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface ShotTimelineViewProps {
  comp: CompNode;
  shot: ShotNode;
  pixelsPerSecond: number;
}

/**
 * Shot-level (Layers level) Center Timeline:
 * - Track rows align pixel-for-pixel with the Left Sidebar's split `TrackGutter`
 * - Vertical scroll locked via `timeline-scroll-sync`
 * - Dimmed clickable `[data-tour="zoom-out"]` sibling-shot area to the right of the bars
 */
export function ShotTimelineView({ comp, shot, pixelsPerSecond }: ShotTimelineViewProps) {
  const trackScrollRef = useRef<HTMLDivElement>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const seek = usePlaybackStore((s) => s.seek);
  const setHoverTime = usePlaybackStore((s) => s.setHoverTime);
  const followPlayhead = useEditorSettingsStore((s) => s.followPlayhead);

  useEffect(() => {
    return () => setHoverTime(null);
  }, [setHoverTime]);
  const setActiveShot = useEditorUIStore((s) => s.setActiveShot);
  const setSidebarTab = useEditorUIStore((s) => s.setSidebarTab);
  const focusedGroupId = useEditorUIStore((s) => s.focusedGroupId);
  const collapsedTimelineIds = useEditorUIStore((s) => s.collapsedTimelineIds);
  const collapsedSet = useMemo(() => new Set(collapsedTimelineIds), [collapsedTimelineIds]);
  const rows = buildShotTrackRows(shot, focusedGroupId, collapsedSet);

  // Sync vertical scroll with Left Sidebar TrackGutter
  useEffect(() => {
    return subscribeTimelineScrollTop((scrollTop, source) => {
      if (source !== 'tracks' && trackScrollRef.current && trackScrollRef.current.scrollTop !== scrollTop) {
        trackScrollRef.current.scrollTop = scrollTop;
      }
    });
  }, []);

  // Follow playhead smoothly during playback when enabled in Editor Settings
  useEffect(() => {
    if (followPlayhead !== 'follow') return;
    return usePlaybackStore.getState().subscribeTime((t) => {
      if (!usePlaybackStore.getState().isPlaying) return;
      const el = trackScrollRef.current;
      if (!el) return;
      const x = Math.max(0, t - shot.startTime) * pixelsPerSecond;
      if (x > el.scrollLeft + el.clientWidth - 40 || x < el.scrollLeft) {
        el.scrollLeft = Math.max(0, x - 80);
      }
    });
  }, [followPlayhead, shot.startTime, pixelsPerSecond]);

  const scrollToPlayhead = () => {
    const el = trackScrollRef.current;
    if (!el) return;
    const localT = Math.max(0, usePlaybackStore.getState().currentTime - shot.startTime);
    el.scrollTo({ left: Math.max(0, localT * pixelsPerSecond - 120), behavior: 'smooth' });
  };

  const shotWidthPx = Math.max(120, shot.duration * pixelsPerSecond);
  const totalCanvasWidth = Math.max(760, Math.ceil(shotWidthPx + 240));

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Sticky Ruler + Scrollable Track Area */}
      <div
        ref={trackScrollRef}
        onScroll={(e) => emitTimelineScrollTop(e.currentTarget.scrollTop, 'tracks')}
        onPointerMove={(e) => {
          const el = trackScrollRef.current;
          if (!el) return;
          const rect = el.getBoundingClientRect();
          const x = Math.max(0, e.clientX - rect.left + el.scrollLeft - 6);
          setHoverX(x);
          setHoverTime(shot.startTime + x / Math.max(1, pixelsPerSecond));
        }}
        onPointerLeave={() => {
          setHoverX(null);
          setHoverTime(null);
        }}
        className="relative flex-1 overflow-auto px-1.5"
      >
        <div style={{ width: totalCanvasWidth }} className="relative min-h-full pb-4">
          <TimelineRuler
            durationSec={shot.duration + 3}
            pixelsPerSecond={pixelsPerSecond}
            fps={comp.fps}
            onSeek={(localT) => {
              setHoverTime(null);
              seek(shot.startTime + Math.min(shot.duration, localT));
            }}
          />

          <HoverScrubGuide
            hoverX={hoverX}
            pixelsPerSecond={pixelsPerSecond}
            offsetSec={shot.startTime}
            fps={comp.fps}
          />
          <Playhead
            pixelsPerSecond={pixelsPerSecond}
            offsetSec={shot.startTime}
            maxDurationSec={shot.duration}
            fps={comp.fps}
          />

          {/* Dimmed clickable `zoom-out` area to the right of the bars to return to Shots level */}
          <button
            type="button"
            data-tour="zoom-out"
            title="Click to return to Shots timeline"
            onClick={() => setActiveShot(null)}
            style={{ left: shotWidthPx + 6 }}
            className="absolute bottom-2 right-0 top-6 z-10 flex cursor-pointer items-center justify-center rounded-[3rem] border border-primary/60 bg-block text-[10px] text-muted-foreground opacity-50 transition-opacity duration-200 hover:opacity-20"
          >
            <span className="sr-only">Zoom out to shots level</span>
          </button>

          {/* Top dashed row aligned horizontally with Left Sidebar's `+ Add layer` slot */}
          <div className="relative mt-1 h-[30px] w-full">
            <button
              type="button"
              onClick={() => setSidebarTab('insert')}
              style={{ width: shotWidthPx }}
              className={
                shot.layers.length === 0
                  ? 'group absolute inset-y-0 left-0 flex cursor-pointer items-center justify-center gap-1 rounded-md border border-dashed border-primary/40 bg-primary/5 text-[11px] font-medium text-muted-foreground transition-colors duration-200 hover:border-primary/70 hover:text-foreground'
                  : 'group absolute inset-y-0 left-0 flex cursor-pointer items-center justify-center rounded-md border border-dashed border-transparent transition-colors duration-200 hover:border-primary/40 hover:bg-primary/5'
              }
            >
              <span className={shot.layers.length === 0 ? '' : 'sr-only'}>+ Add layer</span>
            </button>
          </div>

          {/* Layer, Animation, Camera, Room & Light Bars */}
          <div>
            {rows.map((row) => {
              if (row.kind === 'layer' && row.layer) {
                return (
                  <ClipBlock
                    key={`clip-${row.id}`}
                    compId={comp.id}
                    shotId={shot.id}
                    layer={row.layer}
                    pixelsPerSecond={pixelsPerSecond}
                  />
                );
              }
              if (row.kind === 'animation') {
                if (row.layer) {
                  const anim = row.layer.animations.find((a) => a.id === row.id);
                  if (!anim) return null;
                  return (
                    <AnimationLane
                      key={`anim-${row.id}`}
                      compId={comp.id}
                      shotId={shot.id}
                      layerId={row.layer.id}
                      block={anim}
                      pixelsPerSecond={pixelsPerSecond}
                    />
                  );
                }
                if (row.ownerKind === 'room') {
                  const anim = shot.room.animations?.find((a) => a.id === row.id);
                  if (!anim) return null;
                  return (
                    <AnimationLane
                      key={`anim-room-${row.id}`}
                      compId={comp.id}
                      shotId={shot.id}
                      ownerKind="room"
                      block={anim}
                      pixelsPerSecond={pixelsPerSecond}
                    />
                  );
                }
                if (row.ownerKind === 'light' && row.lightId) {
                  const lightOwner = shot.lights.find((l) => l.id === row.lightId);
                  const anim = lightOwner?.animations?.find((a) => a.id === row.id);
                  if (!anim || !lightOwner) return null;
                  return (
                    <AnimationLane
                      key={`anim-light-${row.id}`}
                      compId={comp.id}
                      shotId={shot.id}
                      ownerKind="light"
                      lightId={lightOwner.id}
                      block={anim}
                      pixelsPerSecond={pixelsPerSecond}
                    />
                  );
                }
                return null;
              }
              if (row.kind === 'camera') {
                return <CameraLane key="cam" compId={comp.id} shot={shot} pixelsPerSecond={pixelsPerSecond} />;
              }
              if (row.kind === 'room') {
                return <LightLane key="room" compId={comp.id} shot={shot} pixelsPerSecond={pixelsPerSecond} kind="room" />;
              }
              const light = shot.lights.find((l) => l.id === row.lightId);
              return (
                <LightLane
                  key={`light-${row.id}`}
                  compId={comp.id}
                  shot={shot}
                  pixelsPerSecond={pixelsPerSecond}
                  kind="light"
                  light={light}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Floating Scroll-to-Playhead Button */}
      <Button
        data-ui="timeline.scroll-to-playhead"
        size="icon-sm"
        variant="secondary"
        aria-label="Scroll to playhead"
        onClick={scrollToPlayhead}
        className="absolute bottom-2 right-2 z-30 rounded-full border border-border shadow-md"
      >
        ›
      </Button>
    </div>
  );
}
