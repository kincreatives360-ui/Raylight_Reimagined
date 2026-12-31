import type { CanvasCamera } from '@/lib/canvas-camera';

export interface MeasurementGuide {
  id: string;
  orientation: 'horizontal' | 'vertical';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
}

export interface ViewportOverlaysProps {
  camera: CanvasCamera;
  showRulers: boolean;
  showSafeZones: boolean;
  showPixelGrid?: boolean;
  showLayoutGuides?: boolean;
  layoutGridSize?: number;
  isVertical9x16?: boolean;
  zoomPercent?: number;
  guides?: MeasurementGuide[];
}

export function ViewportOverlays({
  camera,
  showRulers,
  showSafeZones,
  showPixelGrid = false,
  showLayoutGuides = false,
  layoutGridSize = 10,
  isVertical9x16 = false,
  guides = [],
}: ViewportOverlaysProps) {
  const stepWorld = camera.zoom < 0.25 ? 500 : camera.zoom < 0.75 ? 200 : camera.zoom < 2 ? 100 : 50;
  const ticks = Array.from({ length: 16 }, (_, i) => i * stepWorld);
  const gridPx = Math.max(4, Math.min(200, layoutGridSize));

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {/* Subtle Pixel Grid Overlay (Shift+') */}
      {showPixelGrid ? (
        <div
          data-ui="canvas.pixel-grid"
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.18) 1px, transparent 1px)',
            backgroundSize: `${gridPx}px ${gridPx}px`,
          }}
        />
      ) : null}

      {/* Layout Guides Overlay (Shift+G) */}
      {showLayoutGuides ? (
        <div
          data-ui="canvas.layout-guides"
          className="absolute inset-y-0 left-1/2 grid w-[86%] max-w-[780px] -translate-x-1/2 grid-cols-12 gap-2 px-4"
        >
          {Array.from({ length: 12 }, (_, idx) => (
            <div
              key={idx}
              className="h-full border-x border-primary/25 bg-primary/5"
            />
          ))}
        </div>
      ) : null}

      {/* Top & Left Pixel Rulers */}
      {showRulers ? (
        <>
          <div
            data-ui="canvas.ruler.top"
            className="absolute left-5 right-0 top-0 h-5 border-b border-border bg-sidebar/90 font-mono text-[9px] text-muted-foreground"
          >
            {ticks.map((worldX) => {
              const sx = worldX * camera.zoom + camera.pan.x;
              return (
                <div
                  key={`tx-${worldX}`}
                  style={{ left: sx }}
                  className="absolute top-0 flex h-full flex-col justify-end border-l border-border/70 pl-1"
                >
                  {worldX}
                </div>
              );
            })}
          </div>
          <div
            data-ui="canvas.ruler.left"
            className="absolute bottom-0 left-0 top-5 w-5 border-r border-border bg-sidebar/90 font-mono text-[9px] text-muted-foreground"
          >
            {ticks.map((worldY) => {
              const sy = worldY * camera.zoom + camera.pan.y;
              return (
                <div
                  key={`ty-${worldY}`}
                  style={{ top: sy }}
                  className="absolute left-0 w-full border-t border-border/70 pt-0.5 text-center"
                >
                  {worldY}
                </div>
              );
            })}
          </div>
          <div className="absolute left-0 top-0 size-5 border-b border-r border-border bg-sidebar" />
        </>
      ) : null}

      {/* 9:16 Social Safe Zones */}
      {showSafeZones && isVertical9x16 ? (
        <div data-ui="canvas.safe-zones" className="absolute inset-0 flex items-center justify-center">
          <div
            className="relative aspect-[9/16] h-4/5 border border-dashed"
            style={{ borderColor: 'var(--safe-zone-ui)' }}
          >
            <div
              className="absolute inset-x-0 top-0 h-[12%]"
              style={{ backgroundColor: 'var(--safe-zone-scrim)' }}
            />
            <div
              className="absolute inset-x-0 bottom-0 h-[20%]"
              style={{ backgroundColor: 'var(--safe-zone-scrim)' }}
            />
            <div
              className="absolute bottom-[20%] right-0 top-[45%] w-[16%]"
              style={{ backgroundColor: 'var(--safe-zone-scrim)' }}
            />
          </div>
        </div>
      ) : null}

      {/* Smart Alignment & Distance Measurement Guides (--measure) */}
      {guides.map((g) => (
        <div
          key={g.id}
          style={{
            left: Math.min(g.x1, g.x2),
            top: Math.min(g.y1, g.y2),
            width: g.orientation === 'horizontal' ? Math.abs(g.x2 - g.x1) : 1,
            height: g.orientation === 'vertical' ? Math.abs(g.y2 - g.y1) : 1,
            backgroundColor: 'var(--measure)',
          }}
          className="absolute"
        >
          <span
            style={{
              backgroundColor: 'var(--measure)',
              color: 'var(--measure-foreground)',
            }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xs px-1 font-mono text-[9px] font-semibold"
          >
            {g.label}
          </span>
        </div>
      ))}
    </div>
  );
}
