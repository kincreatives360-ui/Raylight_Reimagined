import { useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { HsvColorPickerBody } from '@/components/ui/ColorPickerPopover';
import { ColorRow } from '@/components/ui/ColorRow';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { PopoverContent } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { evaluateStopsAt } from '@/engine/paint/paint-fill';
import {
  createDefaultGradientStops,
  DEFAULT_GRADIENT_TRANSFORM,
  sortAndClampStops,
} from '@/engine/paint/paint-model';
import { hexToRgb, normalizeHex, rgbToHex } from '@/lib/color-utils';
import { createId } from '@/model/factories';
import type { BlendMode, FillPaint, GradientKind, GradientStop } from '@/model/project-document';

export interface GradientEditorPopoverProps {
  paint: FillPaint;
  onReplacePaint: (label: string, nextPaint: FillPaint) => void;
  onBeginTx?: (label: string) => void;
  onEndTx?: (commit: boolean) => void;
}

const PAINT_KIND_OPTIONS: Array<{ value: 'solid' | GradientKind; label: string }> = [
  { value: 'solid', label: 'Solid' },
  { value: 'linear-gradient', label: 'Linear' },
  { value: 'radial-gradient', label: 'Radial' },
  { value: 'angular-gradient', label: 'Angular' },
  { value: 'diamond-gradient', label: 'Diamond' },
];

const BLEND_MODE_OPTIONS: BlendMode[] = [
  'Normal',
  'Darken',
  'Multiply',
  'Lighten',
  'Screen',
  'Add',
  'Difference',
];

function isGradientPaint(paint: FillPaint): paint is Extract<FillPaint, { type: GradientKind }> {
  return (
    paint.type === 'linear-gradient' ||
    paint.type === 'radial-gradient' ||
    paint.type === 'angular-gradient' ||
    paint.type === 'diamond-gradient'
  );
}

function buildLinearStopBarCss(stops: readonly GradientStop[]): string {
  const sorted = sortAndClampStops(stops);
  const parts = sorted.map((s) => {
    const rgb = hexToRgb(s.color);
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Math.round(s.opacity) / 100}) ${Math.round(s.position * 1000) / 10}%`;
  });
  return `linear-gradient(90deg, ${parts.join(', ')})`;
}

export function GradientEditorPopover({
  paint,
  onReplacePaint,
  onBeginTx,
  onEndTx,
}: GradientEditorPopoverProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const draggingStopIdRef = useRef<string | null>(null);

  const solidHex = paint.type === 'solid' ? normalizeHex(paint.color) ?? 'D9D9D9' : '3B82F6';
  const [selectedStopId, setSelectedStopId] = useState<string | null>(
    isGradientPaint(paint) ? (paint.stops[0]?.id ?? null) : null,
  );

  const sortedStops = isGradientPaint(paint) ? sortAndClampStops(paint.stops) : [];
  const activeStop =
    sortedStops.find((s) => s.id === selectedStopId) ?? sortedStops[0] ?? null;

  const handleKindChange = (nextKind: string) => {
    if (nextKind === paint.type) return;
    if (nextKind === 'solid') {
      const baseColor = isGradientPaint(paint) ? (sortedStops[0]?.color ?? 'D9D9D9') : solidHex;
      onReplacePaint('Switch fill to Solid', {
        id: paint.id,
        type: 'solid',
        enabled: paint.enabled,
        color: baseColor,
        opacity: paint.opacity,
        blendMode: paint.blendMode,
      });
      return;
    }
    const kind = nextKind as GradientKind;
    const stops = isGradientPaint(paint)
      ? paint.stops.map((s) => ({ ...s }))
      : createDefaultGradientStops(solidHex, '1E1E24');
    const transform = isGradientPaint(paint)
      ? { ...paint.transform }
      : { ...DEFAULT_GRADIENT_TRANSFORM };
    setSelectedStopId(stops[0]?.id ?? null);
    onReplacePaint(`Switch fill to ${kind}`, {
      id: paint.id,
      type: kind,
      enabled: paint.enabled,
      opacity: paint.opacity,
      blendMode: paint.blendMode,
      stops,
      transform,
    });
  };

  const handleBlendModeChange = (val: string) => {
    onReplacePaint('Change fill blend mode', {
      ...paint,
      blendMode: val as BlendMode,
    });
  };

  const updateGradientStops = (label: string, nextStops: GradientStop[]) => {
    if (!isGradientPaint(paint)) return;
    onReplacePaint(label, {
      ...paint,
      stops: sortAndClampStops(nextStops),
    });
  };

  const handleBarClick = (e: PointerEvent<HTMLDivElement>) => {
    if (!isGradientPaint(paint)) return;
    if ((e.target as HTMLElement).dataset.stopHandle === 'true') return;
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pos = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const [r, g, b, a] = evaluateStopsAt(paint.stops, pos);
    const sampledHex = rgbToHex({
      r: Math.round(r * 255),
      g: Math.round(g * 255),
      b: Math.round(b * 255),
    });
    const newStop: GradientStop = {
      id: createId('gst'),
      position: Math.round(pos * 1000) / 1000,
      color: sampledHex,
      opacity: Math.round(a * 100),
    };
    setSelectedStopId(newStop.id);
    updateGradientStops('Add gradient stop', [...paint.stops, newStop]);
  };

  const handleStopPointerDown = (e: PointerEvent<HTMLButtonElement>, stopId: string) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedStopId(stopId);
    draggingStopIdRef.current = stopId;
    onBeginTx?.('Move gradient stop');
  };

  const handleStopPointerMove = (e: PointerEvent<HTMLButtonElement>, stopId: string) => {
    if (draggingStopIdRef.current !== stopId || !isGradientPaint(paint)) return;
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pos = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const rounded = Math.round(pos * 1000) / 1000;
    const nextStops = paint.stops.map((s) => (s.id === stopId ? { ...s, position: rounded } : s));
    onReplacePaint('Move gradient stop', { ...paint, stops: sortAndClampStops(nextStops) });
  };

  const handleStopPointerEnd = (commit: boolean) => {
    if (!draggingStopIdRef.current) return;
    draggingStopIdRef.current = null;
    onEndTx?.(commit);
  };

  const handleReverseStops = () => {
    if (!isGradientPaint(paint)) return;
    const reversed = paint.stops.map((s) => ({
      ...s,
      position: Math.round((1 - s.position) * 1000) / 1000,
    }));
    updateGradientStops('Reverse gradient stops', reversed);
  };

  const handleAddMidStop = () => {
    if (!isGradientPaint(paint)) return;
    const pos = 0.5;
    const [r, g, b, a] = evaluateStopsAt(paint.stops, pos);
    const newStop: GradientStop = {
      id: createId('gst'),
      position: pos,
      color: rgbToHex({ r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) }),
      opacity: Math.round(a * 100),
    };
    setSelectedStopId(newStop.id);
    updateGradientStops('Add gradient stop', [...paint.stops, newStop]);
  };

  const handleDeleteActiveStop = () => {
    if (!isGradientPaint(paint) || !activeStop || paint.stops.length <= 2) return;
    const remaining = paint.stops.filter((s) => s.id !== activeStop.id);
    setSelectedStopId(remaining[0]?.id ?? null);
    updateGradientStops('Delete gradient stop', remaining);
  };

  return (
    <PopoverContent data-ui="inspector.gradient-popover" className="w-68 space-y-2.5 p-2.5 text-xs">
      {/* Paint Type + Blend Mode Header */}
      <div className="grid grid-cols-2 gap-1.5">
        <Select
          ariaLabel="Fill type"
          value={paint.type === 'image' ? 'solid' : paint.type}
          options={PAINT_KIND_OPTIONS}
          onValueChange={handleKindChange}
          className="h-6"
        />
        <Select
          ariaLabel="Fill blend mode"
          value={paint.blendMode}
          options={BLEND_MODE_OPTIONS}
          onValueChange={handleBlendModeChange}
          className="h-6"
        />
      </div>

      {paint.type === 'solid' ? (
        <HsvColorPickerBody
          compact
          hex={solidHex}
          opacity={paint.opacity}
          onBeginTx={onBeginTx}
          onEndTx={onEndTx}
          onChangeHex={(color) => onReplacePaint('Change fill color', { ...paint, color })}
          onChangeOpacity={(opacity) => onReplacePaint('Fill opacity', { ...paint, opacity })}
        />
      ) : isGradientPaint(paint) ? (
        <div className="space-y-2.5">
          {/* Interactive Gradient Ramp Bar */}
          <div className="space-y-1.5">
            <div
              ref={barRef}
              data-ui="inspector.gradient.stop-bar"
              onPointerDown={handleBarClick}
              className="relative h-6 w-full cursor-copy rounded-md border border-border"
              style={{
                backgroundImage: `${buildLinearStopBarCss(sortedStops)}, repeating-conic-gradient(#333 0% 25%, #1c1c20 0% 50%)`,
                backgroundSize: '100% 100%, 8px 8px',
              }}
            >
              {sortedStops.map((stop) => {
                const isSelected = activeStop?.id === stop.id;
                return (
                  <button
                    key={stop.id}
                    type="button"
                    data-stop-handle="true"
                    data-ui={`inspector.gradient.stop.${stop.id}`}
                    aria-label={`Gradient stop at ${Math.round(stop.position * 100)}%`}
                    onPointerDown={(e) => handleStopPointerDown(e, stop.id)}
                    onPointerMove={(e) => handleStopPointerMove(e, stop.id)}
                    onPointerUp={() => handleStopPointerEnd(true)}
                    onPointerCancel={() => handleStopPointerEnd(false)}
                    style={{
                      left: `${stop.position * 100}%`,
                      backgroundColor: `#${stop.color}`,
                    }}
                    className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full border-2 shadow-md transition-transform ${
                      isSelected ? 'z-20 scale-115 border-primary ring-2 ring-primary/40' : 'z-10 border-white'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Stops ({sortedStops.length}) · click bar to add</span>
              <div className="flex items-center gap-0.5">
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label="Reverse gradient stops"
                  onClick={handleReverseStops}
                  className="h-5 px-1.5 text-[10px]"
                >
                  Reverse
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Add gradient stop"
                  onClick={handleAddMidStop}
                  className="size-5"
                >
                  <Icon name="plus" size={11} />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Delete gradient stop"
                  disabled={sortedStops.length <= 2}
                  onClick={handleDeleteActiveStop}
                  className="size-5"
                >
                  <Icon name="minus" size={11} />
                </Button>
              </div>
            </div>
          </div>

          {/* Active Stop Controls */}
          {activeStop ? (
            <div className="space-y-1.5 rounded-md border border-border/70 bg-secondary/30 p-1.5">
              <div className="grid grid-cols-[1fr_72px] items-center gap-1.5">
                <ColorRow
                  hex={activeStop.color}
                  opacity={Math.round(activeStop.opacity)}
                  onChangeHex={(nextHex) =>
                    updateGradientStops(
                      'Change gradient stop color',
                      paint.stops.map((s) => (s.id === activeStop.id ? { ...s, color: nextHex } : s)),
                    )
                  }
                  onChangeOpacity={(nextOpacity) =>
                    updateGradientStops(
                      'Change gradient stop opacity',
                      paint.stops.map((s) => (s.id === activeStop.id ? { ...s, opacity: nextOpacity } : s)),
                    )
                  }
                />
                <NumberField
                  value={Math.round(activeStop.position * 100)}
                  min={0}
                  max={100}
                  unit="%"
                  ariaLabel="Stop position"
                  onScrubStart={() => onBeginTx?.('Stop position')}
                  onScrubEnd={onEndTx}
                  onChange={(pct) =>
                    updateGradientStops(
                      'Move gradient stop',
                      paint.stops.map((s) =>
                        s.id === activeStop.id ? { ...s, position: Math.max(0, Math.min(1, pct / 100)) } : s,
                      ),
                    )
                  }
                />
              </div>
            </div>
          ) : null}

          {/* Gradient Transform */}
          <div className="space-y-1.5 border-t border-border/70 pt-2">
            <div className="text-[10px] font-medium text-muted-foreground">Transform</div>
            <div className="grid grid-cols-3 gap-1">
              <NumberField
                prefix="°"
                value={Math.round(paint.transform.rotation)}
                min={-360}
                max={360}
                step={1}
                ariaLabel="Gradient angle"
                onScrubStart={() => onBeginTx?.('Gradient angle')}
                onScrubEnd={onEndTx}
                onChange={(rotation) =>
                  onReplacePaint('Gradient angle', {
                    ...paint,
                    transform: { ...paint.transform, rotation },
                  })
                }
              />
              <NumberField
                prefix="X"
                unit="%"
                value={Math.round(paint.transform.x * 100)}
                min={-100}
                max={200}
                step={1}
                ariaLabel="Gradient center X"
                onScrubStart={() => onBeginTx?.('Gradient center X')}
                onScrubEnd={onEndTx}
                onChange={(pct) =>
                  onReplacePaint('Gradient center X', {
                    ...paint,
                    transform: { ...paint.transform, x: pct / 100 },
                  })
                }
              />
              <NumberField
                prefix="Y"
                unit="%"
                value={Math.round(paint.transform.y * 100)}
                min={-100}
                max={200}
                step={1}
                ariaLabel="Gradient center Y"
                onScrubStart={() => onBeginTx?.('Gradient center Y')}
                onScrubEnd={onEndTx}
                onChange={(pct) =>
                  onReplacePaint('Gradient center Y', {
                    ...paint,
                    transform: { ...paint.transform, y: pct / 100 },
                  })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-1">
              <NumberField
                prefix="SX"
                value={Math.round(paint.transform.scaleX * 100) / 100}
                min={0.05}
                max={5}
                step={0.05}
                ariaLabel="Gradient scale X"
                onScrubStart={() => onBeginTx?.('Gradient scale X')}
                onScrubEnd={onEndTx}
                onChange={(scaleX) =>
                  onReplacePaint('Gradient scale X', {
                    ...paint,
                    transform: { ...paint.transform, scaleX: Math.max(0.05, scaleX) },
                  })
                }
              />
              <NumberField
                prefix="SY"
                value={Math.round(paint.transform.scaleY * 100) / 100}
                min={0.05}
                max={5}
                step={0.05}
                ariaLabel="Gradient scale Y"
                onScrubStart={() => onBeginTx?.('Gradient scale Y')}
                onScrubEnd={onEndTx}
                onChange={(scaleY) =>
                  onReplacePaint('Gradient scale Y', {
                    ...paint,
                    transform: { ...paint.transform, scaleY: Math.max(0.05, scaleY) },
                  })
                }
              />
            </div>
          </div>
        </div>
      ) : null}
    </PopoverContent>
  );
}
