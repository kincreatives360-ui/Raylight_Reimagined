import { useState } from 'react';
import { GradientEditorPopover } from '@/components/inspector/sections/GradientEditorPopover';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverTrigger } from '@/components/ui/Popover';
import {
  createGradientFillPaint,
  createSolidFillPaint,
  ensureLayerFills,
  fillPaintToCssPreview,
  resolveLayerFills,
  syncLegacyFill,
} from '@/engine/paint/paint-model';
import { cn } from '@/lib/cn';
import { normalizeHex } from '@/lib/color-utils';
import type { AnimatableProperty, FillPaint, GradientKind, LayerNode } from '@/model/project-document';
import { useEyedropperStore } from '@/stores/eyedropper-store';

export interface FillSectionProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onBeginTx?: (label: string) => void;
  onEndTx?: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
  onAnimateProperty?: (prop: AnimatableProperty) => void;
}

const GRADIENT_LABEL: Record<GradientKind, string> = {
  'linear-gradient': 'Linear',
  'radial-gradient': 'Radial',
  'angular-gradient': 'Angular',
  'diamond-gradient': 'Diamond',
};

function FillRow({
  paint,
  index,
  total,
  onBeginTx,
  onEndTx,
  onReplace,
  onMove,
  onRemove,
}: {
  paint: FillPaint;
  index: number;
  total: number;
  onBeginTx?: (label: string) => void;
  onEndTx?: (commit: boolean) => void;
  onReplace: (label: string, next: FillPaint) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const isSolid = paint.type === 'solid';
  const cleanHex = isSolid ? normalizeHex(paint.color) ?? 'D9D9D9' : '';
  const [editingHex, setEditingHex] = useState(false);
  const [hexDraft, setHexDraft] = useState(cleanHex);

  const commitHex = () => {
    if (isSolid) {
      const norm = normalizeHex(hexDraft);
      if (norm) onReplace('Change fill color', { ...paint, color: norm });
    }
    setEditingHex(false);
  };

  const handleSampleCanvas = () => {
    useEyedropperStore.getState().startSampling((hex) => {
      if (paint.type === 'solid') {
        onReplace('Sample fill color', { ...paint, color: hex });
      } else if (paint.type !== 'image' && paint.stops.length > 0) {
        const nextStops = paint.stops.map((s, idx) => (idx === 0 ? { ...s, color: hex } : s));
        onReplace('Sample gradient start color', { ...paint, stops: nextStops });
      }
    });
  };

  return (
    <div
      data-ui={`sidebar.fill.row.${index}`}
      className={cn(
        'group flex h-6 items-center gap-1 rounded-sm bg-secondary/80 px-1.5 text-xs transition-colors hover:bg-secondary',
        !paint.enabled && 'opacity-50',
      )}
    >
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Edit fill paint"
            className="size-4 shrink-0 cursor-pointer rounded-xs border border-white/15 shadow-xs"
            style={{
              backgroundImage: `${
                paint.type === 'solid'
                  ? `linear-gradient(#${cleanHex}, #${cleanHex})`
                  : fillPaintToCssPreview(paint)
              }, repeating-conic-gradient(#444 0% 25%, #222 0% 50%)`,
              backgroundSize: '100% 100%, 6px 6px',
            }}
          />
        </PopoverTrigger>
        <GradientEditorPopover
          paint={paint}
          onReplacePaint={onReplace}
          onBeginTx={onBeginTx}
          onEndTx={onEndTx}
        />
      </Popover>

      {isSolid ? (
        editingHex ? (
          <input
            aria-label="Fill hex"
            autoFocus
            value={hexDraft}
            onChange={(e) => setHexDraft(e.target.value.toUpperCase())}
            onBlur={commitHex}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitHex();
              if (e.key === 'Escape') setEditingHex(false);
            }}
            className="w-full min-w-0 bg-transparent font-mono text-xs text-foreground outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setHexDraft(cleanHex);
              setEditingHex(true);
            }}
            className="w-full min-w-0 cursor-text truncate text-left font-mono text-xs text-foreground"
          >
            {cleanHex}
          </button>
        )
      ) : (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="w-full min-w-0 cursor-pointer truncate text-left text-[11px] font-medium text-foreground"
            >
              {paint.type === 'image' ? 'Image' : GRADIENT_LABEL[paint.type]}
            </button>
          </PopoverTrigger>
          <GradientEditorPopover
            paint={paint}
            onReplacePaint={onReplace}
            onBeginTx={onBeginTx}
            onEndTx={onEndTx}
          />
        </Popover>
      )}

      <NumberField
        value={Math.round(paint.opacity)}
        onChange={(opacity) => onReplace('Change fill opacity', { ...paint, opacity })}
        onScrubStart={() => onBeginTx?.('Change fill opacity')}
        onScrubEnd={onEndTx}
        min={0}
        max={100}
        unit="%"
        ariaLabel="Fill opacity percent"
        className="w-14 shrink-0 bg-transparent px-1 hover:bg-accent/50"
      />

      <button
        type="button"
        data-ui="sidebar.fill.eyedropper"
        aria-label="Sample color from canvas"
        title="Sample color from canvas"
        onClick={handleSampleCanvas}
        className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground"
      >
        <Icon name="eyedropper" size={11} />
      </button>

      {total > 1 ? (
        <div className="flex items-center opacity-0 transition-opacity group-hover:opacity-100">
          <button
            type="button"
            aria-label="Move fill up"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="flex size-3.5 cursor-pointer items-center justify-center rounded-xs text-muted-foreground hover:text-foreground disabled:opacity-30"
          >
            <span className="text-[9px] leading-none">↑</span>
          </button>
          <button
            type="button"
            aria-label="Move fill down"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="flex size-3.5 cursor-pointer items-center justify-center rounded-xs text-muted-foreground hover:text-foreground disabled:opacity-30"
          >
            <span className="text-[9px] leading-none">↓</span>
          </button>
        </div>
      ) : null}

      <button
        type="button"
        aria-label={paint.enabled ? 'Hide fill' : 'Show fill'}
        onClick={() => onReplace('Toggle fill visibility', { ...paint, enabled: !paint.enabled })}
        className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted-foreground hover:text-foreground"
      >
        <Icon name={paint.enabled ? 'eye' : 'eye-off'} size={11} />
      </button>

      <button
        type="button"
        aria-label="Remove fill"
        onClick={onRemove}
        className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted-foreground hover:text-foreground"
      >
        <Icon name="minus" size={11} />
      </button>
    </div>
  );
}

