import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { NumberField } from '@/components/ui/NumberField';
import type { ColorWheelValue } from '@/stores/video-grade-store';

export interface ColorWheelsControlProps {
  lift: ColorWheelValue;
  gamma: ColorWheelValue;
  gain: ColorWheelValue;
  offset: ColorWheelValue;
  onChange: (which: 'lift' | 'gamma' | 'gain' | 'offset', next: ColorWheelValue) => void;
}

function SingleWheel({
  label,
  value,
  onChange,
}: {
  label: string;
  value: ColorWheelValue;
  onChange: (next: ColorWheelValue) => void;
}) {
  const wheelRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2;
    let dx = (e.clientX - cx) / radius;
    let dy = (e.clientY - cy) / radius;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    onChange({
      ...value,
      x: Math.round(dx * 100) / 100,
      y: Math.round(dy * 100) / 100,
    });
  };

  const stopDragging = (e: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    let { x, y } = value;
    if (e.key === 'ArrowLeft') x -= step;
    else if (e.key === 'ArrowRight') x += step;
    else if (e.key === 'ArrowUp') y -= step;
    else if (e.key === 'ArrowDown') y += step;
    else if (e.key === 'Home') { x = 0; y = 0; }
    else return;
    e.preventDefault();
    const magnitude = Math.hypot(x, y);
    if (magnitude > 1) { x /= magnitude; y /= magnitude; }
    onChange({ ...value, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
  };

  return (
    <div className="flex flex-col items-center gap-1.5">
      <span className="text-[10px] font-medium text-muted-foreground">{label}</span>
      <div
        ref={wheelRef}
        role="application"
        aria-label={`${label} color wheel`}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          updateFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) updateFromPointer(e);
        }}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onKeyDown={onKeyDown}
        onDoubleClick={() => onChange({ x: 0, y: 0, luma: 0 })}
        className="relative size-16 cursor-crosshair rounded-full border border-border shadow-inner"
        style={{
          background:
            'conic-gradient(from 0deg, #ff4d4d, #facc15, #4ade80, #22d3ee, #60a5fa, #e879f9, #ff4d4d)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(24,24,28,0.88) 0%, rgba(24,24,28,0.22) 70%, transparent 100%)',
          }}
        />
        <div
          className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary shadow"
          style={{
            left: `${50 + value.x * 44}%`,
            top: `${50 + value.y * 44}%`,
          }}
        />
      </div>
      <NumberField
        value={value.luma}
        min={-100}
        max={100}
        onChange={(luma) => onChange({ ...value, luma })}
        ariaLabel={`${label} luminance`}
        className="w-16"
      />
    </div>
  );
}

/**
 * Interactive 4-way Shadows / Midtones / Highlights / Offset Color Wheels (Stage S13 F-096).
 */
export function ColorWheelsControl({ lift, gamma, gain, offset, onChange }: ColorWheelsControlProps) {
  return (
    <div data-ui="footage.grade.wheels" className="grid grid-cols-2 gap-2.5 pt-1">
      <SingleWheel label="Shadows" value={lift} onChange={(v) => onChange('lift', v)} />
      <SingleWheel label="Midtones" value={gamma} onChange={(v) => onChange('gamma', v)} />
      <SingleWheel label="Highlights" value={gain} onChange={(v) => onChange('gain', v)} />
      <SingleWheel label="Offset" value={offset} onChange={(v) => onChange('offset', v)} />
    </div>
  );
}
