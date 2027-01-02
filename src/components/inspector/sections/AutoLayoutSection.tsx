import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import { cn } from '@/lib/cn';
import { createDefaultAutoLayoutConfig } from '@/model/factories';
import type {
  AutoLayoutAlign,
  AutoLayoutConfig,
  AutoLayoutDirection,
  AutoLayoutDistribution,
  LayerNode,
} from '@/model/project-document';

export interface AutoLayoutSectionProps {
  layer: LayerNode;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

const ALIGN_AXES: readonly AutoLayoutAlign[] = ['start', 'center', 'end'];

export function AutoLayoutSection({
  layer,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
}: AutoLayoutSectionProps) {
  const cfg = layer.autoLayout ?? createDefaultAutoLayoutConfig(false);
  const enabled = Boolean(cfg.enabled);
  const gridCfg = cfg.grid ?? { columns: 2, rows: null, columnGap: cfg.gap, rowGap: cfg.crossGap };

  const updateAutoLayout = (label: string, fn: (al: AutoLayoutConfig, l: LayerNode) => void) => {
    onUpdateLayer(label, (l) => {
      if (!l.autoLayout) l.autoLayout = createDefaultAutoLayoutConfig(true);
      fn(l.autoLayout, l);
    });
  };

  const toggleEnabled = () => {
    onUpdateLayer(enabled ? 'Disable Auto layout' : 'Enable Auto layout', (l) => {
      if (!l.autoLayout) l.autoLayout = createDefaultAutoLayoutConfig(false);
      const next = !l.autoLayout.enabled;
      l.autoLayout.enabled = next;
      if (next) {
        // Mutual exclusivity with Arrange (empirically verified on raylight.app)
        if (l.cloner) l.cloner.enabled = false;
        if (!l.layoutSizing) {
          l.layoutSizing = { widthMode: 'hug', heightMode: 'hug' };
        }
      } else if (l.layoutSizing) {
        if (l.layoutSizing.widthMode === 'hug') l.layoutSizing.widthMode = 'fixed';
        if (l.layoutSizing.heightMode === 'hug') l.layoutSizing.heightMode = 'fixed';
      }
    });
  };

  return (
    <div data-ui="inspector.auto-layout" className="space-y-2.5 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Auto layout</span>
        <Button
          size="icon-sm"
          variant="ghost"
          data-ui="inspector.auto-layout.toggle"
          aria-label={enabled ? 'Disable Auto layout' : 'Enable Auto layout'}
          onClick={toggleEnabled}
        >
          <Icon name={enabled ? 'minus' : 'plus'} size={12} />
        </Button>
      </div>

      {enabled ? (
        <div className="space-y-2.5">
          {/* Direction: Horizontal | Vertical | Wrap | Grid */}
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground">Direction</span>
            <div className="grid grid-cols-4 gap-0.5 rounded-md bg-secondary/70 p-0.5">
              {(
                [
                  { id: 'horizontal', label: 'Horizontal', glyph: '→' },
                  { id: 'vertical', label: 'Vertical', glyph: '↓' },
                  { id: 'wrap', label: 'Wrap', glyph: '↩' },
                  { id: 'grid', label: 'Grid', glyph: '⊞' },
                ] as ReadonlyArray<{ id: AutoLayoutDirection; label: string; glyph: string }>
              ).map((dir) => (
                <Tooltip key={dir.id}>
                  <TooltipTrigger asChild>
                    <Button
                      size="xs"
                      variant={cfg.direction === dir.id ? 'secondary' : 'ghost'}
                      aria-label={dir.label}
                      aria-pressed={cfg.direction === dir.id}
                      onClick={() =>
                        updateAutoLayout(`Auto layout direction ${dir.label}`, (al) => {
                          al.direction = dir.id;
                          if (dir.id === 'grid' && !al.grid) {
                            al.grid = { columns: 2, rows: null, columnGap: al.gap, rowGap: al.crossGap };
                          }
                        })
                      }
                      className={cn(
                        'h-6 px-0 text-xs font-medium',
                        cfg.direction === dir.id
                          ? 'bg-background text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {dir.glyph}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{dir.label}</TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>

          {/* Grid Track Settings (when direction === 'grid') */}
          {cfg.direction === 'grid' ? (
            <div data-ui="inspector.auto-layout.grid" className="space-y-1.5">
              <span className="text-[10px] text-muted-foreground">Grid tracks</span>
              <div className="grid grid-cols-2 gap-1.5">
                <NumberField
                  prefix="Cols"
                  ariaLabel="Grid columns"
                  value={gridCfg.columns}
                  min={1}
                  max={24}
                  step={1}
                  onScrubStart={() => onBeginTx('Grid columns')}
                  onScrubEnd={onEndTx}
                  onChange={(cols) =>
                    updateAutoLayout('Grid columns', (al) => {
                      al.grid = {
                        ...(al.grid ?? { columns: 2, rows: null, columnGap: al.gap, rowGap: al.crossGap }),
                        columns: Math.max(1, Math.min(24, Math.round(cols))),
                      };
                    })
                  }
                />
                <NumberField
                  prefix="Rows"
                  ariaLabel="Grid rows (0 = auto)"
                  value={gridCfg.rows ?? 0}
                  min={0}
                  max={24}
                  step={1}
                  onScrubStart={() => onBeginTx('Grid rows')}
                  onScrubEnd={onEndTx}
                  onChange={(rows) =>
                    updateAutoLayout('Grid rows', (al) => {
                      const clean = Math.round(rows);
                      al.grid = {
                        ...(al.grid ?? { columns: 2, rows: null, columnGap: al.gap, rowGap: al.crossGap }),
                        rows: clean >= 1 ? Math.min(24, clean) : null,
                      };
                    })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <NumberField
                  prefix="↔"
                  ariaLabel="Column gap"
                  value={gridCfg.columnGap}
                  min={0}
                  max={1000}
                  step={1}
                  onScrubStart={() => onBeginTx('Grid column gap')}
                  onScrubEnd={onEndTx}
                  onChange={(columnGap) =>
                    updateAutoLayout('Grid column gap', (al) => {
                      al.grid = {
                        ...(al.grid ?? { columns: 2, rows: null, columnGap: al.gap, rowGap: al.crossGap }),
                        columnGap: Math.max(0, columnGap),
                      };
                    })
                  }
                />
                <NumberField
                  prefix="↕"
                  ariaLabel="Row gap"
                  value={gridCfg.rowGap}
                  min={0}
                  max={1000}
                  step={1}
                  onScrubStart={() => onBeginTx('Grid row gap')}
                  onScrubEnd={onEndTx}
                  onChange={(rowGap) =>
                    updateAutoLayout('Grid row gap', (al) => {
                      al.grid = {
                        ...(al.grid ?? { columns: 2, rows: null, columnGap: al.gap, rowGap: al.crossGap }),
                        rowGap: Math.max(0, rowGap),
                      };
                    })
                  }
                />
              </div>
            </div>
          ) : null}

          {/* Alignment 3x3 matrix + Gap / Distribution */}
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground">Alignment</span>
            <div className="grid grid-cols-[68px_1fr] items-start gap-2">
              <div
                role="group"
                aria-label="Auto layout alignment"
                className="grid grid-cols-3 gap-1 rounded-md border border-border/70 bg-secondary/60 p-1.5"
              >
                {ALIGN_AXES.map((ay) =>
                  ALIGN_AXES.map((ax) => {
                    const active = cfg.alignX === ax && cfg.alignY === ay;
                    return (
                      <button
                        key={`${ax}-${ay}`}
                        type="button"
                        aria-label={`Align ${ax} ${ay}`}
                        aria-pressed={active}
                        onClick={() =>
                          updateAutoLayout(`Align ${ax} ${ay}`, (al) => {
                            al.alignX = ax;
                            al.alignY = ay;
                          })
                        }
                        className="flex size-3.5 cursor-pointer items-center justify-center rounded-xs hover:bg-primary/20"
                      >
                        <span
                          className={cn(
                            'block rounded-full transition-all',
                            active ? 'size-1.5 bg-foreground' : 'size-1 bg-muted-foreground/45',
                          )}
                        />
                      </button>
                    );
                  }),
                )}
              </div>

              {cfg.direction !== 'grid' ? (
                <div className="space-y-1.5">
                  <NumberField
                    prefix={cfg.direction === 'vertical' ? '↕' : '↔'}
                    ariaLabel="Gap"
                    value={cfg.gap}
                    min={0}
                    max={1000}
                    step={1}
                    onScrubStart={() => onBeginTx('Auto layout gap')}
                    onScrubEnd={onEndTx}
                    onChange={(gap) =>
                      updateAutoLayout('Auto layout gap', (al) => {
                        al.gap = Math.max(0, gap);
                      })
                    }
                  />

                  {cfg.direction === 'wrap' ? (
                    <NumberField
                      prefix="↕"
                      ariaLabel="Cross-axis gap"
                      value={cfg.crossGap}
                      min={0}
                      max={1000}
                      step={1}
                      onScrubStart={() => onBeginTx('Auto layout row gap')}
                      onScrubEnd={onEndTx}
                      onChange={(crossGap) =>
                        updateAutoLayout('Auto layout row gap', (al) => {
                          al.crossGap = Math.max(0, crossGap);
                        })
                      }
                    />
                  ) : null}

                  <Select
                    ariaLabel="Auto layout distribution"
                    value={cfg.distribution === 'space-between' ? 'Space between' : 'Packed'}
                    options={['Packed', 'Space between']}
                    onValueChange={(val) =>
                      updateAutoLayout('Auto layout distribution', (al) => {
                        al.distribution = (val === 'Space between' ? 'space-between' : 'packed') as AutoLayoutDistribution;
                      })
                    }
                    className="h-6 w-full text-[11px]"
                  />
                </div>
              ) : (
                <div className="text-[10px] leading-relaxed text-muted-foreground">
                  Cell alignment inside each grid track.
                </div>
              )}
            </div>
          </div>

          {/* Padding: H/V or Individual T/B/L/R */}
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground">Padding</span>
            <div className="flex items-start gap-1.5">
              {cfg.individualPadding ? (
                <div className="grid flex-1 grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="T"
                    value={cfg.paddingTop}
                    min={0}
                    max={1000}
                    onScrubStart={() => onBeginTx('Padding top')}
                    onScrubEnd={onEndTx}
                    onChange={(v) =>
                      updateAutoLayout('Padding top', (al) => {
                        al.paddingTop = Math.max(0, v);
                      })
                    }
                  />
                  <NumberField
                    prefix="B"
                    value={cfg.paddingBottom}
                    min={0}
                    max={1000}
                    onScrubStart={() => onBeginTx('Padding bottom')}
                    onScrubEnd={onEndTx}
                    onChange={(v) =>
                      updateAutoLayout('Padding bottom', (al) => {
                        al.paddingBottom = Math.max(0, v);
                      })
                    }
                  />
                  <NumberField
                    prefix="L"
                    value={cfg.paddingLeft}
                    min={0}
                    max={1000}
                    onScrubStart={() => onBeginTx('Padding left')}
                    onScrubEnd={onEndTx}
                    onChange={(v) =>
                      updateAutoLayout('Padding left', (al) => {
                        al.paddingLeft = Math.max(0, v);
                      })
                    }
                  />
                  <NumberField
                    prefix="R"
                    value={cfg.paddingRight}
                    min={0}
                    max={1000}
                    onScrubStart={() => onBeginTx('Padding right')}
                    onScrubEnd={onEndTx}
                    onChange={(v) =>
                      updateAutoLayout('Padding right', (al) => {
                        al.paddingRight = Math.max(0, v);
                      })
                    }
                  />
                </div>
              ) : (
                <div className="grid flex-1 grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="H"
                    value={cfg.paddingX}
                    min={0}
                    max={1000}
                    onScrubStart={() => onBeginTx('Horizontal padding')}
                    onScrubEnd={onEndTx}
                    onChange={(v) =>
                      updateAutoLayout('Horizontal padding', (al) => {
                        const clamped = Math.max(0, v);
                        al.paddingX = clamped;
                        al.paddingLeft = clamped;
                        al.paddingRight = clamped;
                      })
                    }
                  />
                  <NumberField
                    prefix="V"
                    value={cfg.paddingY}
                    min={0}
                    max={1000}
                    onScrubStart={() => onBeginTx('Vertical padding')}
                    onScrubEnd={onEndTx}
                    onChange={(v) =>
                      updateAutoLayout('Vertical padding', (al) => {
                        const clamped = Math.max(0, v);
                        al.paddingY = clamped;
                        al.paddingTop = clamped;
                        al.paddingBottom = clamped;
                      })
                    }
                  />
                </div>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant={cfg.individualPadding ? 'primary' : 'ghost'}
                    aria-label="Individual padding"
                    aria-pressed={cfg.individualPadding}
                    onClick={() =>
                      updateAutoLayout('Toggle individual padding', (al) => {
                        const next = !al.individualPadding;
                        al.individualPadding = next;
                        if (next) {
                          al.paddingTop = al.paddingY;
                          al.paddingBottom = al.paddingY;
                          al.paddingLeft = al.paddingX;
                          al.paddingRight = al.paddingX;
                        }
                      })
                    }
                    className="h-7 w-7 shrink-0"
                  >
                    <Icon name="scale" size={12} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Individual padding</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
