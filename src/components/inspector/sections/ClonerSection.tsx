import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { listGuideLayers } from '@/engine/animation/follow-path';
import { createClonerEffector, createDefaultClonerConfig } from '@/model/factories';
import type {
  ClonerArrangeType,
  ClonerEffector,
  ClonerEffectorType,
  ClonerFacing,
  ClonerFalloff,
  ClonerOrder,
  ClonerPick,
  LayerNode,
} from '@/model/project-document';

export interface ClonerSectionProps {
  layer: LayerNode;
  shotLayers: LayerNode[];
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

const ARRANGE_TYPES: ClonerArrangeType[] = ['Columns', 'Grid', 'Circle', 'Sphere', 'Path'];
const PICK_MODES: ClonerPick[] = ['Sequential', 'Random'];
const FACING_MODES: ClonerFacing[] = ['Upright', 'Point out', 'Along path', 'Face camera'];
const ORDER_MODES: ClonerOrder[] = ['Layer order', 'Reverse order', 'Random'];
const FALLOFF_MODES: ClonerFalloff[] = [
  'All equally',
  'In order',
  'Reverse order',
  'From edges',
  'Top to bottom',
];
const EFFECTOR_TYPES: ClonerEffectorType[] = ['Scatter', 'Depth', 'Scale', 'Sweep in'];

export function ClonerSection({
  layer,
  shotLayers,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
}: ClonerSectionProps) {
  const cfg = layer.cloner ?? createDefaultClonerConfig();
  const a = cfg.arrange;
  const guides = listGuideLayers(shotLayers, layer.id);

  const updateCloner = (label: string, fn: (cloner: NonNullable<LayerNode['cloner']>) => void) => {
    onUpdateLayer(label, (l) => {
      if (!l.cloner) l.cloner = createDefaultClonerConfig();
      fn(l.cloner);
    });
  };

  const updateEffector = (
    effId: string,
    label: string,
    fn: (eff: ClonerEffector) => void,
  ) => {
    updateCloner(label, (c) => {
      const target = c.effectors.find((e) => e.id === effId);
      if (target) fn(target);
    });
  };

  return (
    <div className="space-y-3 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Cloner</span>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] text-muted-foreground">Members follow anim</span>
          <Switch
            checked={cfg.membersFollowAnimation}
            onCheckedChange={(checked) =>
              updateCloner('Toggle members follow animation', (c) => {
                c.membersFollowAnimation = checked;
              })
            }
          />
        </div>
      </div>

      {/* Arrange */}
      <div className="space-y-2 rounded-md border border-border/70 bg-muted/20 p-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Arrange
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <Select
            value={a.type}
            onValueChange={(val) =>
              updateCloner('Change cloner arrange type', (c) => {
                c.arrange.type = val as ClonerArrangeType;
              })
            }
            options={ARRANGE_TYPES.map((t) => ({ value: t, label: t }))}
          />
          <Select
            value={cfg.pick}
            onValueChange={(val) =>
              updateCloner('Change cloner pick mode', (c) => {
                c.pick = val as ClonerPick;
              })
            }
            options={PICK_MODES.map((p) => ({ value: p, label: `Pick: ${p}` }))}
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <NumberField
            prefix="Count"
            value={a.count}
            min={1}
            max={200}
            step={1}
            onScrubStart={() => onBeginTx('Change cloner count')}
            onScrubEnd={onEndTx}
            onChange={(val) =>
              updateCloner('Change cloner count', (c) => {
                c.arrange.count = Math.max(1, Math.min(200, Math.round(val)));
              })
            }
          />
          {(a.type === 'Columns' || a.type === 'Grid') && (
            <NumberField
              prefix="#"
              value={a.columns}
              min={1}
              max={32}
              step={1}
              onScrubStart={() => onBeginTx('Change cloner columns')}
              onScrubEnd={onEndTx}
              onChange={(val) =>
                updateCloner('Change cloner columns', (c) => {
                  c.arrange.columns = Math.max(1, Math.min(32, Math.round(val)));
                })
              }
            />
          )}
          {(a.type === 'Circle' || a.type === 'Sphere') && (
            <NumberField
              prefix="R"
              unit="px"
              value={a.radius}
              min={0}
              max={2000}
              step={1}
              onScrubStart={() => onBeginTx('Change cloner radius')}
              onScrubEnd={onEndTx}
              onChange={(val) =>
                updateCloner('Change cloner radius', (c) => {
                  c.arrange.radius = Math.max(0, val);
                })
              }
            />
          )}
          {a.type === 'Path' && (
            <Select
              value={a.pathLayerId ?? ''}
              onValueChange={(val) =>
                updateCloner('Change cloner path guide', (c) => {
                  c.arrange.pathLayerId = val || null;
                })
              }
              options={[
                { value: '', label: guides.length ? 'Select guide…' : 'No guides' },
                ...guides.map((g) => ({ value: g.id, label: g.name })),
              ]}
            />
          )}
        </div>

        {(a.type === 'Columns' || a.type === 'Grid') && (
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField
              prefix="Gap X"
              value={a.spacingX}
              min={-1000}
              max={2000}
              step={1}
              onScrubStart={() => onBeginTx('Change cloner spacing X')}
              onScrubEnd={onEndTx}
              onChange={(val) =>
                updateCloner('Change cloner spacing X', (c) => {
                  c.arrange.spacingX = val;
                })
              }
            />
            <NumberField
              prefix="Gap Y"
              value={a.spacingY}
              min={-1000}
              max={2000}
              step={1}
              onScrubStart={() => onBeginTx('Change cloner spacing Y')}
              onScrubEnd={onEndTx}
              onChange={(val) =>
                updateCloner('Change cloner spacing Y', (c) => {
                  c.arrange.spacingY = val;
                })
              }
            />
          </div>
        )}

        {a.type === 'Circle' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="Ring"
                value={a.perRing}
                min={1}
                max={100}
                step={1}
                onScrubStart={() => onBeginTx('Change cloner per ring')}
                onScrubEnd={onEndTx}
                onChange={(val) =>
                  updateCloner('Change cloner per ring', (c) => {
                    c.arrange.perRing = Math.max(1, Math.round(val));
                  })
                }
              />
              <NumberField
                prefix="Gap"
                value={a.gap}
                min={0}
                max={1000}
                step={1}
                onScrubStart={() => onBeginTx('Change cloner ring gap')}
                onScrubEnd={onEndTx}
                onChange={(val) =>
                  updateCloner('Change cloner ring gap', (c) => {
                    c.arrange.gap = val;
                  })
                }
              />
            </div>
            <div className="grid grid-cols-3 gap-1">
              <NumberField
                prefix="Arc"
                unit="°"
                value={a.arc}
                min={1}
                max={360}
                step={1}
                onScrubStart={() => onBeginTx('Change cloner arc')}
                onScrubEnd={onEndTx}
                onChange={(val) =>
                  updateCloner('Change cloner arc', (c) => {
                    c.arrange.arc = val;
                  })
                }
              />
              <NumberField
                prefix="Start"
                unit="°"
                value={a.start}
                min={-360}
                max={360}
                step={1}
                onScrubStart={() => onBeginTx('Change cloner start')}
                onScrubEnd={onEndTx}
                onChange={(val) =>
                  updateCloner('Change cloner start', (c) => {
                    c.arrange.start = val;
                  })
                }
              />
              <NumberField
                prefix="Twist"
                unit="°"
                value={a.twist}
                min={-360}
                max={360}
                step={1}
                onScrubStart={() => onBeginTx('Change cloner twist')}
                onScrubEnd={onEndTx}
                onChange={(val) =>
                  updateCloner('Change cloner twist', (c) => {
                    c.arrange.twist = val;
                  })
                }
              />
            </div>
          </>
        )}

        {a.type === 'Sphere' && (
          <NumberField
            prefix="Front #"
            value={a.frontCount}
            min={1}
            max={50}
            step={1}
            onScrubStart={() => onBeginTx('Change cloner front count')}
            onScrubEnd={onEndTx}
            onChange={(val) =>
              updateCloner('Change cloner front count', (c) => {
                c.arrange.frontCount = Math.max(1, Math.round(val));
              })
            }
          />
        )}

        {a.type === 'Path' && (
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField
              prefix="Spread"
              unit="%"
              value={a.spread}
              min={0}
              max={100}
              step={1}
              onScrubStart={() => onBeginTx('Change cloner spread')}
              onScrubEnd={onEndTx}
              onChange={(val) =>
                updateCloner('Change cloner spread', (c) => {
                  c.arrange.spread = val;
                })
              }
            />
            <NumberField
              prefix="Slide"
              unit="%"
              value={a.slide}
              min={-200}
              max={200}
              step={1}
              onScrubStart={() => onBeginTx('Change cloner slide')}
              onScrubEnd={onEndTx}
              onChange={(val) =>
                updateCloner('Change cloner slide', (c) => {
                  c.arrange.slide = val;
                })
              }
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <Select
            value={a.facing}
            onValueChange={(val) =>
              updateCloner('Change cloner facing', (c) => {
                c.arrange.facing = val as ClonerFacing;
              })
            }
            options={FACING_MODES.map((f) => ({ value: f, label: f }))}
          />
          <Select
            value={a.order}
            onValueChange={(val) =>
              updateCloner('Change cloner order', (c) => {
                c.arrange.order = val as ClonerOrder;
              })
            }
            options={ORDER_MODES.map((o) => ({ value: o, label: o }))}
          />
        </div>

        <div className="flex items-center justify-between pt-0.5">
          <span className="text-[10px] text-muted-foreground">Face camera</span>
          <Switch
            checked={a.faceCamera}
            onCheckedChange={(checked) =>
              updateCloner('Toggle cloner face camera', (c) => {
                c.arrange.faceCamera = checked;
              })
            }
          />
        </div>
      </div>

      {/* Effectors */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Effectors</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="xs" variant="ghost" className="h-5 px-1.5 text-[10px]">
                <Icon name="plus" size={10} />
                Add effector
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {EFFECTOR_TYPES.map((t) => (
                <DropdownMenuItem
                  key={t}
                  onSelect={() =>
                    updateCloner(`Add ${t} effector`, (c) => {
                      c.effectors.push(createClonerEffector(t));
                    })
                  }
                >
                  {t}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {cfg.effectors.length === 0 ? (
          <div className="rounded border border-dashed border-border/70 px-2 py-1.5 text-[10px] text-muted-foreground">
            No effectors applied
          </div>
        ) : (
          <div className="space-y-1.5">
            {cfg.effectors.map((eff) => (
              <div
                key={eff.id}
                className="space-y-1.5 rounded-md border border-border/70 bg-muted/20 p-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-medium text-foreground">{eff.type}</span>
                  <div className="flex items-center gap-1">
                    <Button
                      size="xs"
                      variant="ghost"
                      className="h-5 w-5 p-0"
                      onClick={() =>
                        updateEffector(eff.id, 'Toggle effector', (e) => {
                          e.enabled = !e.enabled;
                        })
                      }
                    >
                      <Icon name={eff.enabled ? 'eye' : 'eye-off'} size={11} />
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      className="h-5 w-5 p-0 text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        updateCloner('Remove effector', (c) => {
                          c.effectors = c.effectors.filter((x) => x.id !== eff.id);
                        })
                      }
                    >
                      <span className="text-xs leading-none">×</span>
                    </Button>
                  </div>
                </div>

                <Select
                  value={eff.falloff}
                  onValueChange={(val) =>
                    updateEffector(eff.id, 'Change effector falloff', (e) => {
                      e.falloff = val as ClonerFalloff;
                    })
                  }
                  options={FALLOFF_MODES.map((f) => ({ value: f, label: `Falloff: ${f}` }))}
                />

                {eff.type === 'Scatter' && (
                  <div className="grid grid-cols-3 gap-1">
                    <NumberField
                      prefix="XY"
                      value={eff.scatter ?? 120}
                      min={0}
                      max={2000}
                      step={1}
                      onScrubStart={() => onBeginTx('Edit scatter')}
                      onScrubEnd={onEndTx}
                      onChange={(v) => updateEffector(eff.id, 'Edit scatter', (e) => { e.scatter = v; })}
                    />
                    <NumberField
                      prefix="Z"
                      value={eff.z ?? 80}
                      min={0}
                      max={2000}
                      step={1}
                      onScrubStart={() => onBeginTx('Edit scatter Z')}
                      onScrubEnd={onEndTx}
                      onChange={(v) => updateEffector(eff.id, 'Edit scatter Z', (e) => { e.z = v; })}
                    />
                    <NumberField
                      prefix="Rot"
                      unit="°"
                      value={eff.rotation ?? 15}
                      min={0}
                      max={360}
                      step={1}
                      onScrubStart={() => onBeginTx('Edit scatter rot')}
                      onScrubEnd={onEndTx}
                      onChange={(v) => updateEffector(eff.id, 'Edit scatter rot', (e) => { e.rotation = v; })}
                    />
                  </div>
                )}

                {eff.type === 'Depth' && (
                  <NumberField
                    prefix="Z"
                    unit="px"
                    value={eff.z ?? 240}
                    min={-2000}
                    max={2000}
                    step={1}
                    onScrubStart={() => onBeginTx('Edit depth effector')}
                    onScrubEnd={onEndTx}
                    onChange={(v) => updateEffector(eff.id, 'Edit depth effector', (e) => { e.z = v; })}
                  />
                )}

                {eff.type === 'Scale' && (
                  <NumberField
                    prefix="Size"
                    unit="%"
                    value={eff.size ?? 15}
                    min={0}
                    max={500}
                    step={1}
                    onScrubStart={() => onBeginTx('Edit scale effector')}
                    onScrubEnd={onEndTx}
                    onChange={(v) => updateEffector(eff.id, 'Edit scale effector', (e) => { e.size = v; })}
                  />
                )}

                {eff.type === 'Sweep in' && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField
                      prefix="Angle"
                      unit="°"
                      value={eff.angle ?? 0}
                      min={-360}
                      max={360}
                      step={1}
                      onScrubStart={() => onBeginTx('Edit sweep angle')}
                      onScrubEnd={onEndTx}
                      onChange={(v) => updateEffector(eff.id, 'Edit sweep angle', (e) => { e.angle = v; })}
                    />
                    <NumberField
                      prefix="Edge"
                      unit="%"
                      value={eff.edge ?? 60}
                      min={0}
                      max={100}
                      step={1}
                      onScrubStart={() => onBeginTx('Edit sweep edge')}
                      onScrubEnd={onEndTx}
                      onChange={(v) => updateEffector(eff.id, 'Edit sweep edge', (e) => { e.edge = v; })}
                    />
                    <NumberField
                      prefix="Size"
                      unit="%"
                      value={eff.size ?? 0}
                      min={0}
                      max={300}
                      step={1}
                      onScrubStart={() => onBeginTx('Edit sweep size')}
                      onScrubEnd={onEndTx}
                      onChange={(v) => updateEffector(eff.id, 'Edit sweep size', (e) => { e.size = v; })}
                    />
                    <NumberField
                      prefix="Op"
                      unit="%"
                      value={eff.opacity ?? 0}
                      min={0}
                      max={100}
                      step={1}
                      onScrubStart={() => onBeginTx('Edit sweep opacity')}
                      onScrubEnd={onEndTx}
                      onChange={(v) => updateEffector(eff.id, 'Edit sweep opacity', (e) => { e.opacity = v; })}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
