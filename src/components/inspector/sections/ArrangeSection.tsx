import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { listGuideLayers } from '@/engine/animation/follow-path';
import { cn } from '@/lib/cn';
import { isArrangeActive } from '@/lib/layer-tree-ops';
import { createClonerEffector, createDefaultClonerConfig } from '@/model/factories';
import type {
  AnimatableProperty,
  ClonerArrangeType,
  ClonerEffector,
  ClonerEffectorType,
  ClonerFacing,
  ClonerFalloff,
  ClonerOrder,
  LayerNode,
} from '@/model/project-document';

export interface ArrangeSectionProps {
  layer: LayerNode;
  shotLayers: LayerNode[];
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
  onAnimateProperty?: (prop: AnimatableProperty) => void;
}

const ARRANGE_MODES: ReadonlyArray<{ id: ClonerArrangeType; label: string; glyph: string }> = [
  { id: 'Grid', label: 'Grid', glyph: '⊞' },
  { id: 'Circle', label: 'Circle', glyph: '◎' },
  { id: 'Sphere', label: 'Sphere', glyph: '◉' },
  { id: 'Path', label: 'Path', glyph: '∿' },
];

const ORDER_MODES: readonly ClonerOrder[] = ['Layer order', 'Shuffled', 'Reverse order', 'Random'];

const FALLOFF_MODES: readonly ClonerFalloff[] = [
  'All equally',
  'In order',
  'Reverse order',
  'From center',
  'From edges',
  'Left to right',
  'Top to bottom',
  'Random',
];

const STATIC_EFFECTORS: readonly ClonerEffectorType[] = [
  'Twist',
  'Depth',
  'Scale',
  'Fade',
  'Scatter',
];

const MOTION_EFFECTORS: readonly ClonerEffectorType[] = [
  'Wave',
  'Depth wave',
  'Ripple',
  'Wander',
  'Sweep in',
  'Push forward',
  'Follow a layer',
];

const ALL_EFFECTORS: readonly ClonerEffectorType[] = [...STATIC_EFFECTORS, ...MOTION_EFFECTORS];

