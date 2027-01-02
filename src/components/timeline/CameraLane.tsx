import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { toast } from 'sonner';
import { EasingValuesDialog } from '@/components/timeline/EasingValuesDialog';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { buildNormalizedEasingPath } from '@/engine/animation/easing';
import { cn } from '@/lib/cn';
import { clonePlain } from '@/lib/clone-plain';
import { createCameraMoveBlock, createId } from '@/model/factories';
import type { CameraMoveBlock, ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

let copiedCameraMove: CameraMoveBlock | null = null;

/**
 * 1-to-1 Raylight `Camera` Timeline Lane (`data-tour="camera-lane"`):
 * - Hovering empty space previews a 1000ms dashed `--color-camera-zoom` green block
 * - Clicking empty space creates a 1000ms `Camera move` block and opens the Camera Move Inspector
 * - Renders `30px` `--color-camera-zoom` blocks with dual-layer easing curve SVG, white pill trim handles,
 *   and 7-item right-click Context Menu.
 */
export function CameraLane({
  compId,
  shot,
  pixelsPerSecond,
}: {
  compId: string;
  shot: ShotNode;
  pixelsPerSecond: number;
}) {
  const laneRef = useRef<HTMLDivElement>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [easingOpenMoveId, setEasingOpenMoveId] = useState<string | null>(null);
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);

  const selectedCameraMoveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const selectCameraMove = useEditorUIStore((s) => s.selectCameraMove);
  const blockCurves = useEditorSettingsStore((s) => s.blockCurves);

  const dragRef = useRef<{
    pointerId: number;
    moveId: string;
    mode: 'move' | 'start' | 'end';
    startX: number;
    initStart: number;
    initDur: number;
  } | null>(null);

  useEffect(() => {
    const cancel = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      abortTransaction();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !dragRef.current) return;
      event.stopPropagation();
      cancel();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      cancel();
    };
  }, [abortTransaction]);

  const moves = shot.camera.moves ?? [];
  const laneWidth = Math.max(40, shot.duration * pixelsPerSecond);

  const handleCreateAt = (localStartSec: number) => {
    const start = Math.max(0, Math.round(Math.min(localStartSec, Math.max(0, shot.duration - 0.2)) * 100) / 100);
    const dur = Math.min(1, Math.max(0.3, Math.round((shot.duration - start) * 100) / 100));
    const block = createCameraMoveBlock(start, dur);
    mutate('Add camera move', (draft) => {
      const target = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id);
      if (!target) return;
      if (!target.camera.moves) target.camera.moves = [];
      target.camera.moves.push(block);
    });
    selectCameraMove(block.id, shot.id);
  };

  const onBlockDown =
    (block: CameraMoveBlock, mode: 'move' | 'start' | 'end') =>
    (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || dragRef.current) return;
      e.stopPropagation();
      selectCameraMove(block.id, shot.id);
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        pointerId: e.pointerId,
        moveId: block.id,
        mode,
        startX: e.clientX,
        initStart: block.startTime,
        initDur: block.duration,
      };
      beginTransaction('Edit camera move');
    };

  const onBlockMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dt = (e.clientX - drag.startX) / pixelsPerSecond;
    mutate('Edit camera move', (draft) => {
      const target = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id)
        ?.camera.moves?.find((m) => m.id === drag.moveId);
      if (!target) return;
      if (drag.mode === 'move') {
        target.startTime = Math.max(0, Math.round((drag.initStart + dt) * 100) / 100);
      } else if (drag.mode === 'end') {
        target.duration = Math.max(0.15, Math.round((drag.initDur + dt) * 100) / 100);
      } else {
        const nextStart = Math.max(0, Math.min(drag.initStart + drag.initDur - 0.15, drag.initStart + dt));
        target.startTime = Math.round(nextStart * 100) / 100;
        target.duration = Math.round((drag.initStart + drag.initDur - nextStart) * 100) / 100;
      }
    });
  };

  const onBlockUp = (cancelled = false) => (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (cancelled) abortTransaction();
    else commitTransaction();
  };

  return (
    <div
      ref={laneRef}
      data-ui="timeline.camera-lane"
      data-tour="camera-lane"
      style={{ width: laneWidth }}
      onPointerMove={(e) => {
        const rect = laneRef.current?.getBoundingClientRect();
        if (!rect) return;
        const localT = Math.max(0, (e.clientX - rect.left) / pixelsPerSecond);
        const insideExisting = moves.some((m) => localT >= m.startTime && localT <= m.startTime + m.duration);
        setHoverTime(insideExisting ? null : localT);
      }}
      onPointerLeave={() => setHoverTime(null)}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const rect = laneRef.current?.getBoundingClientRect();
        if (!rect) return;
        const localT = Math.max(0, (e.clientX - rect.left) / pixelsPerSecond);
        handleCreateAt(localT);
      }}
      className="relative mt-1 h-[30px] cursor-pointer"
    >
      {/* Dashed 1000ms Green Hover Preview */}
      {hoverTime !== null ? (
        <div
          aria-hidden="true"
          style={{
            left: hoverTime * pixelsPerSecond,
            width: Math.max(24, Math.min(1, Math.max(0.2, shot.duration - hoverTime)) * pixelsPerSecond),
            '--layer-color': 'var(--color-camera-zoom)',
          } as React.CSSProperties}
          className="pointer-events-none absolute inset-y-0 rounded-md border-2 border-dashed border-(--layer-color)/60 bg-gradient-to-b from-(--layer-color)/20 to-transparent"
        />
      ) : null}

      {moves.map((block) => {
        const isSelected = selectedCameraMoveId === block.id;
        const curvePathD = buildNormalizedEasingPath(block.easing, block.duration, 48);

        return (
          <ContextMenu key={block.id}>
            <ContextMenuTrigger asChild>
              <div
                role="button"
                tabIndex={0}
                aria-label="Camera move"
                aria-pressed={isSelected}
                onPointerDown={onBlockDown(block, 'move')}
                onPointerMove={onBlockMove}
                onPointerUp={onBlockUp(false)}
                onPointerCancel={onBlockUp(true)}
                onLostPointerCapture={onBlockUp(true)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  selectCameraMove(block.id, shot.id);
                  setEasingOpenMoveId(block.id);
                }}
                style={{
                  left: block.startTime * pixelsPerSecond,
                  width: Math.max(24, block.duration * pixelsPerSecond),
                  '--layer-color': 'var(--color-camera-zoom)',
                } as React.CSSProperties}
                className={cn(
                  'group absolute inset-y-0 flex cursor-grab active:cursor-grabbing items-center overflow-hidden rounded-md border-2 border-(--layer-color) bg-gradient-to-b transition-colors select-none',
                  isSelected
                    ? 'from-(--layer-color)/60 to-(--layer-color)/10'
                    : 'from-(--layer-color)/20 to-transparent',
                )}
              >
                <div
                  data-ui="timeline.block.resize-start"
                  onPointerDown={onBlockDown(block, 'start')}
                  onPointerMove={onBlockMove}
                  onPointerUp={onBlockUp(false)}
                  onPointerCancel={onBlockUp(true)}
                  onLostPointerCapture={onBlockUp(true)}
                  className="absolute bottom-0 left-0 top-0 z-20 flex w-3 cursor-ew-resize items-center justify-center"
                >
                  <span className="h-6 w-1 rounded-full border border-black/20 bg-white/70 opacity-0 transition-opacity group-hover:opacity-100" />
                </div>

                {blockCurves !== 'hidden' ? (
                  <div
                    className={cn(
                      'pointer-events-none absolute inset-x-0 bottom-0.5 top-1 text-[var(--color-camera-zoom)]',
                      blockCurves === 'hover' && 'opacity-0 transition-opacity group-hover:opacity-100',
                    )}
                  >
                    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                      <path d={`${curvePathD} L100 100 L0 100 Z`} fill="currentColor" fillOpacity="0.16" />
                    </svg>
                    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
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
                  onPointerDown={onBlockDown(block, 'end')}
                  onPointerMove={onBlockMove}
                  onPointerUp={onBlockUp(false)}
                  onPointerCancel={onBlockUp(true)}
                  onLostPointerCapture={onBlockUp(true)}
                  className="absolute bottom-0 right-0 top-0 z-20 flex w-3 cursor-ew-resize items-center justify-center"
                >
                  <span className="h-6 w-1 rounded-full border border-black/20 bg-white/70 opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
              </div>
            </ContextMenuTrigger>

            {/* 7-Item Camera Move Context Menu */}
            <ContextMenuContent className="w-48">
              <ContextMenuItem
                onSelect={() => {
                  selectCameraMove(block.id, shot.id);
                  setEasingOpenMoveId(block.id);
                }}
              >
                <span>Edit easing</span>
                <span className="font-mono text-[10px] text-muted-foreground">↵</span>
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() => {
                  const t = usePlaybackStore.getState().currentTime;
                  mutate('Split camera move', (draft) => {
                    const targetShot = draft.canvas.comps
                      .find((c) => c.id === compId)
                      ?.shots.find((s) => s.id === shot.id);
                    const target = targetShot?.camera.moves?.find((m) => m.id === block.id);
                    if (!targetShot || !target) return;
                    const localT = t - targetShot.startTime;
                    if (localT <= target.startTime + 0.1 || localT >= target.startTime + target.duration - 0.1) return;
                    const origEnd = target.startTime + target.duration;
                    target.duration = Math.round((localT - target.startTime) * 100) / 100;
                    const second = clonePlain(target);
                    second.id = createId('cammove');
                    second.startTime = Math.round(localT * 100) / 100;
                    second.duration = Math.round((origEnd - localT) * 100) / 100;
                    targetShot.camera.moves?.push(second);
                  });
                }}
              >
                Add cut here
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() => {
                  copiedCameraMove = structuredClone(block);
                  toast.success('Copied camera move');
                }}
              >
                <span>Copy</span>
                <span className="font-mono text-[10px] text-muted-foreground">⌘C</span>
              </ContextMenuItem>
              <ContextMenuItem
                disabled={!copiedCameraMove}
                onSelect={() => {
                  if (!copiedCameraMove) return;
                  const t = usePlaybackStore.getState().currentTime;
                  mutate('Paste camera move', (draft) => {
                    const targetShot = draft.canvas.comps
                      .find((c) => c.id === compId)
                      ?.shots.find((s) => s.id === shot.id);
                    if (!targetShot || !copiedCameraMove) return;
                    if (!targetShot.camera.moves) targetShot.camera.moves = [];
                    const pasted = structuredClone(copiedCameraMove);
                    pasted.id = createId('cammove');
                    pasted.startTime = Math.max(0, Math.round((t - targetShot.startTime) * 100) / 100);
                    targetShot.camera.moves.push(pasted);
                  });
                }}
              >
                <span>Paste at playhead</span>
                <span className="font-mono text-[10px] text-muted-foreground">⌘V</span>
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={() =>
                  mutate('Duplicate camera move', (draft) => {
                    const targetShot = draft.canvas.comps
                      .find((c) => c.id === compId)
                      ?.shots.find((s) => s.id === shot.id);
                    if (!targetShot) return;
                    const copy = structuredClone(block);
                    copy.id = createId('cammove');
                    copy.startTime = Math.round((block.startTime + block.duration) * 100) / 100;
                    targetShot.camera.moves?.push(copy);
                  })
                }
              >
                <span>Duplicate</span>
                <span className="font-mono text-[10px] text-muted-foreground">⌘D</span>
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem
                className="text-destructive"
                onSelect={() => {
                  mutate('Delete camera move', (draft) => {
                    const targetShot = draft.canvas.comps
                      .find((c) => c.id === compId)
                      ?.shots.find((s) => s.id === shot.id);
                    if (!targetShot?.camera.moves) return;
                    targetShot.camera.moves = targetShot.camera.moves.filter((m) => m.id !== block.id);
                  });
                  if (useEditorUIStore.getState().selectedCameraMoveId === block.id) selectCameraMove(null);
                }}
              >
                <span>Delete</span>
                <span className="font-mono text-[10px]">⌫</span>
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        );
      })}

      {(() => {
        const targetMove = moves.find((m) => m.id === easingOpenMoveId);
        if (!targetMove) return null;
        return (
          <EasingValuesDialog
            open={true}
            onOpenChange={(open) => { if (!open) setEasingOpenMoveId(null); }}
            title="Camera move"
            easing={targetMove.easing}
            durationSec={targetMove.duration}
            onChangeEasing={(next) =>
              mutate('Camera move easing', (draft) => {
                const m = draft.canvas.comps
                  .find((c) => c.id === compId)
                  ?.shots.find((s) => s.id === shot.id)
                  ?.camera.moves?.find((x) => x.id === targetMove.id);
                if (m) m.easing = next;
              })
            }
          />
        );
      })()}
    </div>
  );
}