export function FillSection({
  layer,
  showKeyframes,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
  onAnimateProperty,
}: FillSectionProps) {
  const fills = resolveLayerFills(layer);
  const hasFillAnim = layer.animations.some((a) => a.property === 'appearance');

  const addFill = (paint: FillPaint, label: string) => {
    onUpdateLayer(label, (l) => {
      const list = ensureLayerFills(l);
      list.push(paint);
      syncLegacyFill(l);
    });
  };

  return (
    <div data-ui="inspector.fill" className="space-y-1.5 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Fill</span>
        <div className="flex items-center gap-0.5">
          {showKeyframes ? (
            <button
              type="button"
              data-ui="sidebar.field.key"
              aria-label={hasFillAnim ? 'Show fill in timeline' : 'Animate fill'}
              aria-pressed={hasFillAnim}
              onClick={() => onAnimateProperty?.('appearance')}
              className={cn(
                'flex size-5 cursor-pointer items-center justify-center rounded-xs transition-colors',
                hasFillAnim ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon name="diamond" size={11} />
            </button>
          ) : null}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                data-ui="sidebar.fill.add-gradient"
                size="xs"
                variant="ghost"
                aria-label="Add gradient fill"
                className="h-5 px-1 text-[10px] text-muted-foreground hover:text-foreground"
              >
                Grad
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => addFill(createGradientFillPaint('linear-gradient'), 'Add linear gradient')}>
                Linear gradient
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => addFill(createGradientFillPaint('radial-gradient'), 'Add radial gradient')}>
                Radial gradient
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => addFill(createGradientFillPaint('angular-gradient'), 'Add angular gradient')}>
                Angular gradient
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => addFill(createGradientFillPaint('diamond-gradient'), 'Add diamond gradient')}>
                Diamond gradient
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            data-ui="sidebar.fill.add"
            size="icon-sm"
            variant="ghost"
            aria-label="Add solid fill"
            onClick={() =>
              addFill(
                createSolidFillPaint(fills.length === 0 ? layer.fill.color : 'FFFFFF', 100, true),
                'Add fill',
              )
            }
            className="size-5"
          >
            <Icon name="plus" size={12} />
          </Button>
        </div>
      </div>

      {fills.length > 0 ? (
        <div className="space-y-1">
          {[...fills]
            .map((paint, origIndex) => ({ paint, origIndex }))
            .reverse()
            .map(({ paint, origIndex }) => (
              <FillRow
                key={paint.id}
                paint={paint}
                index={origIndex}
                total={fills.length}
                onBeginTx={onBeginTx}
                onEndTx={onEndTx}
                onReplace={(label, nextPaint) =>
                  onUpdateLayer(label, (l) => {
                    const list = ensureLayerFills(l);
                    if (origIndex >= 0 && origIndex < list.length) {
                      list[origIndex] = nextPaint;
                    }
                    syncLegacyFill(l);
                  })
                }
                onMove={(delta) =>
                  onUpdateLayer('Reorder fill', (l) => {
                    const list = ensureLayerFills(l);
                    const target = origIndex + delta;
                    if (target < 0 || target >= list.length) return;
                    const [moved] = list.splice(origIndex, 1);
                    list.splice(target, 0, moved);
                    syncLegacyFill(l);
                  })
                }
                onRemove={() =>
                  onUpdateLayer('Remove fill', (l) => {
                    const list = ensureLayerFills(l);
                    list.splice(origIndex, 1);
                    syncLegacyFill(l);
                  })
                }
              />
            ))}
        </div>
      ) : null}
    </div>
  );
}
