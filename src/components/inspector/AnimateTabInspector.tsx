import { EasingCurveDialog } from '@/components/inspector/EasingCurveDialog';
import { SpringDialog } from '@/components/inspector/SpringDialog';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/cn';
import { selectEasingByName } from '@/engine/animation/easing';
import { createAnimationBlock } from '@/model/factories';
import type {
  AnimatableProperty,
  AnimationBlock,
  EasingPresetName,
  LayerNode,
  PresetAnimation,
} from '@/model/project-document';
import { useEditorUIStore } from '@/stores/editor-ui-store';

const ALL_17_EASINGS: readonly EasingPresetName[] = [
  'Hold', 'Linear', 'Ease in', 'Ease out', 'Ease in and out', 'Ease in expo', 'Ease out expo',
  'Ease in back', 'Ease out back', 'Ease in and out back', 'Cut through', 'Custom bezier',
  'Gentle', 'Quick', 'Bouncy', 'Slow', 'Custom spring',
];

const SPRING_NAMES = new Set<string>(['Gentle', 'Quick', 'Bouncy', 'Slow', 'Custom spring']);

const SLIDE_DIRECTIONS = ['Slide up', 'Slide down', 'Slide left', 'Slide right'] as const;

interface AnimMenuOption {
  property: AnimatableProperty;
  label: string;
  initialValues?: Record<string, number | string>;
}

function getAnimOptionsForLayer(layer: LayerNode): AnimMenuOption[] {
  if (layer.type === 'effects') {
    const out: AnimMenuOption[] = [{ property: 'opacity', label: 'Opacity' }];
    for (const fx of layer.adjustmentEffects ?? []) {
      out.push({
        property: 'wiggle',
        label: `Wiggle ${fx.effectId.toLowerCase()} mix`,
        initialValues: { target: `${fx.effectId} mix`, amount: 25, hz: 2 },
      });
    }
    return out;
  }
  if (layer.type === 'group') {
    return [
      { property: 'position', label: 'Position' },
      { property: 'rotation', label: 'Rotation' },
      { property: 'tilt', label: 'Tilt' },
      { property: 'scale', label: 'Scale' },
      { property: 'opacity', label: 'Opacity' },
      { property: 'wiggle', label: 'Wiggle' },
      { property: 'maskSweep', label: 'Mask sweep' },
      { property: 'morphInto', label: 'Morph into' },
    ];
  }
  if (layer.type === 'text') {
    return [
      { property: 'position', label: 'Position' },
      { property: 'rotation', label: 'Rotation' },
      { property: 'tilt', label: 'Tilt' },
      { property: 'scale', label: 'Scale' },
      { property: 'opacity', label: 'Opacity' },
      { property: 'followPath', label: 'Follow path' },
      { property: 'wiggle', label: 'Wiggle' },
      { property: 'shimmer', label: 'Shimmer' },
      { property: 'emphasis', label: 'Emphasis' },
      { property: 'counter', label: 'Counter' },
      { property: 'changeText', label: 'Change text' },
      { property: 'morphInto', label: 'Morph into' },
      { property: 'text', label: 'Text style' },
    ];
  }
  if (layer.type === 'image' || layer.type === 'video') {
    return [
      { property: 'position', label: 'Position' },
      { property: 'rotation', label: 'Rotation' },
      { property: 'tilt', label: 'Tilt' },
      { property: 'scale', label: 'Scale' },
      { property: 'opacity', label: 'Opacity' },
      { property: 'followPath', label: 'Follow path' },
      { property: 'wiggle', label: 'Wiggle' },
      { property: 'morphInto', label: 'Morph into' },
      { property: 'appearance', label: 'Appearance' },
    ];
  }
  // Shapes (Rectangle, Ellipse, Polygon, Line, Arrow)
  return [
    { property: 'position', label: 'Position' },
    { property: 'rotation', label: 'Rotation' },
    { property: 'tilt', label: 'Tilt' },
    { property: 'scale', label: 'Scale' },
    { property: 'opacity', label: 'Opacity' },
    { property: 'size', label: 'Size' },
    { property: 'followPath', label: 'Follow path' },
    { property: 'wiggle', label: 'Wiggle' },
    { property: 'morphInto', label: 'Morph into' },
    { property: 'appearance', label: 'Appearance' },
  ];
}

