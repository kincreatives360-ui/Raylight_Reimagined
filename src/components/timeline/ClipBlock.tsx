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
import { splitShotAtTime } from '@/engine/timeline/timeline-ops';
import { duplicateLayerInShot, moveLayerOrder, removeLayerById, updateLayerById } from '@/lib/layer-tree-ops';
import type { LayerNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface ClipBlockProps {
  compId: string;
  shotId: string;
  layer: LayerNode;
  pixelsPerSecond: number;
}

export function ClipBlock({ compId, shotId, layer, pixelsPerSecond }: ClipBlockProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);
  const setInspectorTab = useEditorUIStore((s) => s.setInspectorTab);
  const setSidebarTab = useEditorUIStore((s) => s.setSidebarTab);
  const activeTool = useEditorUIStore((s) => s.activeTool);

  const dragRef = useRef<{
    mode: 'move' | 'start' | 'end';
    startX: number;
    initStart: number;
    initDur: number;
  } | null>(null);

  const onDown = (mode: 'move' | 'start' | 'end') => (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (activeTool === 'cut' && mode === 'move') {
      const rect = e.currentTarget.getBoundingClientRect();
      const localClickT = layer.clipStart + Math.max(0, (e.clientX - rect.left) / pixelsPerSecond);
      mutate('Split shot with Scissors', (draft) => {
        const comp = draft.canvas.comps.find((c) => c.id === compId);
        const shot = comp?.shots.find((s) => s.id === shotId);
        if (comp && shot) {
          splitShotAtTime(comp, shot.id, shot.startTime + localClickT);
        }
      });
      return;
    }
    selectLayer(layer.id, { additive: e.metaKey || e.ctrlKey });
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      initStart: layer.clipStart,
      initDur: layer.clipDuration,
    };
    beginTransaction(`Edit clip ${layer.name}`);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dt = (e.clientX - dragRef.current.startX) / pixelsPerSecond;
    const { mode, initStart, initDur } = dragRef.current;

    mutate(`Edit clip ${layer.name}`, (draft) => {
      const shot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shotId);
      if (!shot) return;
      updateLayerById(shot.layers, layer.id, (l) => {
        if (mode === 'move') {
          l.clipStart = Math.max(0, Math.round((initStart + dt) * 100) / 100);
        } else if (mode === 'end') {
          l.clipDuration = Math.max(0.2, Math.round((initDur + dt) * 100) / 100);
        } else {
          const nextStart = Math.max(0, Math.min(initStart + initDur - 0.2, initStart + dt));
          l.clipStart = Math.round(nextStart * 100) / 100;
          l.clipDuration = Math.round((initStart + initDur - nextStart) * 100) / 100;
        }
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

  const colorVar =
    layer.type === 'effects'
      ? 'var(--color-adjustment)'
      : layer.type === 'frame' || layer.type === 'cloner'
        ? 'var(--color-frame)'
        : layer.type === 'group'
          ? 'oklch(62% 0 0)'
          : layer.type === 'text'
            ? 'var(--color-text)'
            : layer.type === 'rectangle' || layer.type === 'ellipse'
              ? 'var(--color-shape)'
              : 'var(--color-asset-layer)';

  const isSelected = selectedLayerIds.includes(layer.id);
  const isMedia = layer.type === 'image' || layer.type === 'video';

  return (
    <div className="relative mt-1 h-[30px] w-full">
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            data-ui={layer.type === 'group' ? 'timeline.group-clip-block' : 'timeline.clip-block'}
            onPointerDown={onDown('move')}
            onPointerMove={onMove}
            onPointerUp={onUp(false)}
            onPointerCancel={onUp(true)}
            style={{
              left: layer.clipStart * pixelsPerSecond,
              width: Math.max(24, layer.clipDuration * pixelsPerSecond),
              '--layer-color': colorVar,
            } as React.CSSProperties}
            className={cn(
              'group absolute inset-y-0 flex cursor-grab active:cursor-grabbing items-center overflow-hidden rounded-md border-2 border-(--layer-color)/60 bg-gradient-to-b from-(--layer-color)/20 to-transparent px-2 text-[10px] text-foreground/85 transition-colors duration-200 hover:border-(--layer-color) hover:from-(--layer-color)/60 hover:to-(--layer-color)/10 select-none',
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

        <ContextMenuContent className="w-48">
          <ContextMenuItem
            onSelect={() => {
              mutate(`Duplicate ${layer.name}`, (draft) => {
                const shot = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((s) => s.id === shotId);
                if (shot) duplicateLayerInShot(shot, layer.id);
              });
            }}
          >
            <span>Duplicate</span>
            <span className="font-mono text-[10px] text-muted-foreground">⌘D</span>
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() => {
              const t = usePlaybackStore.getState().currentTime;
              mutate('Split at playhead', (draft) => {
                const comp = draft.canvas.comps.find((c) => c.id === compId);
                if (comp) splitShotAtTime(comp, shotId, t);
              });
            }}
          >
            Split at playhead
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() => {
              selectLayer(layer.id);
              setInspectorTab('animate');
            }}
          >
            Animate
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            onSelect={() =>
              mutate('Bring to front', (draft) => {
                const shot = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((s) => s.id === shotId);
                if (shot) moveLayerOrder(shot.layers, layer.id, 'front');
              })
            }
          >
            Bring to front
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() =>
              mutate('Send to back', (draft) => {
                const shot = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((s) => s.id === shotId);
                if (shot) moveLayerOrder(shot.layers, layer.id, 'back');
              })
            }
          >
            Send to back
          </ContextMenuItem>
          {isMedia ? (
            <>
              <ContextMenuItem onSelect={() => setSidebarTab('assets')}>Swap source</ContextMenuItem>
              <ContextMenuItem
                onSelect={() => {
                  mutate('Toggle crop', (draft) => {
                    const shot = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((s) => s.id === shotId);
                    if (shot) {
                      updateLayerById(shot.layers, layer.id, (l) => {
                        l.mask.enabled = !l.mask.enabled;
                        l.mask.visible = true;
                      });
                    }
                  });
                  toast.success('Toggled crop mask');
                }}
              >
                Crop
              </ContextMenuItem>
            </>
          ) : null}
          <ContextMenuSeparator />
          <ContextMenuItem
            className="text-destructive"
            onSelect={() => {
              mutate(`Delete ${layer.name}`, (draft) => {
                const shot = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((s) => s.id === shotId);
                if (shot) removeLayerById(shot.layers, layer.id);
              });
              clearSelection();
            }}
          >
            <span>Delete</span>
            <span className="font-mono text-[10px]">⌫</span>
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </div>
  );
}
