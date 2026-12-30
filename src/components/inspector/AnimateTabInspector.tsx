import { EasingCurveDialog } from '@/components/inspector/EasingCurveDialog';
import { SpringDialog } from '@/components/inspector/SpringDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { cn } from '@/lib/cn';
import { createAnimationBlock } from '@/model/factories';
import type {
  AnimatableProperty,
  EasingPresetName,
  LayerNode,
  PresetAnimation,
} from '@/model/project-document';
import { useEditorUIStore } from '@/stores/editor-ui-store';

const SHAPE_ANIMS: readonly AnimatableProperty[] = [
  'position', 'rotation', 'tilt', 'scale', 'opacity', 'size', 'followPath', 'wiggle', 'morphInto', 'appearance',
];
const TEXT_ANIMS: readonly AnimatableProperty[] = [
  'position', 'rotation', 'tilt', 'scale', 'opacity', 'followPath', 'wiggle', 'shimmer', 'emphasis', 'counter', 'changeText', 'morphInto', 'text',
];
const SHAPE_IN_OUT: readonly PresetAnimation['preset'][] = ['Fade', 'Slide', 'Float', 'Wipe', 'Rack Focus'];
const TEXT_IN: readonly PresetAnimation['preset'][] = ['Fade', 'Blur', 'Slide', 'Focus', 'Rack Focus', 'Wipe', 'Typewriter'];
const TEXT_OUT: readonly PresetAnimation['preset'][] = ['Fade', 'Blur', 'Slide', 'Focus', 'Rack Focus', 'Wipe'];

const ALL_17_EASINGS: readonly EasingPresetName[] = [
  'Hold', 'Linear', 'Ease in', 'Ease out', 'Ease in and out', 'Ease in expo', 'Ease out expo',
  'Ease in back', 'Ease out back', 'Ease in and out back', 'Cut through', 'Custom bezier',
  'Gentle', 'Quick', 'Bouncy', 'Slow', 'Custom spring',
];