function getPresetOptions(layer: LayerNode, slot: 'entrance' | 'exit'): PresetAnimation['preset'][] {
  if (layer.type === 'text') {
    return slot === 'entrance'
      ? ['Fade', 'Blur', 'Slide', 'Focus', 'Rack Focus', 'Wipe', 'Typewriter']
      : ['Fade', 'Blur', 'Slide', 'Focus', 'Rack Focus', 'Wipe'];
  }
  if (layer.type === 'group' || layer.type === 'effects') {
    return ['Fade', 'Slide', 'Float', 'Scale', 'Wipe'];
  }
  if (layer.type === 'image' || layer.type === 'video') {
    return ['Fade', 'Slide', 'Float', 'Scale', 'Wipe', 'Rack Focus'];
  }
  return ['Fade', 'Slide', 'Float', 'Wipe', 'Rack Focus'];
}

export interface AnimateTabInspectorProps {
  layer: LayerNode;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

/**
 * 1-to-1 Raylight `Animate` tab inspector matching the reference across
 * `Group`, `Rectangle`/Shapes, `Image`, `Text`, and `Effects` layers.
 */
export function AnimateTabInspector({ layer, onUpdateLayer }: AnimateTabInspectorProps) {
  const selectedBlockIds = useEditorUIStore((s) => s.selectedBlockIds);
  const selectBlock = useEditorUIStore((s) => s.selectBlock);

  const animOptions = getAnimOptionsForLayer(layer);
  const inOptions = getPresetOptions(layer, 'entrance');
  const outOptions = getPresetOptions(layer, 'exit');

  const patchBlock = (blockId: string, label: string, fn: (b: AnimationBlock) => void) => {
    onUpdateLayer(label, (l) => {
      const target = l.animations.find((a) => a.id === blockId);
      if (target) fn(target);
    });
  };

  const renderPresetSection = (slot: 'entrance' | 'exit', title: string, options: PresetAnimation['preset'][]) => {
    const preset = layer[slot];
    const easingName = preset
      ? preset.easing.kind === 'preset'
        ? preset.easing.name
        : preset.easing.kind === 'bezier'
          ? 'Custom bezier'
          : 'Custom spring'
      : 'Ease out';
    const isSpring = Boolean(
      preset &&
        (preset.easing.kind === 'spring-simple' ||
          preset.easing.kind === 'spring-physics' ||
          SPRING_NAMES.has(easingName)),
    );

    return (
      <div className="space-y-1.5 border-b border-border pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">{title}</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                data-ui={slot === 'entrance' ? 'sidebar.presets.add.in' : 'sidebar.presets.add.out'}
                size="icon-sm"
                variant="ghost"
                aria-label={slot === 'entrance' ? 'Add entrance style' : 'Add exit style'}
              >
                <Icon name="plus" size={12} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {options.map((p) => (
                <DropdownMenuItem
                  key={p}
                  onSelect={() =>
                    onUpdateLayer(`Set ${title} ${p}`, (l) => {
                      l[slot] = {
                        preset: p,
                        duration: p === 'Rack Focus' ? 0.7 : p === 'Typewriter' || p === 'Focus' || p === 'Blur' ? 0.6 : 0.5,
                        delay: slot === 'entrance' ? 0 : undefined,
                        direction: p === 'Slide' || p === 'Wipe' ? 'Slide up' : undefined,
                        distance: p === 'Slide' || p === 'Float' ? 1 : undefined,
                        scale: p === 'Scale' || p === 'Focus' ? 92 : undefined,
                        blur: p === 'Rack Focus' ? 24 : p === 'Blur' ? 40 : undefined,
                        speed: p === 'Typewriter' ? 55 : undefined,
                        enabled: true,
                        easing: { kind: 'preset', name: slot === 'entrance' ? 'Ease out' : 'Ease in' },
                      };
                    })
                  }
                >
                  {p}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {preset ? (
          <div className="flex h-7 items-center justify-between rounded-md border border-border bg-card px-2">
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-[11px] font-medium hover:text-primary',
                    preset.enabled === false && 'opacity-45 line-through',
                  )}
                >
                  <span className="truncate">{preset.preset}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {Math.round(preset.duration * 1000)}ms
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 space-y-2.5 p-3 text-xs">
                <div className="font-semibold text-foreground">
                  {title}: {preset.preset}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="Dur"
                    unit="ms"
                    value={Math.round(preset.duration * 1000)}
                    min={100}
                    max={5000}
                    step={50}
                    onChange={(ms) =>
                      onUpdateLayer(`${slot} duration`, (l) => {
                        if (l[slot]) l[slot]!.duration = Math.max(0.1, ms / 1000);
                      })
                    }
                  />
                  {slot === 'entrance' ? (
                    <NumberField
                      prefix="Delay"
                      unit="ms"
                      value={Math.round((preset.delay ?? 0) * 1000)}
                      min={0}
                      max={5000}
                      step={50}
                      onChange={(ms) =>
                        onUpdateLayer('Entrance delay', (l) => {
                          if (l.entrance) l.entrance.delay = Math.max(0, ms / 1000);
                        })
                      }
                    />
                  ) : null}
                </div>

                {preset.preset === 'Slide' || preset.preset === 'Wipe' ? (
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Direction</span>
                    <Select
                      ariaLabel={`${slot} direction`}
                      value={preset.direction ?? 'Slide up'}
                      options={SLIDE_DIRECTIONS}
                      onValueChange={(dir) =>
                        onUpdateLayer(`${slot} direction`, (l) => {
                          if (l[slot]) l[slot]!.direction = dir as PresetAnimation['direction'];
                        })
                      }
                      className="h-6 text-[11px]"
                    />
                  </div>
                ) : null}

                {preset.preset === 'Slide' || preset.preset === 'Float' ? (
                  <NumberField
                    prefix="Distance"
                    value={preset.distance ?? 1}
                    min={0.1}
                    max={10}
                    step={0.1}
                    onChange={(distance) =>
                      onUpdateLayer(`${slot} distance`, (l) => {
                        if (l[slot]) l[slot]!.distance = distance;
                      })
                    }
                  />
                ) : null}

                {preset.preset === 'Scale' || preset.preset === 'Focus' ? (
                  <NumberField
                    prefix="Scale"
                    unit="%"
                    value={preset.scale ?? 92}
                    min={0}
                    max={200}
                    onChange={(scale) =>
                      onUpdateLayer(`${slot} scale`, (l) => {
                        if (l[slot]) l[slot]!.scale = scale;
                      })
                    }
                  />
                ) : null}

                {preset.preset === 'Rack Focus' || preset.preset === 'Blur' ? (
                  <NumberField
                    prefix="Blur"
                    unit="px"
                    value={preset.blur ?? 24}
                    min={0}
                    max={120}
                    onChange={(blur) =>
                      onUpdateLayer(`${slot} blur`, (l) => {
                        if (l[slot]) l[slot]!.blur = blur;
                      })
                    }
                  />
                ) : null}

                {preset.preset === 'Typewriter' ? (
                  <NumberField
                    prefix="Speed"
                    unit="ms"
                    value={preset.speed ?? 55}
                    min={10}
                    max={300}
                    onChange={(speed) =>
                      onUpdateLayer('Typewriter speed', (l) => {
                        if (l[slot]) l[slot]!.speed = speed;
                      })
                    }
                  />
                ) : null}

                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Easing</span>
                  <div className="flex items-center gap-1">
                    <Select
                      ariaLabel={`${slot} easing`}
                      value={easingName}
                      options={ALL_17_EASINGS}
                      onValueChange={(ease) =>
                        onUpdateLayer(`${slot} easing`, (l) => {
                          if (l[slot]) l[slot]!.easing = selectEasingByName(ease as EasingPresetName);
                        })
                      }
                      className="h-6 flex-1 text-[11px]"
                    />
                    {isSpring ? (
                      <SpringDialog
                        easing={preset.easing}
                        onChange={(next) =>
                          onUpdateLayer(`${slot} spring`, (l) => {
                            if (l[slot]) l[slot]!.easing = next;
                          })
                        }
                      />
                    ) : (
                      <EasingCurveDialog
                        easing={preset.easing}
                        onChange={(next) =>
                          onUpdateLayer(`${slot} easing curve`, (l) => {
                            if (l[slot]) l[slot]!.easing = next;
                          })
                        }
                      />
                    )}
                  </div>
                </div>
              </PopoverContent>
            </Popover>

            <div className="flex items-center gap-0.5">
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={preset.enabled === false ? `Show ${preset.preset}` : `Hide ${preset.preset}`}
                onClick={() =>
                  onUpdateLayer(`Toggle ${slot}`, (l) => {
                    if (l[slot]) l[slot]!.enabled = l[slot]!.enabled === false;
                  })
                }
              >
                <Icon name={preset.enabled === false ? 'eye-off' : 'eye'} size={11} />
              </Button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove ${preset.preset}`}
                onClick={() =>
                  onUpdateLayer(`Remove ${slot}`, (l) => {
                    l[slot] = null;
                  })
                }
              >
                <Icon name="x" size={11} />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-3 text-xs">
      {/* 1. Animations (+) Header */}
      <div className="flex items-center justify-between border-b border-border pb-3">
        <span className="text-[11px] font-semibold text-foreground">Animations</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-ui="sidebar.animations.add" size="icon-sm" variant="ghost" aria-label="Add animation">
              <Icon name="plus" size={12} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 p-1.5">
            <ScrollArea className="max-h-64">
              <div className="space-y-0.5">
                {animOptions.map((opt) => (
                  <DropdownMenuItem
                    key={opt.label}
                    onSelect={() => {
                      const block = createAnimationBlock(opt.property);
                      if (opt.initialValues) block.values = { ...opt.initialValues };
                      onUpdateLayer(`Add ${opt.label} animation`, (l) => {
                        l.animations.push(block);
                      });
                      selectBlock(block.id);
                    }}
                  >
                    {opt.label}
                  </DropdownMenuItem>
                ))}
              </div>
            </ScrollArea>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* 2. In (+) & 3. Out (+) Preset Sections */}
      {renderPresetSection('entrance', 'In', inOptions)}
      {renderPresetSection('exit', 'Out', outOptions)}

      {/* 4. Stacked Custom Animation Blocks */}
      <div className="space-y-2">
        {layer.animations.map((block) => {
          const isSelected = selectedBlockIds.includes(block.id);
          const easingName =
            block.easing.kind === 'preset'
              ? block.easing.name
              : block.easing.kind === 'bezier'
                ? 'Custom bezier'
                : 'Custom spring';
          const isSpring =
            block.easing.kind === 'spring-simple' ||
            block.easing.kind === 'spring-physics' ||
            SPRING_NAMES.has(easingName);

          return (
            <div
              key={block.id}
              onClick={() => selectBlock(block.id)}
              className={cn(
                'space-y-2 rounded-lg border p-2.5 transition-colors',
                isSelected ? 'border-primary bg-primary/10' : 'border-border bg-card/70 hover:bg-card',
              )}
            >
              {/* Block Header */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  aria-pressed={isSelected}
                  className="flex cursor-pointer items-center gap-1.5 text-left font-semibold capitalize text-foreground"
                >
                  <Icon name="diamond" size={11} className="text-[var(--color-animation)]" />
                  <span>
                    {block.property === 'wiggle' && typeof block.values.target === 'string'
                      ? `Wiggle · ${block.values.target}`
                      : block.property === 'maskSweep'
                        ? 'Mask sweep'
                        : block.property === 'followPath'
                          ? 'Follow path'
                          : block.property === 'morphInto'
                            ? 'Morph'
                            : block.property === 'changeText'
                              ? 'Change text'
                              : block.property}
                  </span>
                </button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove ${block.property} animation`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onUpdateLayer(`Remove ${block.property}`, (l) => {
                      l.animations = l.animations.filter((a) => a.id !== block.id);
                    });
                  }}
                >
                  <Icon name="x" size={11} />
                </Button>
              </div>

              {/* Property-Specific Value Controls */}
              {block.property === 'position' ? (
                <div className="grid grid-cols-3 gap-1">
                  <NumberField
                    prefix="X"
                    value={Number(block.values.x ?? 0)}
                    onChange={(v) => patchBlock(block.id, 'Position X', (b) => { b.values.x = v; })}
                  />
                  <NumberField
                    prefix="Y"
                    value={Number(block.values.y ?? 0)}
                    onChange={(v) => patchBlock(block.id, 'Position Y', (b) => { b.values.y = v; })}
                  />
                  <NumberField
                    prefix="Z"
                    value={Number(block.values.z ?? 0)}
                    onChange={(v) => patchBlock(block.id, 'Position Z', (b) => { b.values.z = v; })}
                  />
                </div>
              ) : block.property === 'tilt' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="X"
                    unit="°"
                    value={Number(block.values.tiltX ?? 0)}
                    min={-180}
                    max={180}
                    onChange={(v) => patchBlock(block.id, 'Tilt X', (b) => { b.values.tiltX = v; })}
                  />
                  <NumberField
                    prefix="Y"
                    unit="°"
                    value={Number(block.values.tiltY ?? 0)}
                    min={-180}
                    max={180}
                    onChange={(v) => patchBlock(block.id, 'Tilt Y', (b) => { b.values.tiltY = v; })}
                  />
                </div>
              ) : block.property === 'rotation' ? (
                <NumberField
                  prefix="Angle"
                  unit="°"
                  value={Number(block.values.rotation ?? 0)}
                  min={-360}
                  max={360}
                  onChange={(v) => patchBlock(block.id, 'Rotation', (b) => { b.values.rotation = v; })}
                />
              ) : block.property === 'scale' ? (
                <NumberField
                  prefix="To"
                  unit="%"
                  value={Number(block.values.scale ?? 100)}
                  min={0}
                  max={500}
                  onChange={(v) => patchBlock(block.id, 'Scale', (b) => { b.values.scale = v; })}
                />
              ) : block.property === 'opacity' ? (
                <NumberField
                  prefix="To"
                  unit="%"
                  value={Number(block.values.opacity ?? 100)}
                  min={0}
                  max={100}
                  onChange={(v) => patchBlock(block.id, 'Opacity', (b) => { b.values.opacity = v; })}
                />
              ) : block.property === 'size' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="W"
                    value={Number(block.values.width ?? layer.transform.width)}
                    min={1}
                    onChange={(v) => patchBlock(block.id, 'Size W', (b) => { b.values.width = v; })}
                  />
                  <NumberField
                    prefix="H"
                    value={Number(block.values.height ?? layer.transform.height)}
                    min={1}
                    onChange={(v) => patchBlock(block.id, 'Size H', (b) => { b.values.height = v; })}
                  />
                </div>
              ) : block.property === 'wiggle' ? (
                <div className="space-y-1.5">
                  {layer.type !== 'effects' ? (
                    <Select
                      ariaLabel="Wiggle target"
                      value={String(block.values.target ?? 'Position')}
                      options={['Position', 'Rotation', 'Scale', 'Opacity']}
                      onValueChange={(v) => patchBlock(block.id, 'Wiggle target', (b) => { b.values.target = v; })}
                      className="h-6 text-[11px]"
                    />
                  ) : null}
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField
                      prefix="Amt"
                      value={Number(block.values.amount ?? 21)}
                      min={0}
                      max={500}
                      onChange={(v) => patchBlock(block.id, 'Wiggle amount', (b) => { b.values.amount = v; })}
                    />
                    <NumberField
                      prefix="Hz"
                      value={Number(block.values.hz ?? 2)}
                      min={0.1}
                      max={30}
                      step={0.1}
                      onChange={(v) => patchBlock(block.id, 'Wiggle speed', (b) => { b.values.hz = v; })}
                    />
                  </div>
                </div>
              ) : block.property === 'shimmer' ? (
                <div className="space-y-1.5">
                  <ColorRow
                    hex={String(block.values.color ?? 'FFFFFF')}
                    onChangeHex={(hex) => patchBlock(block.id, 'Shimmer color', (b) => { b.values.color = hex; })}
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField
                      prefix="Int"
                      unit="%"
                      value={Number(block.values.intensity ?? 140)}
                      min={0}
                      max={300}
                      onChange={(v) => patchBlock(block.id, 'Shimmer intensity', (b) => { b.values.intensity = v; })}
                    />
                    <NumberField
                      prefix="W"
                      unit="%"
                      value={Number(block.values.width ?? 18)}
                      min={1}
                      max={100}
                      onChange={(v) => patchBlock(block.id, 'Shimmer width', (b) => { b.values.width = v; })}
                    />
                  </div>
                </div>
              ) : block.property === 'emphasis' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <Select
                    ariaLabel="Emphasis style"
                    value={String(block.values.style ?? 'Shake')}
                    options={['Shake', 'Pulse', 'Bounce', 'Flash']}
                    onValueChange={(v) => patchBlock(block.id, 'Emphasis style', (b) => { b.values.style = v; })}
                    className="h-6 text-[11px]"
                  />
                  <NumberField
                    prefix="Str"
                    unit="%"
                    value={Number(block.values.strength ?? 100)}
                    min={0}
                    max={300}
                    onChange={(v) => patchBlock(block.id, 'Emphasis strength', (b) => { b.values.strength = v; })}
                  />
                </div>
              ) : block.property === 'counter' ? (
                <NumberField
                  prefix="From"
                  value={Number(block.values.from ?? 0)}
                  onChange={(v) => patchBlock(block.id, 'Counter from', (b) => { b.values.from = v; })}
                />
              ) : block.property === 'changeText' ? (
                <Input
                  placeholder="Change to…"
                  value={String(block.values.text ?? '')}
                  onChange={(e) => patchBlock(block.id, 'Change text', (b) => { b.values.text = e.target.value; })}
                />
              ) : null}

              {/* Direction & Mode */}
              {block.property !== 'wiggle' ? (
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Direction &amp; mode</span>
                  <div className="grid grid-cols-2 gap-1">
                    <Button
                      size="xs"
                      variant={block.direction === 'settle-into-rest' ? 'primary' : 'secondary'}
                      onClick={(e) => {
                        e.stopPropagation();
                        patchBlock(block.id, 'Direction', (b) => { b.direction = 'settle-into-rest'; });
                      }}
                      className="h-6 text-[10px]"
                    >
                      Into rest
                    </Button>
                    <Button
                      size="xs"
                      variant={block.direction === 'move-away-from-rest' ? 'primary' : 'secondary'}
                      onClick={(e) => {
                        e.stopPropagation();
                        patchBlock(block.id, 'Direction', (b) => { b.direction = 'move-away-from-rest'; });
                      }}
                      className="h-6 text-[10px]"
                    >
                      Away
                    </Button>
                  </div>
                  {block.property === 'position' ||
                  block.property === 'tilt' ||
                  block.property === 'rotation' ||
                  block.property === 'scale' ||
                  block.property === 'size' ? (
                    <div className="grid grid-cols-2 gap-1">
                      <Button
                        size="xs"
                        variant={block.mode === 'relative' ? 'primary' : 'secondary'}
                        onClick={(e) => {
                          e.stopPropagation();
                          patchBlock(block.id, 'Mode', (b) => { b.mode = 'relative'; });
                        }}
                        className="h-6 text-[10px]"
                      >
                        Relative
                      </Button>
                      <Button
                        size="xs"
                        variant={block.mode === 'pinned' ? 'primary' : 'secondary'}
                        onClick={(e) => {
                          e.stopPropagation();
                          patchBlock(block.id, 'Mode', (b) => { b.mode = 'pinned'; });
                        }}
                        className="h-6 text-[10px]"
                      >
                        Pinned
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Easing + Contextual Curve / Spring Dialog */}
              {block.property !== 'wiggle' ? (
                <div className="space-y-1">
                  <span className="text-[10px] text-muted-foreground">Easing</span>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <Select
                      ariaLabel={`${block.property} easing`}
                      value={easingName}
                      options={ALL_17_EASINGS}
                      onValueChange={(ease) =>
                        patchBlock(block.id, 'Easing', (b) => {
                          b.easing = selectEasingByName(ease as EasingPresetName);
                        })
                      }
                      className="h-6 flex-1 text-[11px]"
                    />
                    {isSpring ? (
                      <SpringDialog
                        easing={block.easing}
                        onChange={(next) => patchBlock(block.id, 'Spring', (b) => { b.easing = next; })}
                      />
                    ) : (
                      <EasingCurveDialog
                        easing={block.easing}
                        onChange={(next) => patchBlock(block.id, 'Easing curve', (b) => { b.easing = next; })}
                      />
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
