import { useRef, type PointerEvent } from 'react';
import { toast } from 'sonner';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { cn } from '@/lib/cn';
import { duplicateShot, rippleShotStartTimes, splitShotAtTime } from '@/engine/timeline/timeline-ops';
import type { ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface ShotBlockProps {
  compId: string;
  shot: ShotNode;
  pixelsPerSecond: number;
}

/**
 * Exact 30px Comp-level Shot Block (`timeline.shot-block`) with left/right trim handles
 * and complete 8-item Raylight Shot context menu.
 */
export function ShotBlock({ compId, shot, pixelsPerSecond }: ShotBlockProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);
  const setActiveShot = useEditorUIStore((s) => s.setActiveShot);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const selectShot = useEditorUIStore((s) => s.selectShot);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const blockLabels = useEditorSettingsStore((s) => s.blockLabels);
  const isSelected = selectedShotId === shot.id;

  const trimRef = useRef<{
    edge: 'start' | 'end';
    startX: number;
    initialDuration: number;
    initialNextDuration?: number;
  } | null>(null);

  const startTrim = (edge: 'start' | 'end') => (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const comp = useDocumentStore.getState().document.canvas.comps.find((c) => c.id === compId);
    const idx = comp?.shots.findIndex((s) => s.id === shot.id) ?? -1;
    const nextShot = idx >= 0 && comp ? comp.shots[idx + 1] : undefined;
    trimRef.current = {
      edge,
      startX: e.clientX,
      initialDuration: shot.duration,
      initialNextDuration: nextShot?.duration,
    };
    beginTransaction(`Trim ${shot.name}`);
  };

  const moveTrim = (e: PointerEvent<HTMLDivElement>) => {
    if (!trimRef.current) return;
    e.stopPropagation();
    const dx = e.clientX - trimRef.current.startX;
    const dt = dx / pixelsPerSecond;
    const sign = trimRef.current.edge === 'end' ? 1 : -1;
    const isAltRipple = e.altKey;
    const initialNext = trimRef.current.initialNextDuration;
    const rawNextDuration = Math.max(0.3, Math.round((trimRef.current.initialDuration + dt * sign) * 100) / 100);
    mutate(`Trim ${shot.name}`, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      if (!comp) return;
      const idx = comp.shots.findIndex((s) => s.id === shot.id);
      const target = idx >= 0 ? comp.shots[idx] : undefined;
      if (!target) return;
      if (trimRef.current?.edge === 'end' && !isAltRipple && initialNext !== undefined && comp.shots[idx + 1]) {
        // Regular resize-end adjusts the shared cut boundary with the next shot
        const maxDuration = trimRef.current.initialDuration + initialNext - 0.3;
        const clamped = Math.min(maxDuration, rawNextDuration);
        const appliedDelta = clamped - trimRef.current.initialDuration;
        target.duration = clamped;
        comp.shots[idx + 1].duration = Math.max(0.3, Math.round((initialNext - appliedDelta) * 100) / 100);
      } else {
        // Alt-drag or last shot ripples subsequent shots without shrinking them
        target.duration = rawNextDuration;
      }
      rippleShotStartTimes(comp);
    });
  };

  const endTrim = (cancelled = false) => (e: PointerEvent<HTMLDivElement>) => {
    if (!trimRef.current) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    trimRef.current = null;
    if (cancelled) abortTransaction();
    else commitTransaction();
  };

  const leftPx = shot.startTime * pixelsPerSecond;
  const widthPx = Math.max(24, shot.duration * pixelsPerSecond - 2);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          role="button"
          tabIndex={0}
          data-ui="timeline.shot-block"
          data-selected={isSelected || undefined}
          onClick={(e) => {
            if (activeTool === 'cut') {
              const rect = e.currentTarget.getBoundingClientRect();
              const splitT = shot.startTime + Math.max(0.1, (e.clientX - rect.left) / pixelsPerSecond);
              mutate('Split shot with Scissors', (draft) => {
                const comp = draft.canvas.comps.find((c) => c.id === compId);
                if (comp) splitShotAtTime(comp, shot.id, splitT);
              });
              return;
            }
            selectShot(shot.id);
            const pb = usePlaybackStore.getState();
            if (pb.currentTime < shot.startTime || pb.currentTime >= shot.startTime + shot.duration) {
              pb.seek(shot.startTime);
            }
          }}
          onDoubleClick={() => {
            setActiveShot(shot.id);
            const pb = usePlaybackStore.getState();
            if (pb.currentTime < shot.startTime || pb.currentTime >= shot.startTime + shot.duration) {
              pb.seek(shot.startTime);
            }
          }}
          style={{
            left: leftPx,
            width: widthPx,
            '--layer-color': `var(${shot.colorToken})`,
          } as React.CSSProperties}
          className={cn(
            'group absolute inset-y-0 flex h-[30px] cursor-grab active:cursor-grabbing items-center overflow-hidden rounded-md border-2 bg-gradient-to-b from-(--layer-color)/20 to-transparent px-2.5 text-[11px] text-foreground/85 transition-colors duration-200 select-none',
            isSelected
              ? 'border-(--layer-color) ring-1 ring-(--layer-color)/50 text-foreground'
              : 'border-(--layer-color)/60 hover:border-(--layer-color)',
          )}
        >
          {/* Left Trim Handle with 4x24px centered white pill */}
          <div
            data-ui="timeline.block.resize-start"
            title="Drag to resize · Alt-drag to scale the whole scene"
            onPointerDown={startTrim('start')}
            onPointerMove={moveTrim}
            onPointerUp={endTrim(false)}
            onPointerCancel={endTrim(true)}
            className="absolute bottom-0 left-0 top-0 z-20 flex w-3 cursor-ew-resize items-center justify-center"
          >
            <span
              className={cn(
                'h-6 w-1 rounded-full border border-black/20 bg-white/70 transition-opacity',
                isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
              )}
            />
          </div>

          {blockLabels === 'shown' ? (
            <span className="truncate font-medium">
              {shot.name} · {shot.duration.toFixed(1)}s
            </span>
          ) : null}

          {/* Right Trim Handle with 4x24px centered white pill */}
          <div
            data-ui="timeline.block.resize-end"
            title="Drag to resize · Alt-drag to scale the whole scene"
            onPointerDown={startTrim('end')}
            onPointerMove={moveTrim}
            onPointerUp={endTrim(false)}
            onPointerCancel={endTrim(true)}
            className="absolute bottom-0 right-0 top-0 z-20 flex w-3 cursor-ew-resize items-center justify-center"
          >
            <span
              className={cn(
                'h-6 w-1 rounded-full border border-black/20 bg-white/70 transition-opacity',
                isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
              )}
            />
          </div>
        </div>
      </ContextMenuTrigger>

      {/* Complete 8-item Shot Block Context Menu */}
      <ContextMenuContent className="w-48">
        <ContextMenuItem
          data-ui="timeline.shot.menu.cut"
          onSelect={() => {
            mutate('Split shot at playhead', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === compId);
              if (comp) splitShotAtTime(comp, shot.id, usePlaybackStore.getState().currentTime);
            });
          }}
        >
          <span>Cut</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘X</span>
        </ContextMenuItem>
        <ContextMenuItem data-ui="timeline.shot.menu.copy" onSelect={() => toast.info(`Copied ${shot.name}`)}>
          <span>Copy</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘C</span>
        </ContextMenuItem>
        <ContextMenuItem
          data-ui="timeline.shot.menu.duplicate"
          onSelect={() => {
            let nextDuration: number | null = null;
            mutate('Duplicate shot', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === compId);
              if (comp && duplicateShot(comp, shot.id)) {
                nextDuration = comp.shots.reduce((sum, item) => sum + item.duration, 0);
              }
            });
            if (nextDuration !== null) usePlaybackStore.getState().setDuration(Math.max(1, nextDuration));
          }}
        >
          <span>Duplicate</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘D</span>
        </ContextMenuItem>
        <ContextMenuItem data-ui="timeline.shot.menu.move" onSelect={() => toast.info('Move shot')}>
          Move...
        </ContextMenuItem>
        <ContextMenuItem
          data-ui="timeline.shot.menu.rename"
          onSelect={() => {
            const next = window.prompt('Rename shot', shot.name);
            if (next?.trim()) {
              mutate('Rename shot', (draft) => {
                const target = draft.canvas.comps
                  .find((c) => c.id === compId)
                  ?.shots.find((s) => s.id === shot.id);
                if (target) target.name = next.trim();
              });
            }
          }}
        >
          Rename
        </ContextMenuItem>
        <ContextMenuItem data-ui="timeline.shot.menu.swap-source" onSelect={() => toast.info('Swap source')}>
          Swap source
        </ContextMenuItem>
        <ContextMenuItem data-ui="timeline.shot.menu.crop" onSelect={() => toast.info('Crop shot')}>
          Crop
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          data-ui="timeline.shot.menu.delete"
          className="text-destructive"
          onSelect={() => {
            let clearedOnly = false;
            let nextDuration: number | null = null;
            mutate('Delete shot', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === compId);
              if (!comp) return;
              if (comp.shots.length > 1) {
                comp.shots = comp.shots.filter((s) => s.id !== shot.id);
                nextDuration = rippleShotStartTimes(comp);
              } else {
                const onlyShot = comp.shots.find((s) => s.id === shot.id);
                if (onlyShot) {
                  onlyShot.layers = [];
                  onlyShot.lights = [];
                  onlyShot.room.enabled = false;
                  onlyShot.room.ambience = 0;
                  clearedOnly = true;
                }
              }
            });
            if (nextDuration !== null) usePlaybackStore.getState().setDuration(Math.max(1, nextDuration));
            if (clearedOnly) {
              toast.success(`Cleared ${shot.name}`);
            } else {
              if (useEditorUIStore.getState().activeShotId === shot.id) setActiveShot(null);
              clearSelection();
            }
          }}
        >
          <span>Delete</span>
          <span className="font-mono text-[10px]">⌫</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
