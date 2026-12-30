import { useRef, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';

export interface ResizeHandleProps {
  orientation: 'vertical' | 'horizontal';
  ariaLabel: string;
  dataUi?: string;
  onResizeDelta: (deltaPx: number) => void;
  onDoubleClick?: () => void;
  className?: string;
}

export function ResizeHandle({
  orientation,
  ariaLabel,
  dataUi,
  onResizeDelta,
  onDoubleClick,
  className,
}: ResizeHandleProps) {
  const lastPosRef = useRef<number | null>(null);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPosRef.current = orientation === 'vertical' ? e.clientX : e.clientY;
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (lastPosRef.current === null) return;
    const current = orientation === 'vertical' ? e.clientX : e.clientY;
    const delta = current - lastPosRef.current;
    if (delta !== 0) {
      lastPosRef.current = current;
      onResizeDelta(delta);
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    lastPosRef.current = null;
  };

  return (
    <div
      role="separator"
      aria-orientation={orientation}
      aria-label={ariaLabel}
      data-ui={dataUi}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onDoubleClick={onDoubleClick}
      className={cn(
        'group z-20 shrink-0 select-none transition-colors',
        orientation === 'vertical'
          ? 'w-1.5 cursor-col-resize hover:bg-primary/40 active:bg-primary/60'
          : 'h-2 cursor-row-resize hover:bg-primary/40 active:bg-primary/60',
        className,
      )}
    />
  );
}
