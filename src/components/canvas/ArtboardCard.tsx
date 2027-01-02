import { useRef, useState, type DragEvent, type PointerEvent } from 'react';
import { ArtboardHeader } from '@/components/canvas/ArtboardHeader';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { WebGLCanvas } from '@/engine/webgl/WebGLCanvas';
import { cn } from '@/lib/cn';
import type { CompNode } from '@/model/project-document';

export interface ArtboardCardProps {
  comp: CompNode;
  zoom: number;
  selected: boolean;
  isDropTarget: boolean;
  onSelect: () => void;
  onOpen: () => void;
  onAskSidekick: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onZoomToSelection: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragDelta: (worldDx: number, worldDy: number) => void;
  onDragEnd: () => void;
  onDropLooseLayer: (layerId: string) => void;
}

export function ArtboardCard({
  comp,
  zoom,
  selected,
  isDropTarget,
  onSelect,
  onOpen,
  onAskSidekick,
  onRename,
  onDuplicate,
  onZoomToSelection,
  onDelete,
  onDragStart,
  onDragDelta,
  onDragEnd,
  onDropLooseLayer,
}: ArtboardCardProps) {
  const dragRef = useRef<{ lastX: number; lastY: number } | null>(null);
  const [dragHover, setDragHover] = useState(false);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { lastX: e.clientX, lastY: e.clientY };
    onDragStart();
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = (e.clientX - dragRef.current.lastX) / zoom;
    const dy = (e.clientY - dragRef.current.lastY) / zoom;
    dragRef.current = { lastX: e.clientX, lastY: e.clientY };
    if (dx !== 0 || dy !== 0) onDragDelta(dx, dy);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    onDragEnd();
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('application/x-raylight-layer')) {
      e.preventDefault();
      if (!dragHover) setDragHover(true);
    }
  };

  const handleDragLeave = () => {
    if (dragHover) setDragHover(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    setDragHover(false);
    const layerId = e.dataTransfer.getData('application/x-raylight-layer');
    if (layerId) {
      e.preventDefault();
      onDropLooseLayer(layerId);
    }
  };

  const bgColor = comp.background.type === 'color' ? `#${comp.background.hex}` : '#000102';
  const headerScale = Math.min(4, Math.max(1, 1 / zoom));

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-ui="canvas.artboard"
          data-comp-id={comp.id}
          style={{
            left: comp.canvasPosition.x,
            top: comp.canvasPosition.y,
            width: comp.width,
            height: comp.height,
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className="absolute select-none"
        >
          {/* Counter-scaled header so labels remain legible at 20% overview zoom */}
          <div
            className="absolute bottom-full left-0 origin-bottom-left"
            style={{ transform: `scale(${headerScale})`, width: comp.width / headerScale }}
          >
            <ArtboardHeader
              comp={comp}
              selected={selected}
              onOpen={onOpen}
              onAskSidekick={onAskSidekick}
            />
          </div>

          {/* Live Comp Content Surface (no text overlay on the comp screen) */}
          <div
            style={{ backgroundColor: bgColor }}
            className={cn(
              'relative h-full w-full overflow-hidden rounded-xs transition-shadow',
              selected
                ? 'ring-2 ring-primary shadow-2xl'
                : 'ring-1 ring-white/15 hover:ring-white/35',
              (isDropTarget || dragHover) && 'ring-4 ring-prototype',
            )}
          >
            <WebGLCanvas comp={comp} interactive={false} className="pointer-events-none h-full w-full" />
          </div>
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent className="w-48">
        <ContextMenuItem onSelect={onOpen}>
          <span>Open comp</span>
          <span className="font-mono text-[10px] text-muted-foreground">↵</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={onRename}>Rename</ContextMenuItem>
        <ContextMenuItem onSelect={onDuplicate}>
          <span>Duplicate</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘D</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={onZoomToSelection}>
          <span>Zoom to selection</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧2</span>
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem onSelect={onDelete} className="text-destructive">
          <span>Delete comp</span>
          <span className="font-mono text-[10px]">⌫</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
