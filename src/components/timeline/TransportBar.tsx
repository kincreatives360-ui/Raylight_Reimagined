import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Slider } from '@/components/ui/Slider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import type { CompNode, LayerNode } from '@/model/project-document';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

function findLayerById(layers: LayerNode[], id: string): LayerNode | null {
  for (const l of layers) {
    if (l.id === id) return l;
    if (l.children) {
      const hit = findLayerById(l.children, id);
      if (hit) return hit;
    }
  }
  return null;
}

export interface TransportBarProps {
  comp: CompNode;
  onAddShot: () => void;
  onAddMarker: () => void;
}

/**
 * Exact 40px Raylight Timeline Transport Bar with Play/Pause, NLE J/K/L shuttle hotkeys,
 * Timeline / Node View switcher, 1x16px separator, and Timeline zoom slider.
 */
export function TransportBar({ comp, onAddShot, onAddMarker }: TransportBarProps) {
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const playbackRate = usePlaybackStore((s) => s.playbackRate);
  const timelineZoom = usePlaybackStore((s) => s.timelineZoom);
  const togglePlay = usePlaybackStore((s) => s.togglePlay);
  const seek = usePlaybackStore((s) => s.seek);
  const shuttleForward = usePlaybackStore((s) => s.shuttleForward);
  const shuttleBackward = usePlaybackStore((s) => s.shuttleBackward);
  const shuttleStop = usePlaybackStore((s) => s.shuttleStop);
  const stepFrames = usePlaybackStore((s) => s.stepFrames);
  const setTimelineZoom = usePlaybackStore((s) => s.setTimelineZoom);
  const activeWorkspace = useEditorUIStore((s) => s.activeWorkspace);

  const bottomPanel = useEditorUIStore((s) => s.bottomPanel);
  const setBottomPanel = useEditorUIStore((s) => s.setBottomPanel);
  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const setActiveShot = useEditorUIStore((s) => s.setActiveShot);
  const focusedGroupId = useEditorUIStore((s) => s.focusedGroupId);
  const setFocusedGroupId = useEditorUIStore((s) => s.setFocusedGroupId);

  // Global NLE Transport & Shuttle Hotkeys (Space/P, J/K/L, Home/0, End, Arrows, M)
  useEffect(() => {
    let kHeld = false;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (activeWorkspace !== 'canvas' || e.repeat || target?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key.toLowerCase();
      if (e.code === 'Space' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        togglePlay();
      } else if (key === 'k' && !e.metaKey && !e.ctrlKey) {
        kHeld = true;
        if (usePlaybackStore.getState().isPlaying) {
          shuttleStop();
        }
      } else if (key === 'l' && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        if (kHeld) stepFrames(1);
        else shuttleForward();
      } else if (key === 'j' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (kHeld) stepFrames(-1);
        else shuttleBackward();
      } else if (e.key === 'Home' || (e.key === '0' && !e.metaKey && !e.ctrlKey && !e.shiftKey)) {
        seek(0);
      } else if (e.key === 'End') {
        seek(usePlaybackStore.getState().duration);
      } else if (e.key === 'ArrowRight' && !e.metaKey && !e.ctrlKey) {
        stepFrames(e.shiftKey ? 10 : 1);
      } else if (e.key === 'ArrowLeft' && !e.metaKey && !e.ctrlKey) {
        stepFrames(e.shiftKey ? -10 : -1);
      } else if (e.key === 'ArrowUp' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        const cur = usePlaybackStore.getState().currentTime;
        const prevShot = [...comp.shots].reverse().find((s) => s.startTime < cur - 0.05);
        if (prevShot) seek(prevShot.startTime);
        else seek(0);
      } else if (e.key === 'ArrowDown' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        const cur = usePlaybackStore.getState().currentTime;
        const nextShot = comp.shots.find((s) => s.startTime > cur + 0.05);
        if (nextShot) seek(nextShot.startTime);
      } else if (key === 'm' && e.shiftKey) {
        e.preventDefault();
        const cur = usePlaybackStore.getState().currentTime;
        const sorted = [...comp.markers].sort((a, b) => a.time - b.time);
        if (e.metaKey || e.ctrlKey) {
          const prevM = [...sorted].reverse().find((m) => m.time < cur - 0.05);
          if (prevM) seek(prevM.time);
        } else {
          const nextM = sorted.find((m) => m.time > cur + 0.05);
          if (nextM) seek(nextM.time);
        }
      } else if (key === 'm' && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        onAddMarker();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k') kHeld = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeWorkspace, comp.shots, comp.markers, togglePlay, shuttleForward, shuttleBackward, shuttleStop, stepFrames, seek, onAddMarker]);

  const activeShot = activeShotId ? comp.shots.find((s) => s.id === activeShotId) : null;
  const focusedGroup =
    activeShot && focusedGroupId ? findLayerById(activeShot.layers, focusedGroupId) : null;

  return (
    <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-1">
      {/* Left: Play (32x32) + subtle Shot/Back affordance */}
      <div className="flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              data-ui="transport.play"
              data-tour="play"
              variant="ghost"
              size="icon"
              aria-label={isPlaying ? 'Pause' : 'Play'}
              onClick={togglePlay}
              className="size-8 rounded-md hover:bg-muted hover:text-foreground"
            >
              <Icon name={isPlaying ? 'pause' : 'play'} size={16} />
            </Button>
          </TooltipTrigger>
          <TooltipContent shortcut="Space">{isPlaying ? 'Pause' : 'Play'}</TooltipContent>
        </Tooltip>

        {isPlaying && playbackRate !== 1 ? (
          <span className="font-mono text-[10px] text-primary tabular-nums">{playbackRate}x</span>
        ) : null}

        {activeShot && focusedGroup ? (
          <div
            data-ui="timeline.focus-breadcrumb"
            className="flex items-center gap-0.5 rounded-md bg-secondary/70 px-1 py-0.5 text-[11px]"
          >
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Exit group focus"
              onClick={() => setFocusedGroupId(null)}
              className="size-5 text-muted-foreground hover:text-foreground"
            >
              <Icon name="chevron-left" size={11} />
            </Button>
            <button
              type="button"
              onClick={() => setFocusedGroupId(null)}
              className="cursor-pointer rounded-xs px-1 text-muted-foreground hover:text-foreground"
            >
              {activeShot.name}
            </button>
            <span className="text-muted-foreground/60">/</span>
            <span className="flex items-center gap-1 px-1 font-medium text-foreground">
              <Icon name="layers" size={11} className="text-primary" />
              {focusedGroup.name}
            </span>
          </div>
        ) : activeShot ? (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => setActiveShot(null)}
            className="h-6 gap-1 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <span>←</span>
            <span>{activeShot.name}</span>
          </Button>
        ) : (
          <Button
            size="xs"
            variant="ghost"
            onClick={onAddShot}
            className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <Icon name="plus" size={12} />
            <span>Shot</span>
          </Button>
        )}
      </div>

      {/* Right: Bottom Panel Segmented Switch (24x24) + 1x16px Separator + 96px Zoom Slider */}
      <div className="flex items-center gap-1 pr-1">
        <div
          role="group"
          aria-label="Bottom panel"
          className="flex items-center gap-0.5 rounded-md bg-muted p-0.5"
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                data-ui="transport.panel.timeline"
                variant="ghost"
                size="icon-sm"
                aria-label="Timeline"
                aria-pressed={bottomPanel === 'timeline'}
                onClick={() => setBottomPanel('timeline')}
                className={
                  bottomPanel === 'timeline'
                    ? 'size-6 rounded-sm bg-popover text-foreground shadow-sm'
                    : 'size-6 rounded-sm text-muted-foreground hover:bg-background/60'
                }
              >
                <Icon name="timeline" size={16} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Timeline</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                data-ui="transport.panel.node-view"
                variant="ghost"
                size="icon-sm"
                aria-label="Node view"
                aria-pressed={bottomPanel === 'node-view' && comp.shots.length > 0}
                onClick={() => {
                  if (comp.shots.length > 0) setBottomPanel('node-view');
                }}
                className={
                  bottomPanel === 'node-view' && comp.shots.length > 0
                    ? 'size-6 rounded-sm bg-popover text-foreground shadow-sm'
                    : 'size-6 rounded-sm text-muted-foreground hover:bg-background/60'
                }
              >
                <Icon name="node-view" size={16} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Node view</TooltipContent>
          </Tooltip>
        </div>

        <div data-slot="separator" aria-hidden="true" className="mx-1.5 h-4 w-px bg-border" />

        <Slider
          data-ui="transport.zoom"
          aria-label="Timeline zoom"
          disabled={bottomPanel === 'node-view' && comp.shots.length > 0}
          value={[timelineZoom]}
          onValueChange={([v]) => setTimelineZoom(v)}
          min={0}
          max={100}
          className="w-24 px-1"
        />
      </div>
    </div>
  );
}
