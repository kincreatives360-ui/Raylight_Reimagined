import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { secondsToBarBeatTick } from '@/engine/audio/DawAudioEngine';
import { WebGLCanvas } from '@/engine/webgl/WebGLCanvas';
import type { CompNode } from '@/model/project-document';
import { useDawStore } from '@/stores/daw-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface FloatingMonitorProps {
  comp: CompNode | null;
}

/**
 * Draggable, resizable, minimizable floating video `Monitor` synced to DAW playback (Stage S12 F-092).
 */
export function FloatingMonitor({ comp }: FloatingMonitorProps) {
  const showMonitor = useDawStore((s) => s.showMonitor);
  const monitorMinimized = useDawStore((s) => s.monitorMinimized);
  const setShowMonitor = useDawStore((s) => s.setShowMonitor);
  const setMonitorMinimized = useDawStore((s) => s.setMonitorMinimized);
  const bpm = useDawStore((s) => s.bpm);
  const clockRef = useRef<HTMLSpanElement>(null);

  const [pos, setPos] = useState({ x: 24, y: 16 });
  const [width, setWidth] = useState(280);
  const dragRef = useRef<{ lastX: number; lastY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startW: number } | null>(null);

  useEffect(() => {
    if (!showMonitor) return;
    const updateClock = (timeSec: number) => {
      if (clockRef.current) clockRef.current.textContent = secondsToBarBeatTick(timeSec, bpm);
    };
    updateClock(usePlaybackStore.getState().currentTime);
    return usePlaybackStore.getState().subscribeTime(updateClock);
  }, [bpm, showMonitor]);

  if (!showMonitor) return null;

  const onHeaderDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { lastX: e.clientX, lastY: e.clientY };
  };

  const onHeaderMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current = { lastX: e.clientX, lastY: e.clientY };
    setPos((p) => ({ x: Math.max(8, p.x - dx), y: Math.max(8, p.y + dy) }));
  };

  const onHeaderUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  return (
    <div
      data-ui="audio.monitor"
      style={{ right: pos.x, top: pos.y, width }}
      className="absolute z-30 overflow-hidden rounded-lg border border-border bg-card shadow-2xl"
    >
      {/* Monitor Header */}
      <div
        onPointerDown={onHeaderDown}
        onPointerMove={onHeaderMove}
        onPointerUp={onHeaderUp}
        onPointerCancel={onHeaderUp}
        className="flex h-7 cursor-grab items-center justify-between border-b border-border bg-sidebar px-2 text-[11px] select-none"
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-foreground">Monitor</span>
          <span ref={clockRef} className="font-mono text-[10px] text-primary">
            {secondsToBarBeatTick(usePlaybackStore.getState().currentTime, bpm)}
          </span>
        </div>
        <div className="flex items-center gap-0.5">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Minimize monitor"
            onClick={(e) => {
              e.stopPropagation();
              setMonitorMinimized(!monitorMinimized);
            }}
            className="size-5"
          >
            <Icon name={monitorMinimized ? 'chevron-down' : 'chevron-right'} size={10} />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Hide monitor"
            onClick={(e) => {
              e.stopPropagation();
              setShowMonitor(false);
            }}
            className="size-5"
          >
            <Icon name="x" size={10} />
          </Button>
        </div>
      </div>

      {/* Live WebGL Video Preview */}
      {!monitorMinimized ? (
        <div className="relative aspect-video w-full bg-black">
          {comp ? (
            <WebGLCanvas comp={comp} className="h-full w-full" />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              No active Comp
            </div>
          )}

          {/* Resize Monitor Handle */}
          <div
            role="separator"
            aria-label="Resize monitor"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              resizeRef.current = { startX: e.clientX, startW: width };
            }}
            onPointerMove={(e) => {
              if (!resizeRef.current) return;
              const dx = resizeRef.current.startX - e.clientX;
              setWidth(Math.max(180, Math.min(520, resizeRef.current.startW + dx)));
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              resizeRef.current = null;
            }}
            onPointerCancel={() => {
              resizeRef.current = null;
            }}
            className="absolute bottom-0 left-0 size-3 cursor-nesw-resize bg-primary/40 hover:bg-primary"
          />
        </div>
      ) : null}
    </div>
  );
}
