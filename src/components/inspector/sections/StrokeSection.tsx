import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import {
  createStrokePaint,
  DEFAULT_STROKE_SIDES,
  ensureLayerStrokes,
  resolveLayerStrokes,
  syncLegacyStroke,
} from '@/engine/paint/paint-model';
import { hasVectorPath } from '@/engine/vector/normalize-vector-geometry';
import { cn } from '@/lib/cn';
import type { LayerNode, StrokeCap, StrokePaint, StrokeSides } from '@/model/project-document';

export interface StrokeSectionProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

const CAP_OPTIONS: Array<{ value: StrokeCap; label: string }> = [
  { value: 'butt', label: 'Butt' },
  { value: 'round', label: 'Round' },
  { value: 'square', label: 'Square' },
];

function parseDashInput(raw: string): number[] {
  return raw
    .split(/[,\s]+/)
    .map((part) => Number.parseFloat(part.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function formatDashArray(dash: readonly number[]): string {
  return dash.length > 0 ? dash.join(', ') : '';
}

function StrokeAdvancedPopover({
  stroke,
  showSides,
  onBeginTx,
  onEndTx,
  onPatch,
}: {
  stroke: StrokePaint;
  showSides: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onPatch: (label: string, updater: (s: StrokePaint) => void) => void;
}) {
  const [dashText, setDashText] = useState(() => formatDashArray(stroke.dash));

  useEffect(() => {
    setDashText(formatDashArray(stroke.dash));
  }, [stroke.dash]);

  const sides: StrokeSides = stroke.sides ?? DEFAULT_STROKE_SIDES;

  const commitDash = () => {
    const parsed = parseDashInput(dashText);
    onPatch('Change stroke dash pattern', (s) => {
      s.dash = parsed;
      if (parsed.length > 0) s.style = 'Dashed';
    });
  };

  return (
    <PopoverContent data-ui="inspector.stroke.advanced-popover" className="w-60 space-y-2.5 p-2.5 text-xs">
      <div className="text-[11px] font-semibold text-foreground">Stroke settings</div>

      <div className="grid grid-cols-2 gap-1.5">
        <div className="space-y-1">
          <div className="text-[10px] text-muted-foreground">Style</div>
          <Select
            ariaLabel="Stroke style"
            value={stroke.style}
            options={['Solid', 'Dashed']}
            onValueChange={(val) =>
              onPatch('Stroke style', (s) => {
                s.style = val as StrokePaint['style'];
                if (s.style === 'Dashed' && s.dash.length === 0) {
                  s.dash = [Math.max(4, Math.round(s.width * 3)), Math.max(4, Math.round(s.width * 2))];
                }
              })
            }
            className="h-6"
          />
        </div>
        <div className="space-y-1">
          <div className="text-[10px] text-muted-foreground">Cap</div>
          <Select
            ariaLabel="Stroke cap"
            value={stroke.cap}
            options={CAP_OPTIONS}
            onValueChange={(val) =>
              onPatch('Stroke cap', (s) => {
                s.cap = val as StrokeCap;
              })
            }
            className="h-6"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <div className="space-y-1">
          <div className="text-[10px] text-muted-foreground">Join</div>
          <Select
            ariaLabel="Stroke join"
            value={stroke.join}
            options={['Round', 'Miter', 'Bevel']}
            onValueChange={(val) =>
              onPatch('Stroke join', (s) => {
                s.join = val as StrokePaint['join'];
              })
            }
            className="h-6"
          />
        </div>
        {stroke.join === 'Miter' ? (
          <div className="space-y-1">
            <div className="text-[10px] text-muted-foreground">Miter limit</div>
            <NumberField
              value={stroke.miterLimit}
              min={1}
              max={20}
              step={0.5}
              ariaLabel="Miter limit"
              onScrubStart={() => onBeginTx('Miter limit')}
              onScrubEnd={onEndTx}
              onChange={(miterLimit) =>
                onPatch('Miter limit', (s) => {
                  s.miterLimit = Math.max(1, miterLimit);
                })
              }
            />
          </div>
        ) : null}
      </div>

      {stroke.style === 'Dashed' ? (
        <div className="space-y-1">
          <div className="text-[10px] text-muted-foreground">Dash array (e.g. 12, 6 or 12, 4, 2, 4)</div>
          <Input
            aria-label="Dash array"
            value={dashText}
            placeholder="12, 6"
            onChange={(e) => setDashText(e.target.value)}
            onBlur={commitDash}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitDash();
            }}
            className="h-6 font-mono text-xs"
          />
        </div>
      ) : null}

      {showSides ? (
        <div className="space-y-1">
          <div className="text-[10px] text-muted-foreground">Border sides</div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                ['top', 'T'],
                ['right', 'R'],
                ['bottom', 'B'],
                ['left', 'L'],
              ] as const
            ).map(([sideKey, label]) => {
              const active = sides[sideKey];
              return (
                <button
                  key={sideKey}
                  type="button"
                  data-ui={`inspector.stroke.side.${sideKey}`}
                  aria-pressed={active}
                  onClick={() =>
                    onPatch(`Toggle ${sideKey} border`, (s) => {
                      const next = { ...(s.sides ?? DEFAULT_STROKE_SIDES) };
                      next[sideKey] = !next[sideKey];
                      s.sides = next;
                    })
                  }
                  className={cn(
                    'h-6 cursor-pointer rounded-sm border text-[11px] font-medium transition-colors',
                    active
                      ? 'border-primary/60 bg-primary/20 text-foreground'
                      : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </PopoverContent>
  );
}

export function StrokeSection({
  layer,
  showKeyframes,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
}: StrokeSectionProps) {
  const strokes = resolveLayerStrokes(layer);
  const showSides = !hasVectorPath(layer) && layer.type !== 'ellipse' && layer.type !== 'polygon';

  const patchStroke = (index: number, label: string, updater: (s: StrokePaint) => void) => {
    onUpdateLayer(label, (l) => {
      const list = ensureLayerStrokes(l);
      const target = list[index];
      if (!target) return;
      updater(target);
      syncLegacyStroke(l);
    });
  };

  return (
    <div data-ui="inspector.stroke" className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Stroke</span>
        <Button
          data-ui="sidebar.stroke.add"
          size="icon-sm"
          variant="ghost"
          aria-label="Add stroke"
          onClick={() =>
            onUpdateLayer('Add stroke', (l) => {
              const list = ensureLayerStrokes(l);
              list.push(
                createStrokePaint({
                  color: list.length === 0 ? l.stroke.color : 'FFFFFF',
                  width: list.length === 0 ? Math.max(1, l.stroke.width) : 2,
                }),
              );
              syncLegacyStroke(l);
            })
          }
          className="size-5"
        >
          <Icon name="plus" size={12} />
        </Button>
      </div>

      {strokes.length > 0 ? (
        <div className="space-y-2">
          {strokes.map((stroke, idx) => (
            <div
              key={stroke.id}
              data-ui={`sidebar.stroke.row.${idx}`}
              className={cn('space-y-1.5', !stroke.enabled && 'opacity-50')}
            >
              <div className="flex items-center gap-1">
                <ColorRow
                  hex={stroke.color}
                  opacity={Math.round(stroke.opacity)}
                  showKeyframe={showKeyframes}
                  onChangeHex={(color) => patchStroke(idx, 'Stroke color', (s) => { s.color = color; })}
                  onChangeOpacity={(opacity) =>
                    patchStroke(idx, 'Stroke opacity', (s) => {
                      s.opacity = opacity;
                    })
                  }
                  className="min-w-0 flex-1"
                />

                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      data-ui="sidebar.stroke.advanced"
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Advanced stroke settings"
                      className="size-6 shrink-0"
                    >
                      <Icon name="sliders" size={12} />
                    </Button>
                  </PopoverTrigger>
                  <StrokeAdvancedPopover
                    stroke={stroke}
                    showSides={showSides}
                    onBeginTx={onBeginTx}
                    onEndTx={onEndTx}
                    onPatch={(label, fn) => patchStroke(idx, label, fn)}
                  />
                </Popover>

                <button
                  type="button"
                  aria-label={stroke.enabled ? 'Hide stroke' : 'Show stroke'}
                  onClick={() => patchStroke(idx, 'Toggle stroke visibility', (s) => { s.enabled = !s.enabled; })}
                  className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted-foreground hover:text-foreground"
                >
                  <Icon name={stroke.enabled ? 'eye' : 'eye-off'} size={11} />
                </button>

                <button
                  type="button"
                  aria-label="Remove stroke"
                  onClick={() =>
                    onUpdateLayer('Remove stroke', (l) => {
                      const list = ensureLayerStrokes(l);
                      list.splice(idx, 1);
                      syncLegacyStroke(l);
                    })
                  }
                  className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted-foreground hover:text-foreground"
                >
                  <Icon name="minus" size={11} />
                </button>
              </div>

              {stroke.enabled ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <Select
                    ariaLabel="Stroke alignment"
                    value={stroke.alignment}
                    options={['Inside', 'Center', 'Outside']}
                    onValueChange={(val) =>
                      patchStroke(idx, 'Stroke alignment', (s) => {
                        s.alignment = val as StrokePaint['alignment'];
                      })
                    }
                    className="h-6"
                  />
                  <NumberField
                    unit="px"
                    value={stroke.width}
                    min={0}
                    max={200}
                    step={0.2}
                    showKeyframe={showKeyframes}
                    onScrubStart={() => onBeginTx('Stroke width')}
                    onScrubEnd={onEndTx}
                    onChange={(width) =>
                      patchStroke(idx, 'Stroke width', (s) => {
                        s.width = width;
                      })
                    }
                  />
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
