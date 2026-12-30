import { useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { ScrollArea } from '@/components/ui/ScrollArea';
import {
  GRADIENT_MAP_PRESETS,
  GRADIENT_MAP_PRESET_IDS,
  buildGradientCss,
  getPresetStops,
  parseGradientStops,
  serializeGradientStops,
  type GradientMapPresetId,
  type GradientStop,
} from '@/engine/postfx/gradient-map';
import type { PostEffectNode } from '@/model/project-document';

export interface GradientMapEditorProps {
  effect: PostEffectNode;
  onPatchParams: (patch: Record<string, number | string | boolean>) => void;
}

/**
 * 1-to-1 Raylight Gradient Map Edit Popup matching the reference:
 * - 5 clickable gradient preset swatches (`Sunwash`, `Cyanotype`, `Infrared`, `Ember`, `Moss`)
 * - `Blend` scrub (`100 %`)
 * - Flip gradient button + interactive draggable gradient bar with vertical pill handles
 * - `Stops` header with `+` button + per-stop rows (`pos % | swatch HEX | opacity % | -`)
 * - `Shift` (`0 %`) & `Spread` (`100 %`) scrubs
 */
export function GradientMapEditor({ effect, onPatchParams }: GradientMapEditorProps) {
  const activePreset = String(effect.params.preset ?? 'Sunwash') as GradientMapPresetId;
  const stops = parseGradientStops(effect.params.stopsJson, activePreset);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const barRef = useRef<HTMLDivElement>(null);
  const dragIdxRef = useRef<number | null>(null);

  const commitStops = (nextStops: GradientStop[], presetOverride?: string) => {
    const patch: Record<string, number | string | boolean> = {
      stopsJson: serializeGradientStops(nextStops),
    };
    if (presetOverride) patch.preset = presetOverride;
    onPatchParams(patch);
  };

  const handleSelectPreset = (preset: GradientMapPresetId) => {
    const next = getPresetStops(preset);
    setSelectedIdx(0);
    commitStops(next, preset);
  };

  const handleFlip = () => {
    const flipped = stops
      .map((s) => ({ ...s, position: 100 - s.position }))
      .sort((a, b) => a.position - b.position);
    commitStops(flipped);
  };

  const handleAddStop = () => {
    const sorted = [...stops].sort((a, b) => a.position - b.position);
    const base = sorted[Math.min(selectedIdx, sorted.length - 1)] ?? sorted[0];
    const nextPos = Math.min(100, Math.max(0, base.position < 90 ? base.position + 10 : base.position - 10));
    const next = [...sorted, { position: nextPos, color: base.color, opacity: base.opacity }].sort(
      (a, b) => a.position - b.position,
    );
    const newIndex = next.findIndex((s) => s.position === nextPos && s.color === base.color);
    setSelectedIdx(Math.max(0, newIndex));
    commitStops(next);
  };

  const handleRemoveStop = (idx: number) => {
    if (stops.length <= 2) return;
    const next = stops.filter((_, i) => i !== idx);
    setSelectedIdx(Math.min(selectedIdx, next.length - 1));
    commitStops(next);
  };

  const updateStop = (idx: number, partial: Partial<GradientStop>) => {
    const next = stops.map((s, i) => (i === idx ? { ...s, ...partial } : s));
    commitStops(next);
  };

  const updateDragPosition = (e: PointerEvent<HTMLDivElement>) => {
    const idx = dragIdxRef.current;
    const bar = barRef.current;
    if (idx === null || !bar) return;
    const rect = bar.getBoundingClientRect();
    const pct = Math.min(100, Math.max(0, Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)));
    updateStop(idx, { position: pct });
  };

  return (
    <div className="space-y-2.5 text-xs">
      {/* 5 Visual Gradient Preset Swatches */}
      <div className="grid grid-cols-5 gap-1.5">
        {GRADIENT_MAP_PRESET_IDS.map((id) => {
          const isActive = activePreset === id;
          return (
            <button
              key={id}
              type="button"
              title={id}
              aria-label={id}
              aria-pressed={isActive}
              onClick={() => handleSelectPreset(id)}
              style={{ background: buildGradientCss(GRADIENT_MAP_PRESETS[id]) }}
              className={`h-7 cursor-pointer rounded-md border transition-all ${
                isActive
                  ? 'border-white ring-1 ring-white/80'
                  : 'border-white/15 opacity-85 hover:opacity-100'
              }`}
            />
          );
        })}
      </div>

      {/* Blend */}
      <div className="space-y-1">
        <span className="text-[11px] text-muted-foreground">Blend</span>
        <NumberField
          prefix="Blend"
          unit="%"
          value={Number(effect.params.blend ?? 100)}
          min={0}
          max={100}
          showKeyframe
          onChange={(v) => onPatchParams({ blend: v })}
        />
      </div>

      {/* Flip button + Interactive Draggable Gradient Bar */}
      <div className="space-y-1.5">
        <div className="flex justify-end">
          <Button
            size="icon-sm"
            variant="secondary"
            aria-label="Flip gradient"
            title="Flip gradient"
            onClick={handleFlip}
          >
            <Icon name="orbit" size={12} />
          </Button>
        </div>

        <div
          ref={barRef}
          onPointerMove={updateDragPosition}
          onPointerUp={() => {
            dragIdxRef.current = null;
          }}
          onPointerCancel={() => {
            dragIdxRef.current = null;
          }}
          onClick={(e) => {
            if ((e.target as HTMLElement).dataset.stopHandle) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = Math.min(100, Math.max(0, Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100)));
            const base = stops[Math.min(selectedIdx, stops.length - 1)] ?? stops[0];
            const next = [...stops, { position: pct, color: base.color, opacity: base.opacity }].sort(
              (a, b) => a.position - b.position,
            );
            commitStops(next);
          }}
          style={{ background: buildGradientCss(stops) }}
          className="relative h-7 w-full cursor-crosshair rounded-md border border-white/20 select-none"
        >
          {stops.map((s, idx) => {
            const isSelected = idx === selectedIdx;
            return (
              <div
                key={`handle-${idx}`}
                data-stop-handle="true"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  barRef.current?.setPointerCapture(e.pointerId);
                  setSelectedIdx(idx);
                  dragIdxRef.current = idx;
                }}
                style={{
                  left: `${s.position}%`,
                  backgroundColor: `#${s.color}`,
                }}
                className={`absolute top-1/2 h-5 w-2.5 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full border-2 shadow ${
                  isSelected ? 'z-20 border-white ring-1 ring-primary' : 'z-10 border-white/85'
                }`}
              />
            );
          })}
        </div>
      </div>

      {/* Stops Header + List */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-muted-foreground">Stops</span>
          <Button
            size="icon-sm"
            variant="secondary"
            aria-label="Add stop"
            onClick={handleAddStop}
          >
            <Icon name="plus" size={12} />
          </Button>
        </div>

        <ScrollArea className="max-h-40">
          <div className="space-y-1 pr-1">
            {stops.map((s, idx) => {
              const isSelected = idx === selectedIdx;
              return (
                <div
                  key={`stop-${idx}`}
                  onClick={() => setSelectedIdx(idx)}
                  className={`flex h-7 items-center gap-1.5 rounded-md border px-1.5 text-[11px] transition-colors ${
                    isSelected
                      ? 'border-white/30 bg-secondary'
                      : 'border-transparent bg-secondary/55 hover:bg-secondary/80'
                  }`}
                >
                  <input
                    type="number"
                    aria-label="Stop position percent"
                    min={0}
                    max={100}
                    value={s.position}
                    onChange={(e) =>
                      updateStop(idx, {
                        position: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-8 bg-transparent font-mono text-[10px] text-foreground outline-none tabular-nums"
                  />
                  <span className="text-[10px] text-muted-foreground">%</span>
                  <span className="h-3.5 w-px bg-border" />
                  <label className="relative flex size-4 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xs border border-white/25">
                    <span className="h-full w-full" style={{ backgroundColor: `#${s.color}` }} />
                    <input
                      type="color"
                      aria-label="Edit color"
                      value={`#${s.color}`}
                      onChange={(e) =>
                        updateStop(idx, { color: e.target.value.replace(/^#/, '').toUpperCase() })
                      }
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </label>
                  <input
                    type="text"
                    aria-label="Stop hex"
                    value={s.color}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^0-9a-fA-F]/g, '').toUpperCase().slice(0, 6);
                      if (clean.length === 6) updateStop(idx, { color: clean });
                    }}
                    className="w-12 bg-transparent font-mono text-[10px] uppercase text-foreground outline-none"
                  />
                  <input
                    type="number"
                    aria-label="Opacity percent"
                    min={0}
                    max={100}
                    value={s.opacity}
                    onChange={(e) =>
                      updateStop(idx, {
                        opacity: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="ml-auto w-8 bg-transparent text-right font-mono text-[10px] text-foreground outline-none tabular-nums"
                  />
                  <span className="text-[10px] text-muted-foreground">%</span>
                  <button
                    type="button"
                    aria-label="Remove stop"
                    disabled={stops.length <= 2}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveStop(idx);
                    }}
                    className="ml-0.5 flex size-4 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <Icon name="minus" size={11} />
                  </button>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </div>

      {/* Shift & Spread */}
      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
        <NumberField
          prefix="Shift"
          unit="%"
          value={Number(effect.params.shift ?? 0)}
          min={-100}
          max={100}
          showKeyframe
          onChange={(v) => onPatchParams({ shift: v })}
        />
        <NumberField
          prefix="Spread"
          unit="%"
          value={Number(effect.params.spread ?? 100)}
          min={10}
          max={200}
          showKeyframe
          onChange={(v) => onPatchParams({ spread: v })}
        />
      </div>
    </div>
  );
}