export interface AnimateTabInspectorProps {
  layer: LayerNode;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

export function AnimateTabInspector({ layer, onUpdateLayer }: AnimateTabInspectorProps) {
  const selectedBlockIds = useEditorUIStore((s) => s.selectedBlockIds);
  const selectBlock = useEditorUIStore((s) => s.selectBlock);
  const isText = layer.type === 'text';
  const animOptions = isText ? TEXT_ANIMS : SHAPE_ANIMS;
  const inOptions = isText ? TEXT_IN : SHAPE_IN_OUT;
  const outOptions = isText ? TEXT_OUT : SHAPE_IN_OUT;

  return (
    <div className="space-y-4 text-xs">
      {/* Add Animation Picker */}
      <div className="space-y-2 border-b border-border pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold">Animations</span>
          <select
            data-ui="sidebar.animations.add"
            aria-label="Add animation"
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              const block = createAnimationBlock(e.target.value as AnimatableProperty);
              onUpdateLayer(`Add ${block.property} animation`, (l) => {
                l.animations.push(block);
              });
            }}
            className="h-5 w-28 rounded-sm bg-secondary px-1 text-[10px] text-foreground outline-none"
          >
            <option value="">+ Add</option>
            {animOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        {/* Entrance (In) & Exit (Out) Presets */}
        <div className="grid grid-cols-2 gap-1.5">
          <select
            data-ui="sidebar.presets.add.in"
            aria-label="Add entrance style"
            value={layer.entrance?.preset ?? ''}
            onChange={(e) =>
              onUpdateLayer('Set entrance preset', (l) => {
                l.entrance = e.target.value
                  ? {
                      preset: e.target.value as PresetAnimation['preset'],
                      duration: 0.6,
                      easing: { kind: 'preset', name: 'Ease out' },
                    }
                  : null;
              })
            }
            className="h-6 rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none"
          >
            <option value="">In: None</option>
            {inOptions.map((p) => (
              <option key={p} value={p}>
                In: {p}
              </option>
            ))}
          </select>

          <select
            data-ui="sidebar.presets.add.out"
            aria-label="Add exit style"
            value={layer.exit?.preset ?? ''}
            onChange={(e) =>
              onUpdateLayer('Set exit preset', (l) => {
                l.exit = e.target.value
                  ? {
                      preset: e.target.value as PresetAnimation['preset'],
                      duration: 0.6,
                      easing: { kind: 'preset', name: 'Ease in' },
                    }
                  : null;
              })
            }
            className="h-6 rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none"
          >
            <option value="">Out: None</option>
            {outOptions.map((p) => (
              <option key={p} value={p}>
                Out: {p}
              </option>
            ))}
          </select>
        </div>

        {/* Active Entrance / Exit Preset Easing Controls */}
        {(['entrance', 'exit'] as const).map((slot) => {
          const preset = layer[slot];
          if (!preset) return null;
          return (
            <div key={slot} className="space-y-1.5 rounded-md border border-border bg-card/60 p-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium capitalize">
                  {slot === 'entrance' ? 'In' : 'Out'}: {preset.preset}
                </span>
                <NumberField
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
                  className="w-20"
                />
              </div>
              <div className="flex items-center gap-1">
                <select
                  aria-label={`${slot} easing`}
                  value={
                    preset.easing.kind === 'preset'
                      ? preset.easing.name
                      : preset.easing.kind === 'bezier'
                        ? 'Custom bezier'
                        : 'Custom spring'
                  }
                  onChange={(e) =>
                    onUpdateLayer(`${slot} easing`, (l) => {
                      if (l[slot]) l[slot]!.easing = { kind: 'preset', name: e.target.value as EasingPresetName };
                    })
                  }
                  className="h-6 min-w-0 flex-1 rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none"
                >
                  {ALL_17_EASINGS.map((ease) => (
                    <option key={ease} value={ease}>
                      {ease}
                    </option>
                  ))}
                </select>
                <EasingCurveDialog
                  easing={preset.easing}
                  onChange={(next) =>
                    onUpdateLayer(`${slot} easing curve`, (l) => {
                      if (l[slot]) l[slot]!.easing = next;
                    })
                  }
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Active Animation Block Cards */}
      <div className="space-y-2.5">
        {layer.animations.map((block) => {
          const isFocused = selectedBlockIds.includes(block.id);
          return (
          <div
            key={block.id}
            data-ui="sidebar.animation.card"
            onClick={() => selectBlock(block.id)}
            className={cn(
              'space-y-2 rounded-md border bg-card p-2 transition-colors',
              isFocused ? 'border-primary ring-1 ring-primary/50' : 'border-border',
            )}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold capitalize">{block.property}</span>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Remove animation"
                onClick={() =>
                  onUpdateLayer('Remove animation', (l) => {
                    l.animations = l.animations.filter((a) => a.id !== block.id);
                  })
                }
              >
                <Icon name="x" size={11} />
              </Button>
            </div>

            {/* Direction: Settle into rest vs Move away from rest */}
            <div className="grid grid-cols-2 gap-1">
              <Button
                size="xs"
                variant={block.direction === 'settle-into-rest' ? 'primary' : 'secondary'}
                onClick={() =>
                  onUpdateLayer('Settle into rest', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.direction = 'settle-into-rest';
                  })
                }
              >
                Settle
              </Button>
              <Button
                size="xs"
                variant={block.direction === 'move-away-from-rest' ? 'primary' : 'secondary'}
                onClick={() =>
                  onUpdateLayer('Move away from rest', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.direction = 'move-away-from-rest';
                  })
                }
              >
                Away
              </Button>
            </div>

            {/* Mode: Relative vs Pinned */}
            <div className="grid grid-cols-2 gap-1">
              <Button
                size="xs"
                variant={block.mode === 'relative' ? 'primary' : 'secondary'}
                onClick={() =>
                  onUpdateLayer('Relative mode', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.mode = 'relative';
                  })
                }
              >
                Relative
              </Button>
              <Button
                size="xs"
                variant={block.mode === 'pinned' ? 'primary' : 'secondary'}
                onClick={() =>
                  onUpdateLayer('Pinned mode', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.mode = 'pinned';
                  })
                }
              >
                Pinned
              </Button>
            </div>

            {/* Property Delta Scrubbers (Position / Tilt / Opacity) */}
            {block.property === 'position' ? (
              <div className="grid grid-cols-3 gap-1">
                {(['x', 'y', 'z'] as const).map((axis) => (
                  <NumberField
                    key={axis}
                    prefix={axis.toUpperCase()}
                    value={Number(block.values[axis] ?? 0)}
                    onChange={(val) =>
                      onUpdateLayer(`Animate ${axis}`, (l) => {
                        const target = l.animations.find((a) => a.id === block.id);
                        if (target) target.values[axis] = val;
                      })
                    }
                  />
                ))}
              </div>
            ) : block.property === 'tilt' ? (
              <div className="grid grid-cols-2 gap-1">
                <NumberField
                  prefix="X"
                  unit="°"
                  value={Number(block.values.tiltX ?? 0)}
                  onChange={(val) =>
                    onUpdateLayer('Animate tilt X', (l) => {
                      const target = l.animations.find((a) => a.id === block.id);
                      if (target) target.values.tiltX = val;
                    })
                  }
                />
                <NumberField
                  prefix="Y"
                  unit="°"
                  value={Number(block.values.tiltY ?? 0)}
                  onChange={(val) =>
                    onUpdateLayer('Animate tilt Y', (l) => {
                      const target = l.animations.find((a) => a.id === block.id);
                      if (target) target.values.tiltY = val;
                    })
                  }
                />
              </div>
            ) : block.property === 'rotation' ? (
              <NumberField
                prefix="R"
                unit="°"
                value={Number(block.values.rotation ?? 0)}
                onChange={(val) =>
                  onUpdateLayer('Animate rotation', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.values.rotation = val;
                  })
                }
              />
            ) : block.property === 'scale' ? (
              <NumberField
                prefix="S"
                unit="%"
                value={Number(block.values.scale ?? 100)}
                min={0}
                max={500}
                onChange={(val) =>
                  onUpdateLayer('Animate scale', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.values.scale = val;
                  })
                }
              />
            ) : block.property === 'opacity' ? (
              <NumberField
                prefix="Op"
                unit="%"
                value={Number(block.values.opacity ?? 0)}
                min={0}
                max={100}
                onChange={(val) =>
                  onUpdateLayer('Animate opacity', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.values.opacity = val;
                  })
                }
              />
            ) : block.property === 'size' ? (
              <div className="grid grid-cols-2 gap-1">
                <NumberField
                  prefix="W"
                  value={Number(block.values.width ?? 0)}
                  onChange={(val) =>
                    onUpdateLayer('Animate width', (l) => {
                      const target = l.animations.find((a) => a.id === block.id);
                      if (target) target.values.width = val;
                    })
                  }
                />
                <NumberField
                  prefix="H"
                  value={Number(block.values.height ?? 0)}
                  onChange={(val) =>
                    onUpdateLayer('Animate height', (l) => {
                      const target = l.animations.find((a) => a.id === block.id);
                      if (target) target.values.height = val;
                    })
                  }
                />
              </div>
            ) : null}

            {/* 17 Easing Options + Bezier Curve & Dual-Mode Spring Editors */}
            <div className="flex items-center gap-1">
              <select
                aria-label="Easing"
                value={
                  block.easing.kind === 'preset'
                    ? block.easing.name
                    : block.easing.kind === 'bezier'
                      ? 'Custom bezier'
                      : 'Custom spring'
                }
                onChange={(e) =>
                  onUpdateLayer('Change easing', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.easing = { kind: 'preset', name: e.target.value as EasingPresetName };
                  })
                }
                className="h-6 min-w-0 flex-1 rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none"
              >
                {ALL_17_EASINGS.map((ease) => (
                  <option key={ease} value={ease}>
                    {ease}
                  </option>
                ))}
              </select>

              <EasingCurveDialog
                easing={block.easing}
                onChange={(next) =>
                  onUpdateLayer('Edit bezier curve', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.easing = next;
                  })
                }
              />
              <SpringDialog
                easing={block.easing}
                onChange={(next) =>
                  onUpdateLayer('Edit spring', (l) => {
                    const target = l.animations.find((a) => a.id === block.id);
                    if (target) target.easing = next;
                  })
                }
              />
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}
