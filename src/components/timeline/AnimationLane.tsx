import { useRef, useState, type PointerEvent } from 'react';
import { toast } from 'sonner';
import { EasingValuesDialog } from '@/components/timeline/EasingValuesDialog';
import { Button } from '@/components/ui/Button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { NumberField } from '@/components/ui/NumberField';
import { cn } from '@/lib/cn';
import { buildNormalizedEasingPath } from '@/engine/animation/easing';
import { updateLayerById } from '@/lib/layer-tree-ops';
import { clonePlain } from '@/lib/clone-plain';
import { createId } from '@/model/factories';
import type { AnimationBlock, ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

let copiedAnimationBlock: AnimationBlock | null = null;

export interface AnimationLaneProps {
  compId: string;
  shotId: string;
  layerId?: string;
  lightId?: string;
  ownerKind?: 'layer' | 'room' | 'light';
  block: AnimationBlock;
  pixelsPerSecond: number;
}

function updateOwnerAnimations(
  shot: ShotNode,
  ownerKind: 'layer' | 'room' | 'light',
  layerId: string | undefined,
  lightId: string | undefined,
  fn: (list: AnimationBlock[]) => AnimationBlock[],
): void {
  if (ownerKind === 'room') {
    shot.room.animations = fn(shot.room.animations ?? []);
  } else if (ownerKind === 'light' && lightId) {
    const targetLight = shot.lights.find((l) => l.id === lightId);
    if (targetLight) targetLight.animations = fn(targetLight.animations ?? []);
  } else if (layerId) {
    updateLayerById(shot.layers, layerId, (l) => {
      l.animations = fn(l.animations);
    });
  }
}

/**
 * Per-property `timeline.animation-block` sub-lane with drag-to-slide, left/right trim handles,
 * inline easing curve preview, and complete 6-item Raylight Animation Block context menu.
 */
export function AnimationLane({
  compId,
  shotId,
  layerId,
  lightId,
  ownerKind = 'layer',
  block,
  pixelsPerSecond,
}: AnimationLaneProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);
  const selectedBlockIds = useEditorUIStore((s) => s.selectedBlockIds);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const selectRoom = useEditorUIStore((s) => s.selectRoom);
  const selectLight = useEditorUIStore((s) => s.selectLight);
  const selectBlock = useEditorUIStore((s) => s.selectBlock);
  const setInspectorTab = useEditorUIStore((s) => s.setInspectorTab);
  const blockCurves = useEditorSettingsStore((s) => s.blockCurves);
  const [easingOpen, setEasingOpen] = useState(false);

  const dragRef = useRef<{
    mode: 'move' | 'start' | 'end';
    startX: number;
    initStart: number;
    initDur: number;
  } | null>(null);

  const isSelected = selectedBlockIds.includes(block.id);

  const focusBlockInInspector = (additive = false) => {
    if (ownerKind === 'room') selectRoom();
    else if (ownerKind === 'light' && lightId) selectLight(lightId);
    else if (layerId) selectLayer(layerId);
    selectBlock(block.id, { additive });
    setInspectorTab('animate');
  };

  const updateThisBlock = (fn: (target: AnimationBlock) => void) => {
    mutate(`Edit ${block.property} animation`, (draft) => {
      const shot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shotId);
      if (!shot) return;
      updateOwnerAnimations(shot, ownerKind, layerId, lightId, (list) => {
        const target = list.find((a) => a.id === block.id);
        if (target) fn(target);
        return list;
      });
    });
  };

  const onDown = (mode: 'move' | 'start' | 'end') => (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    focusBlockInInspector(e.metaKey || e.ctrlKey);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      initStart: block.startTime,
      initDur: block.duration,
    };
    beginTransaction(`Edit ${block.property} animation`);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dt = (e.clientX - dragRef.current.startX) / pixelsPerSecond;
    const { mode, initStart, initDur } = dragRef.current;

    mutate(`Edit ${block.property} animation`, (draft) => {
      const shot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shotId);
      if (!shot) return;
      updateOwnerAnimations(shot, ownerKind, layerId, lightId, (list) => {
        const target = list.find((a) => a.id === block.id);
        if (!target) return list;
        if (mode === 'move') {
          target.startTime = Math.max(0, Math.round((initStart + dt) * 100) / 100);
        } else if (mode === 'end') {
          target.duration = Math.max(0.15, Math.round((initDur + dt) * 100) / 100);
        } else {
          const nextStart = Math.max(0, Math.min(initStart + initDur - 0.15, initStart + dt));
          target.startTime = Math.round(nextStart * 100) / 100;
          target.duration = Math.round((initStart + initDur - nextStart) * 100) / 100;
        }
        return list;
      });
    });
  };

  const onUp = (cancelled = false) => (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    if (cancelled) abortTransaction();
    else commitTransaction();
  };

  const curvePathD = buildNormalizedEasingPath(block.easing, block.duration, 48);

  return (
    <div className="relative mt-1 h-[30px] w-full">
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            role="button"
            tabIndex={0}
            aria-label={`${block.property} animation`}
            aria-pressed={isSelected}
            data-ui="timeline.animation-block"
            onPointerDown={onDown('move')}
            onPointerMove={onMove}
            onPointerUp={onUp(false)}
            onPointerCancel={onUp(true)}
            onDoubleClick={(e) => {
              e.stopPropagation();
              focusBlockInInspector(false);
              setEasingOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                focusBlockInInspector(false);
                setEasingOpen(true);
              }
            }}
            style={{
              left: block.startTime * pixelsPerSecond,
              width: Math.max(24, block.duration * pixelsPerSecond),
              '--layer-color': 'var(--color-animation)',
            } as React.CSSProperties}
            className={cn(
              'group absolute inset-y-0 flex cursor-grab active:cursor-grabbing items-center overflow-hidden rounded-md border-2 border-(--layer-color)/60 bg-gradient-to-b from-(--layer-color)/20 to-transparent transition-colors duration-200 hover:border-(--layer-color) select-none',
              isSelected && 'border-(--layer-color)',
            )}
          >
            <div
              data-ui="timeline.block.resize-start"
              title="Drag to resize"
              onPointerDown={onDown('start')}
              onPointerMove={onMove}
              onPointerUp={onUp(false)}
              onPointerCancel={onUp(true)}
              className="absolute bottom-0 left-0 top-0 z-20 flex w-3 cursor-ew-resize items-center justify-center"
            >
              <span className="h-6 w-1 rounded-full border border-black/20 bg-white/70 opacity-0 transition-opacity group-hover:opacity-100" />
            </div>

            {/* Dual-layer Raylight Easing Curve SVG (0.16 area fill + 1px non-scaling stroke) */}
            {blockCurves !== 'hidden' ? (
              <div
                className={cn(
                  'pointer-events-none absolute inset-x-0 bottom-0.5 top-1 text-[var(--color-animation)]',
                  blockCurves === 'hover' && 'opacity-0 transition-opacity group-hover:opacity-100',
                )}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full"
                >
                  <path d={`${curvePathD} L100 100 L0 100 Z`} fill="currentColor" fillOpacity="0.16" />
                </svg>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full"
                >
                  <path
                    d={curvePathD}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.9"
                    strokeWidth="1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>
            ) : null}

            <div
              data-ui="timeline.block.resize-end"
              title="Drag to resize"
              onPointerDown={onDown('end')}
              onPointerMove={onMove}
              onPointerUp={onUp(false)}
              onPointerCancel={onUp(true)}
              className="absolute bottom-0 right-0 top-0 z-20 flex w-3 cursor-ew-resize items-center justify-center"
            >
              <span className="h-6 w-1 rounded-full border border-black/20 bg-white/70 opacity-0 transition-opacity group-hover:opacity-100" />
            </div>
          </div>
        </ContextMenuTrigger>

        {/* Complete 6-item Animation Block Context Menu */}
        <ContextMenuContent className="w-48">
          <ContextMenuItem
            data-ui="timeline.animation-block.menu.edit-easing"
            onSelect={() => {
              focusBlockInInspector(false);
              setEasingOpen(true);
            }}
          >
            <span>Edit easing</span>
            <span className="font-mono text-[10px] text-muted-foreground">↵</span>
          </ContextMenuItem>
          <ContextMenuItem
            data-ui="timeline.animation-block.menu.add-cut"
            onSelect={() => {
              const t = usePlaybackStore.getState().currentTime;
              mutate('Split animation block', (draft) => {
                const shot = draft.canvas.comps
                  .find((c) => c.id === compId)
                  ?.shots.find((s) => s.id === shotId);
                if (!shot) return;
                const localT = t - shot.startTime;
                if (localT <= block.startTime + 0.1 || localT >= block.startTime + block.duration - 0.1) return;
                updateOwnerAnimations(shot, ownerKind, layerId, lightId, (list) => {
                  const target = list.find((a) => a.id === block.id);
                  if (!target) return list;
                  const origEnd = target.startTime + target.duration;
                  target.duration = Math.round((localT - target.startTime) * 100) / 100;
                  const second = clonePlain(target);
                  second.id = createId('anim');
                  second.startTime = Math.round(localT * 100) / 100;
                  second.duration = Math.round((origEnd - localT) * 100) / 100;
                  list.push(second);
                  return list;
                });
              });
            }}
          >
            Add cut here
          </ContextMenuItem>
          <ContextMenuItem
            data-ui="timeline.animation-block.menu.copy"
            onSelect={() => {
              copiedAnimationBlock = structuredClone(block);
              toast.success(`Copied ${block.property} animation`);
            }}
          >
            <span>Copy</span>
            <span className="font-mono text-[10px] text-muted-foreground">⌘C</span>
          </ContextMenuItem>
          <ContextMenuItem
            data-ui="timeline.animation-block.menu.paste"
            disabled={!copiedAnimationBlock}
            onSelect={() => {
              if (!copiedAnimationBlock) return;
              const t = usePlaybackStore.getState().currentTime;
              mutate('Paste animation at playhead', (draft) => {
                const shot = draft.canvas.comps
                  .find((c) => c.id === compId)
                  ?.shots.find((s) => s.id === shotId);
                if (!shot || !copiedAnimationBlock) return;
                updateOwnerAnimations(shot, ownerKind, layerId, lightId, (list) => {
                  const pasted = structuredClone(copiedAnimationBlock!);
                  pasted.id = createId('anim');
                  pasted.startTime = Math.max(0, Math.round((t - shot.startTime) * 100) / 100);
                  list.push(pasted);
                  return list;
                });
              });
            }}
          >
            <span>Paste at playhead</span>
            <span className="font-mono text-[10px] text-muted-foreground">⌘V</span>
          </ContextMenuItem>
          <ContextMenuItem
            data-ui="timeline.animation-block.menu.duplicate"
            onSelect={() =>
              mutate('Duplicate animation block', (draft) => {
                const shot = draft.canvas.comps
                  .find((c) => c.id === compId)
                  ?.shots.find((s) => s.id === shotId);
                if (!shot) return;
                updateOwnerAnimations(shot, ownerKind, layerId, lightId, (list) => {
                  const copy = structuredClone(block);
                  copy.id = createId('anim');
                  copy.startTime = Math.round((block.startTime + block.duration) * 100) / 100;
                  list.push(copy);
                  return list;
                });
              })
            }
          >
            <span>Duplicate</span>
            <span className="font-mono text-[10px] text-muted-foreground">⌘D</span>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            data-ui="timeline.animation-block.menu.delete"
            className="text-destructive"
            onSelect={() =>
              mutate('Delete animation block', (draft) => {
                const shot = draft.canvas.comps
                  .find((c) => c.id === compId)
                  ?.shots.find((s) => s.id === shotId);
                if (!shot) return;
                updateOwnerAnimations(shot, ownerKind, layerId, lightId, (list) =>
                  list.filter((a) => a.id !== block.id),
                );
              })
            }
          >
            <span>Delete</span>
            <span className="font-mono text-[10px]">⌫</span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      <EasingValuesDialog
        open={easingOpen}
        onOpenChange={setEasingOpen}
        title={`${block.property} animation`}
        easing={block.easing}
        durationSec={block.duration}
        onChangeEasing={(next) => updateThisBlock((t) => { t.easing = next; })}
        valuesSlot={
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                prefix="Start"
                unit="s"
                value={block.startTime}
                min={0}
                max={60}
                step={0.05}
                onChange={(v) => updateThisBlock((t) => { t.startTime = v; })}
              />
              <NumberField
                prefix="Dur"
                unit="s"
                value={block.duration}
                min={0.1}
                max={60}
                step={0.05}
                onChange={(v) => updateThisBlock((t) => { t.duration = v; })}
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Direction</span>
              <div className="flex items-center gap-1">
                <Button
                  size="xs"
                  variant={block.direction === 'settle-into-rest' ? 'primary' : 'secondary'}
                  onClick={() => updateThisBlock((t) => { t.direction = 'settle-into-rest'; })}
                >
                  ← Settle into rest
                </Button>
                <Button
                  size="xs"
                  variant={block.direction === 'move-away-from-rest' ? 'primary' : 'secondary'}
                  onClick={() => updateThisBlock((t) => { t.direction = 'move-away-from-rest'; })}
                >
                  Move away →
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Mode</span>
              <div className="flex items-center gap-1">
                {(['relative', 'pinned'] as const).map((m) => (
                  <Button
                    key={m}
                    size="xs"
                    variant={block.mode === m ? 'primary' : 'secondary'}
                    onClick={() => updateThisBlock((t) => { t.mode = m; })}
                    className="capitalize"
                  >
                    {m}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        }
      />
    </div>
  );
}
