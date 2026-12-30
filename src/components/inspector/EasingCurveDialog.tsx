import { useRef, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { PRESET_BEZIERS } from '@/engine/animation/easing';
import type { EasingConfig } from '@/model/project-document';

export interface EasingCurveDialogProps {
  easing: EasingConfig;
  onChange: (next: EasingConfig) => void;
}

/**
 * Compact Right-Inspector `"Easing curve"` Popover (`X1`, `Y1`, `X2`, `Y2`, `Cut` in `0.05..1`
 * with red vertical cut line matching live Raylight 1-to-1).
 */
export function EasingCurveDialog({ easing, onChange }: EasingCurveDialogProps) {
  const presetBez = easing.kind === 'preset' ? PRESET_BEZIERS[easing.name] : undefined;
  const bez =
    easing.kind === 'bezier'
      ? { ...easing, cut: easing.cut <= 0 ? 1 : easing.cut }
      : {
          kind: 'bezier' as const,
          x1: presetBez?.[0] ?? 0.33,
          y1: presetBez?.[1] ?? 1,
          x2: presetBez?.[2] ?? 0.68,
          y2: presetBez?.[3] ?? 1,
          cut: 1,
        };

  const svgRef = useRef<SVGSVGElement>(null);
  const dragHandleRef = useRef<'p1' | 'p2' | null>(null);

  const patch = (next: Partial<typeof bez>) => {
    onChange({ ...bez, ...next });
  };

  const updateHandleFromPointer = (e: PointerEvent<SVGSVGElement>) => {
    const handle = dragHandleRef.current;
    const svg = svgRef.current;
    if (!handle || !svg) return;
    const rect = svg.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, ((e.clientX - rect.left) / Math.max(1, rect.width) - 10 / 120) / (100 / 120)));
    const ny = Math.min(2, Math.max(-1, (110 / 120 - (e.clientY - rect.top) / Math.max(1, rect.height)) / (100 / 120)));
    const rx = Math.round(nx * 100) / 100;
    const ry = Math.round(ny * 100) / 100;
    if (handle === 'p1') patch({ x1: rx, y1: ry });
    else patch({ x2: rx, y2: ry });
  };

  const sx = (v: number) => 10 + v * 100;
  const sy = (v: number) => 110 - v * 100;
  const cutX = sx(Math.min(1, Math.max(0.05, bez.cut)));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon-sm" variant="secondary" aria-label="Easing curve" title="Easing curve">
          <Icon name="node-view" size={12} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 space-y-2.5 p-3 text-xs">
        <div className="font-semibold text-foreground">Easing curve</div>

        <svg
          ref={svgRef}
          viewBox="0 0 120 120"
          onPointerMove={updateHandleFromPointer}
          onPointerUp={() => { dragHandleRef.current = null; }}
          onPointerCancel={() => { dragHandleRef.current = null; }}
          className="h-32 w-full rounded-md border border-border bg-background select-none"
        >
          <line x1="10" y1="110" x2="110" y2="10" stroke="currentColor" className="text-border" strokeDasharray="2 2" />
          {bez.cut < 0.99 ? (
            <>
              <rect x={cutX} y="10" width={110 - cutX} height="100" fill="rgba(0,0,0,0.45)" />
              <line x1={cutX} y1="10" x2={cutX} y2="110" stroke="#ef4444" strokeWidth="1.25" />
            </>
          ) : null}
          <line x1={sx(0)} y1={sy(0)} x2={sx(bez.x1)} y2={sy(bez.y1)} stroke="currentColor" className="text-muted-foreground/60" />
          <line x1={sx(1)} y1={sy(1)} x2={sx(bez.x2)} y2={sy(bez.y2)} stroke="currentColor" className="text-muted-foreground/60" />
          <path
            d={`M ${sx(0)} ${sy(0)} C ${sx(bez.x1)} ${sy(bez.y1)}, ${sx(bez.x2)} ${sy(bez.y2)}, ${sx(1)} ${sy(1)}`}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.5"
          />
          <circle
            cx={sx(bez.x1)}
            cy={sy(bez.y1)}
            r="5"
            fill="var(--primary)"
            className="cursor-grab"
            onPointerDown={(e) => {
              e.stopPropagation();
              svgRef.current?.setPointerCapture(e.pointerId);
              dragHandleRef.current = 'p1';
            }}
          />
          <circle
            cx={sx(bez.x2)}
            cy={sy(bez.y2)}
            r="5"
            fill="var(--primary)"
            className="cursor-grab"
            onPointerDown={(e) => {
              e.stopPropagation();
              svgRef.current?.setPointerCapture(e.pointerId);
              dragHandleRef.current = 'p2';
            }}
          />
        </svg>

        <div className="grid grid-cols-2 gap-1.5">
          <NumberField prefix="X1" value={bez.x1} min={0} max={1} step={0.02} onChange={(x1) => patch({ x1 })} />
          <NumberField prefix="Y1" value={bez.y1} min={-1} max={2} step={0.02} onChange={(y1) => patch({ y1 })} />
          <NumberField prefix="X2" value={bez.x2} min={0} max={1} step={0.02} onChange={(x2) => patch({ x2 })} />
          <NumberField prefix="Y2" value={bez.y2} min={-1} max={2} step={0.02} onChange={(y2) => patch({ y2 })} />
        </div>

        <NumberField
          prefix="Cut"
          value={bez.cut}
          min={0.05}
          max={1}
          step={0.05}
          onChange={(cut) => patch({ cut })}
        />
      </PopoverContent>
    </Popover>
  );
}