export function ArrangeSection({
  layer,
  shotLayers,
  showKeyframes,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
  onAnimateProperty,
}: ArrangeSectionProps) {
  const isLegacyCloner = layer.type === 'cloner';
  const enabled = isArrangeActive(layer);
  const cfg = layer.cloner ?? createDefaultClonerConfig(enabled);
  const a = cfg.arrange;
  const normalizedType: ClonerArrangeType = a.type === 'Columns' ? 'Grid' : a.type;
  const guides = listGuideLayers(shotLayers, layer.id);
  const targetCandidates = shotLayers.filter((l) => l.id !== layer.id && l.type !== 'effects' && l.type !== 'audio');
  const hasArrangeAnim = layer.animations.some((an) => an.property === 'arrange');

  const updateCloner = (label: string, fn: (cloner: NonNullable<LayerNode['cloner']>) => void) => {
    onUpdateLayer(label, (l) => {
      if (!l.cloner) l.cloner = createDefaultClonerConfig(true);
      l.cloner.enabled = true;
      fn(l.cloner);
    });
  };

  const toggleArrange = () => {
    if (isLegacyCloner) return;
    onUpdateLayer(enabled ? 'Disable Arrange' : 'Enable Arrange', (l) => {
      if (!l.cloner) {
        l.cloner = createDefaultClonerConfig(true);
      } else {
        l.cloner.enabled = !enabled;
      }
      if (l.cloner.enabled) {
        // Mutual exclusivity with Auto layout (empirically verified on raylight.app)
        if (l.autoLayout) l.autoLayout.enabled = false;
        l.cloner.membersFollowAnimation = l.membersFollowAnimation !== false;
      }
    });
  };

  const updateEffector = (effId: string, label: string, fn: (eff: ClonerEffector) => void) => {
    updateCloner(label, (c) => {
      const target = c.effectors.find((e) => e.id === effId);
      if (target) fn(target);
    });
  };

  const facingOptions: readonly ClonerFacing[] =
    normalizedType === 'Sphere'
      ? ['Face camera', 'Face out', 'Face in']
      : normalizedType === 'Path'
        ? ['Upright', 'Along path', 'Face camera']
        : ['Upright', 'Point out', 'Face camera'];

  return (
    <>
      <div data-ui="inspector.arrange" className="space-y-2.5 border-b border-border pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Arrange</span>
          {!isLegacyCloner ? (
            <Button
              size="icon-sm"
              variant="ghost"
              data-ui="inspector.arrange.toggle"
              aria-label={enabled ? 'Disable Arrange' : 'Enable Arrange'}
              onClick={toggleArrange}
            >
              <Icon name={enabled ? 'minus' : 'plus'} size={12} />
            </Button>
          ) : null}
        </div>

        {enabled ? (
          <div className="space-y-2">
            {/* Count */}
            <div className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Count</span>
              <NumberField
                prefix="×"
                aria-label="Arrange count"
                value={a.count}
                min={1}
                max={200}
                step={1}
                showKeyframe={showKeyframes}
                keyframed={hasArrangeAnim}
                onToggleKeyframe={() => onAnimateProperty?.('arrange')}
                onScrubStart={() => onBeginTx('Change arrange count')}
                onScrubEnd={onEndTx}
                onChange={(val) =>
                  updateCloner('Change arrange count', (c) => {
                    c.arrange.count = Math.max(1, Math.min(200, Math.round(val)));
                  })
                }
              />
            </div>

            {/* Type segmented selector: Grid | Circle | Sphere | Path */}
            <div className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Type</span>
              <div className="grid grid-cols-4 gap-0.5 rounded-md bg-secondary/70 p-0.5">
                {ARRANGE_MODES.map((m) => (
                  <Button
                    key={m.id}
                    size="xs"
                    variant={normalizedType === m.id ? 'secondary' : 'ghost'}
                    aria-label={m.label}
                    aria-pressed={normalizedType === m.id}
                    onClick={() =>
                      updateCloner(`Arrange type ${m.label}`, (c) => {
                        c.arrange.type = m.id;
                      })
                    }
                    className={cn(
                      'h-6 px-1 text-[10px]',
                      normalizedType === m.id
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {m.label}
                  </Button>
                ))}
              </div>
            </div>

            {/* Mode-specific parameters */}
            {normalizedType === 'Grid' ? (
              <>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Columns</span>
                  <NumberField
                    prefix="#"
                    value={a.columns}
                    min={1}
                    max={32}
                    step={1}
                    onScrubStart={() => onBeginTx('Change columns')}
                    onScrubEnd={onEndTx}
                    onChange={(val) =>
                      updateCloner('Change columns', (c) => {
                        c.arrange.columns = Math.max(1, Math.min(32, Math.round(val)));
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Spacing</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField
                      prefix="X"
                      value={a.spacingX}
                      min={-1000}
                      max={2000}
                      onScrubStart={() => onBeginTx('Arrange spacing X')}
                      onScrubEnd={onEndTx}
                      onChange={(val) =>
                        updateCloner('Arrange spacing X', (c) => {
                          c.arrange.spacingX = val;
                        })
                      }
                    />
                    <NumberField
                      prefix="Y"
                      value={a.spacingY}
                      min={-1000}
                      max={2000}
                      onScrubStart={() => onBeginTx('Arrange spacing Y')}
                      onScrubEnd={onEndTx}
                      onChange={(val) =>
                        updateCloner('Arrange spacing Y', (c) => {
                          c.arrange.spacingY = val;
                        })
                      }
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <span className="text-[10px] text-muted-foreground">Face camera</span>
                  <Switch
                    checked={a.faceCamera}
                    onCheckedChange={(checked) =>
                      updateCloner('Toggle face camera', (c) => {
                        c.arrange.faceCamera = checked;
                      })
                    }
                  />
                </div>
              </>
            ) : null}

            {normalizedType === 'Circle' ? (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="R"
                    value={a.radius}
                    min={0}
                    max={2000}
                    onScrubStart={() => onBeginTx('Circle radius')}
                    onScrubEnd={onEndTx}
                    onChange={(val) =>
                      updateCloner('Circle radius', (c) => {
                        c.arrange.radius = Math.max(0, val);
                      })
                    }
                  />
                  <NumberField
                    prefix="#"
                    value={a.perRing}
                    min={1}
                    max={100}
                    step={1}
                    onScrubStart={() => onBeginTx('Per ring')}
                    onScrubEnd={onEndTx}
                    onChange={(val) =>
                      updateCloner('Per ring', (c) => {
                        c.arrange.perRing = Math.max(1, Math.round(val));
                      })
                    }
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="Arc"
                    unit="°"
                    value={a.arc}
                    min={1}
                    max={360}
                    onScrubStart={() => onBeginTx('Circle arc')}
                    onScrubEnd={onEndTx}
                    onChange={(val) =>
                      updateCloner('Circle arc', (c) => {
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
                    onScrubStart={() => onBeginTx('Circle start')}
                    onScrubEnd={onEndTx}
                    onChange={(val) =>
                      updateCloner('Circle start', (c) => {
                        c.arrange.start = val;
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Facing</span>
                  <Select
                    ariaLabel="Circle facing"
                    value={facingOptions.includes(a.facing) ? a.facing : 'Upright'}
                    options={facingOptions}
                    onValueChange={(val) =>
                      updateCloner('Circle facing', (c) => {
                        c.arrange.facing = val as ClonerFacing;
                        c.arrange.faceCamera = val === 'Face camera';
                      })
                    }
                    className="h-6 w-full text-[11px]"
                  />
                </div>
              </>
            ) : null}

            {normalizedType === 'Sphere' ? (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="R"
                    value={a.radius}
                    min={0}
                    max={2000}
                    onScrubStart={() => onBeginTx('Sphere radius')}
                    onScrubEnd={onEndTx}
                    onChange={(val) =>
                      updateCloner('Sphere radius', (c) => {
                        c.arrange.radius = Math.max(0, val);
                      })
                    }
                  />
                  <NumberField
                    prefix="#"
                    value={a.frontCount}
                    min={1}
                    max={50}
                    step={1}
                    onScrubStart={() => onBeginTx('Sphere front count')}
                    onScrubEnd={onEndTx}
                    onChange={(val) =>
                      updateCloner('Sphere front count', (c) => {
                        c.arrange.frontCount = Math.max(1, Math.round(val));
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Facing</span>
                  <Select
                    ariaLabel="Sphere facing"
                    value={facingOptions.includes(a.facing) ? a.facing : 'Face camera'}
                    options={facingOptions}
                    onValueChange={(val) =>
                      updateCloner('Sphere facing', (c) => {
                        c.arrange.facing = val as ClonerFacing;
                        c.arrange.faceCamera = val === 'Face camera';
                      })
                    }
                    className="h-6 w-full text-[11px]"
                  />
                </div>
              </>
            ) : null}

            {normalizedType === 'Path' ? (
              <>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Path</span>
                  <Select
                    ariaLabel="Arrange path guide"
                    value={a.pathLayerId ?? ''}
                    options={[
                      { value: '', label: guides.length ? 'Select shape…' : 'No shapes' },
                      ...guides.map((g) => ({ value: g.id, label: g.name })),
                    ]}
                    onValueChange={(val) =>
                      updateCloner('Arrange path guide', (c) => {
                        c.arrange.pathLayerId = val || null;
                      })
                    }
                    className="h-6 w-full text-[11px]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="Spread"
                    unit="%"
                    value={a.spread}
                    min={0}
                    max={100}
                    onScrubStart={() => onBeginTx('Path spread')}
                    onScrubEnd={onEndTx}
                    onChange={(val) =>
                      updateCloner('Path spread', (c) => {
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
                    onScrubStart={() => onBeginTx('Path slide')}
                    onScrubEnd={onEndTx}
                    onChange={(val) =>
                      updateCloner('Path slide', (c) => {
                        c.arrange.slide = val;
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Facing</span>
                  <Select
                    ariaLabel="Path facing"
                    value={facingOptions.includes(a.facing) ? a.facing : 'Upright'}
                    options={facingOptions}
                    onValueChange={(val) =>
                      updateCloner('Path facing', (c) => {
                        c.arrange.facing = val as ClonerFacing;
                        c.arrange.faceCamera = val === 'Face camera';
                      })
                    }
                    className="h-6 w-full text-[11px]"
                  />
                </div>
              </>
            ) : null}

            {/* Order */}
            <div className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Order</span>
              <Select
                ariaLabel="Arrange order"
                value={a.order}
                options={ORDER_MODES}
                onValueChange={(val) =>
                  updateCloner('Arrange order', (c) => {
                    c.arrange.order = val as ClonerOrder;
                  })
                }
                className="h-6 w-full text-[11px]"
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Effectors section (shown whenever Arrange is enabled) */}
      {enabled ? (
        <div data-ui="inspector.effectors" className="space-y-2 border-b border-border pb-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-foreground">Effectors</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon-sm" variant="ghost" data-ui="inspector.effectors.add" aria-label="Add effector">
                  <Icon name="plus" size={12} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {STATIC_EFFECTORS.map((t) => (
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
                <DropdownMenuSeparator />
                {MOTION_EFFECTORS.map((t) => (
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

          {cfg.effectors.length > 0 ? (
            <div className="space-y-1.5">
              {cfg.effectors.map((eff) => (
                <div key={eff.id} className="flex items-center gap-1">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        size="icon-sm"
                        variant="secondary"
                        aria-label={`${eff.type} settings`}
                        className="h-6 w-6 shrink-0"
                      >
                        <Icon name="sliders" size={11} />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent align="start" side="left" className="w-56 space-y-2.5 p-3 text-xs">
                      <div className="font-semibold text-foreground">{eff.type}</div>

                      {eff.type === 'Scatter' ? (
                        <div className="space-y-1.5">
                          <NumberField
                            prefix="↔"
                            value={eff.scatter ?? 120}
                            min={0}
                            max={2000}
                            onScrubStart={() => onBeginTx('Edit scatter')}
                            onScrubEnd={onEndTx}
                            onChange={(v) => updateEffector(eff.id, 'Edit scatter', (e) => { e.scatter = v; })}
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <NumberField
                              prefix="Z"
                              value={eff.z ?? 80}
                              min={0}
                              max={2000}
                              onScrubStart={() => onBeginTx('Edit scatter Z')}
                              onScrubEnd={onEndTx}
                              onChange={(v) => updateEffector(eff.id, 'Edit scatter Z', (e) => { e.z = v; })}
                            />
                            <NumberField
                              unit="°"
                              value={eff.rotation ?? 15}
                              min={0}
                              max={360}
                              onScrubStart={() => onBeginTx('Edit scatter rot')}
                              onScrubEnd={onEndTx}
                              onChange={(v) => updateEffector(eff.id, 'Edit scatter rot', (e) => { e.rotation = v; })}
                            />
                          </div>
                        </div>
                      ) : null}

                      {eff.type === 'Twist' ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          <NumberField
                            prefix="Rot"
                            unit="°"
                            value={eff.rotation ?? 45}
                            min={-360}
                            max={360}
                            onChange={(v) => updateEffector(eff.id, 'Edit twist rot', (e) => { e.rotation = v; })}
                          />
                          <NumberField
                            prefix="Tilt"
                            unit="°"
                            value={eff.tilt ?? 15}
                            min={-180}
                            max={180}
                            onChange={(v) => updateEffector(eff.id, 'Edit twist tilt', (e) => { e.tilt = v; })}
                          />
                        </div>
                      ) : null}

                      {eff.type === 'Depth' ? (
                        <NumberField
                          prefix="Z"
                          value={eff.z ?? 240}
                          min={-2000}
                          max={2000}
                          onChange={(v) => updateEffector(eff.id, 'Edit depth', (e) => { e.z = v; })}
                        />
                      ) : null}

                      {eff.type === 'Scale' ? (
                        <NumberField
                          prefix="Size"
                          unit="%"
                          value={eff.size ?? 15}
                          min={0}
                          max={500}
                          onChange={(v) => updateEffector(eff.id, 'Edit scale', (e) => { e.size = v; })}
                        />
                      ) : null}

                      {eff.type === 'Fade' ? (
                        <NumberField
                          prefix="Op"
                          unit="%"
                          value={eff.opacity ?? 20}
                          min={0}
                          max={100}
                          onChange={(v) => updateEffector(eff.id, 'Edit fade', (e) => { e.opacity = v; })}
                        />
                      ) : null}

                      {eff.type === 'Wave' || eff.type === 'Ripple' ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          <NumberField
                            prefix="Amp"
                            value={eff.amplitude ?? 48}
                            min={0}
                            max={500}
                            onChange={(v) => updateEffector(eff.id, 'Edit wave amp', (e) => { e.amplitude = v; })}
                          />
                          <NumberField
                            prefix="Freq"
                            value={eff.frequency ?? 1.5}
                            min={0.1}
                            max={20}
                            step={0.1}
                            onChange={(v) => updateEffector(eff.id, 'Edit wave freq', (e) => { e.frequency = v; })}
                          />
                          <NumberField
                            prefix="Spd"
                            value={eff.speed ?? 1}
                            min={0}
                            max={10}
                            step={0.1}
                            onChange={(v) => updateEffector(eff.id, 'Edit wave speed', (e) => { e.speed = v; })}
                          />
                          {eff.type === 'Wave' ? (
                            <NumberField
                              prefix="Ang"
                              unit="°"
                              value={eff.angle ?? 0}
                              min={-360}
                              max={360}
                              onChange={(v) => updateEffector(eff.id, 'Edit wave angle', (e) => { e.angle = v; })}
                            />
                          ) : null}
                        </div>
                      ) : null}

                      {eff.type === 'Depth wave' ? (
                        <div className="grid grid-cols-3 gap-1">
                          <NumberField
                            prefix="Z"
                            value={eff.z ?? 120}
                            min={-1000}
                            max={1000}
                            onChange={(v) => updateEffector(eff.id, 'Edit depth wave Z', (e) => { e.z = v; })}
                          />
                          <NumberField
                            prefix="Frq"
                            value={eff.frequency ?? 1.5}
                            min={0.1}
                            max={20}
                            step={0.1}
                            onChange={(v) => updateEffector(eff.id, 'Edit depth wave freq', (e) => { e.frequency = v; })}
                          />
                          <NumberField
                            prefix="Spd"
                            value={eff.speed ?? 1}
                            min={0}
                            max={10}
                            step={0.1}
                            onChange={(v) => updateEffector(eff.id, 'Edit depth wave spd', (e) => { e.speed = v; })}
                          />
                        </div>
                      ) : null}

                      {eff.type === 'Wander' ? (
                        <div className="grid grid-cols-3 gap-1">
                          <NumberField
                            prefix="XY"
                            value={eff.scatter ?? 36}
                            min={0}
                            max={500}
                            onChange={(v) => updateEffector(eff.id, 'Edit wander XY', (e) => { e.scatter = v; })}
                          />
                          <NumberField
                            unit="°"
                            value={eff.rotation ?? 10}
                            min={0}
                            max={180}
                            onChange={(v) => updateEffector(eff.id, 'Edit wander rot', (e) => { e.rotation = v; })}
                          />
                          <NumberField
                            prefix="Spd"
                            value={eff.speed ?? 1}
                            min={0}
                            max={10}
                            step={0.1}
                            onChange={(v) => updateEffector(eff.id, 'Edit wander spd', (e) => { e.speed = v; })}
                          />
                        </div>
                      ) : null}

                      {eff.type === 'Sweep in' ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          <NumberField
                            prefix="Ang"
                            unit="°"
                            value={eff.angle ?? 0}
                            min={-360}
                            max={360}
                            onChange={(v) => updateEffector(eff.id, 'Edit sweep angle', (e) => { e.angle = v; })}
                          />
                          <NumberField
                            prefix="Edge"
                            unit="%"
                            value={eff.edge ?? 60}
                            min={0}
                            max={100}
                            onChange={(v) => updateEffector(eff.id, 'Edit sweep edge', (e) => { e.edge = v; })}
                          />
                          <NumberField
                            prefix="Size"
                            unit="%"
                            value={eff.size ?? 0}
                            min={0}
                            max={300}
                            onChange={(v) => updateEffector(eff.id, 'Edit sweep size', (e) => { e.size = v; })}
                          />
                          <NumberField
                            prefix="Op"
                            unit="%"
                            value={eff.opacity ?? 0}
                            min={0}
                            max={100}
                            onChange={(v) => updateEffector(eff.id, 'Edit sweep op', (e) => { e.opacity = v; })}
                          />
                        </div>
                      ) : null}

                      {eff.type === 'Push forward' ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          <NumberField
                            prefix="Z"
                            value={eff.z ?? 140}
                            min={-1000}
                            max={1000}
                            onChange={(v) => updateEffector(eff.id, 'Edit push Z', (e) => { e.z = v; })}
                          />
                          <NumberField
                            prefix="R"
                            value={eff.radius ?? 220}
                            min={16}
                            max={2000}
                            onChange={(v) => updateEffector(eff.id, 'Edit push R', (e) => { e.radius = v; })}
                          />
                        </div>
                      ) : null}

                      {eff.type === 'Follow a layer' ? (
                        <div className="space-y-1.5">
                          <Select
                            ariaLabel="Target layer"
                            value={eff.targetLayerId ?? ''}
                            options={[
                              { value: '', label: 'Select layer…' },
                              ...targetCandidates.map((c) => ({ value: c.id, label: c.name })),
                            ]}
                            onValueChange={(v) => updateEffector(eff.id, 'Edit follow target', (e) => { e.targetLayerId = v || null; })}
                            className="h-6 w-full text-[11px]"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <NumberField
                              prefix="R"
                              value={eff.radius ?? 260}
                              min={16}
                              max={2000}
                              onChange={(v) => updateEffector(eff.id, 'Edit follow R', (e) => { e.radius = v; })}
                            />
                            <NumberField
                              prefix="Z"
                              value={eff.z ?? 90}
                              min={-1000}
                              max={1000}
                              onChange={(v) => updateEffector(eff.id, 'Edit follow Z', (e) => { e.z = v; })}
                            />
                          </div>
                        </div>
                      ) : null}

                      <div className="space-y-1 border-t border-border pt-2">
                        <span className="text-[10px] text-muted-foreground">Falloff</span>
                        <Select
                          ariaLabel="Effector falloff"
                          value={eff.falloff}
                          options={FALLOFF_MODES}
                          onValueChange={(val) =>
                            updateEffector(eff.id, 'Change effector falloff', (e) => {
                              e.falloff = val as ClonerFalloff;
                            })
                          }
                          className="h-6 w-full text-[11px]"
                        />
                      </div>
                    </PopoverContent>
                  </Popover>

                  <Select
                    ariaLabel="Effector type"
                    value={eff.type}
                    options={ALL_EFFECTORS}
                    onValueChange={(val) =>
                      updateCloner(`Switch effector to ${val}`, (c) => {
                        const idx = c.effectors.findIndex((x) => x.id === eff.id);
                        if (idx !== -1) {
                          const fresh = createClonerEffector(val as ClonerEffectorType);
                          fresh.id = eff.id;
                          fresh.enabled = eff.enabled;
                          c.effectors[idx] = fresh;
                        }
                      })
                    }
                    className="h-6 min-w-0 flex-1 text-[11px]"
                  />

                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={eff.enabled ? 'Hide effector' : 'Show effector'}
                    onClick={() =>
                      updateEffector(eff.id, 'Toggle effector visibility', (e) => {
                        e.enabled = !e.enabled;
                      })
                    }
                    className={cn('h-6 w-6 shrink-0', !eff.enabled && 'opacity-50')}
                  >
                    <Icon name={eff.enabled ? 'eye' : 'eye-off'} size={11} />
                  </Button>

                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Remove effector"
                    onClick={() =>
                      updateCloner('Remove effector', (c) => {
                        c.effectors = c.effectors.filter((x) => x.id !== eff.id);
                      })
                    }
                    className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <Icon name="minus" size={11} />
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
