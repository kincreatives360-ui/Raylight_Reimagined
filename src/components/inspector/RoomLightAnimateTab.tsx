import { EasingCurveDialog } from '@/components/inspector/EasingCurveDialog';
import { SpringDialog } from '@/components/inspector/SpringDialog';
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
import { createAnimationBlock } from '@/model/factories';
import type {
  AnimatableProperty,
  AnimationBlock,
  EasingPresetName,
  LightActor,
  ShotNode,
} from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

const ALL_17_EASINGS: readonly EasingPresetName[] = [
  'Hold', 'Linear', 'Ease in', 'Ease out', 'Ease in and out', 'Ease in expo', 'Ease out expo',
  'Ease in back', 'Ease out back', 'Ease in and out back', 'Cut through', 'Custom bezier',
  'Gentle', 'Quick', 'Bouncy', 'Slow', 'Custom spring',
];

const SPRING_NAMES = new Set<string>(['Gentle', 'Quick', 'Bouncy', 'Slow', 'Custom spring']);

export interface RoomLightAnimateTabProps {
  compId: string;
  shot: ShotNode;
  mode: 'room' | 'light';
  light?: LightActor;
}

/**
 * 1-to-1 Raylight `Animate` tab for `Room` (`Ambience`) and `Light` (`Position`, `Power`, `Temp`).
 * Matches reference: shows `Animations (+)` section only (no `In` / `Out` presets).
 */
export function RoomLightAnimateTab({ compId, shot, mode, light }: RoomLightAnimateTabProps) {
  const mutate = useDocumentStore((s) => s.mutate);

  const animations: AnimationBlock[] =
    mode === 'room' ? (shot.room.animations ?? []) : (light?.animations ?? []);

  const addOptions: ReadonlyArray<{ prop: AnimatableProperty; label: string }> =
    mode === 'room'
      ? [{ prop: 'ambience', label: 'Ambience' }]
      : [
          { prop: 'position', label: 'Position' },
          { prop: 'power', label: 'Power' },
          { prop: 'temp', label: 'Temp' },
        ];

  const updateAnimations = (label: string, fn: (list: AnimationBlock[]) => AnimationBlock[]) => {
    mutate(label, (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id);
      if (!targetShot) return;
      if (mode === 'room') {
        targetShot.room.animations = fn(targetShot.room.animations ?? []);
      } else if (light) {
        const targetLight = targetShot.lights.find((l) => l.id === light.id);
        if (targetLight) targetLight.animations = fn(targetLight.animations ?? []);
      }
    });
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between border-b border-border pb-2.5">
        <span className="text-[11px] font-semibold text-foreground">Animations</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-ui="sidebar.animations.add" size="icon-sm" variant="ghost" aria-label="Add animation">
              <Icon name="plus" size={12} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            {addOptions.map((opt) => (
              <DropdownMenuItem
                key={opt.prop}
                onSelect={() => {
                  const localT = Math.max(
                    0,
                    Math.round((usePlaybackStore.getState().currentTime - shot.startTime) * 100) / 100,
                  );
                  const block = createAnimationBlock(opt.prop, localT, 0.5);
                  block.direction = 'move-away-from-rest';
                  block.easing = { kind: 'preset', name: 'Ease in and out' };
                  if (opt.prop === 'ambience') block.values = { ambience: shot.room.ambience };
                  if (opt.prop === 'power') block.values = { power: light?.intensity ?? 2.6 };
                  if (opt.prop === 'temp') block.values = { temp: light?.temperature ?? 6500 };
                  if (opt.prop === 'position') {
                    block.values = {
                      x: light?.position.x ?? 0,
                      y: light?.position.y ?? 0,
                      z: light?.position.z ?? 0,
                    };
                  }
                  updateAnimations(`Add ${opt.label} animation`, (list) => [...list, block]);
                  useEditorUIStore.getState().selectBlock(block.id);
                }}
              >
                {opt.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {animations.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">
          No {mode === 'room' ? 'room' : 'light'} animations yet. Click + to animate{' '}
          {mode === 'room' ? 'Ambience' : 'Position, Power, or Temp'}.
        </p>
      ) : null}

      {animations.map((block) => {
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

        const patchBlock = (label: string, fn: (b: AnimationBlock) => void) =>
          updateAnimations(label, (list) =>
            list.map((item) => {
              if (item.id !== block.id) return item;
              const clone = { ...item, values: { ...item.values } };
              fn(clone);
              return clone;
            }),
          );

        return (
          <div key={block.id} className="space-y-2 rounded-lg border border-border bg-card/70 p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold capitalize text-foreground">{block.property}</span>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove ${block.property} animation`}
                onClick={() =>
                  updateAnimations(`Remove ${block.property} animation`, (list) =>
                    list.filter((item) => item.id !== block.id),
                  )
                }
              >
                <Icon name="x" size={12} />
              </Button>
            </div>

            {block.property === 'ambience' ? (
              <NumberField
                prefix="Ambience"
                unit="%"
                value={Number(block.values.ambience ?? 100)}
                min={0}
                max={200}
                onChange={(v) => patchBlock('Ambience value', (b) => { b.values.ambience = v; })}
              />
            ) : block.property === 'power' ? (
              <NumberField
                prefix="Power"
                value={Number(block.values.power ?? 2.6)}
                min={0}
                max={8}
                step={0.1}
                onChange={(v) => patchBlock('Power value', (b) => { b.values.power = v; })}
              />
            ) : block.property === 'temp' ? (
              <NumberField
                prefix="Temp"
                unit="K"
                value={Number(block.values.temp ?? 6500)}
                min={2000}
                max={10000}
                step={100}
                onChange={(v) => patchBlock('Temp value', (b) => { b.values.temp = v; })}
              />
            ) : (
              <div className="grid grid-cols-3 gap-1">
                <NumberField
                  prefix="X"
                  value={Number(block.values.x ?? 0)}
                  step={0.1}
                  onChange={(v) => patchBlock('Position X', (b) => { b.values.x = v; })}
                />
                <NumberField
                  prefix="Y"
                  value={Number(block.values.y ?? 0)}
                  step={0.1}
                  onChange={(v) => patchBlock('Position Y', (b) => { b.values.y = v; })}
                />
                <NumberField
                  prefix="Z"
                  value={Number(block.values.z ?? 0)}
                  step={0.1}
                  onChange={(v) => patchBlock('Position Z', (b) => { b.values.z = v; })}
                />
              </div>
            )}

            <div className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Direction</span>
              <div className="grid grid-cols-2 gap-1">
                <Button
                  size="xs"
                  variant={block.direction === 'settle-into-rest' ? 'primary' : 'secondary'}
                  onClick={() => patchBlock('Direction', (b) => { b.direction = 'settle-into-rest'; })}
                  className="h-6 text-[10px]"
                >
                  Into rest
                </Button>
                <Button
                  size="xs"
                  variant={block.direction === 'move-away-from-rest' ? 'primary' : 'secondary'}
                  onClick={() => patchBlock('Direction', (b) => { b.direction = 'move-away-from-rest'; })}
                  className="h-6 text-[10px]"
                >
                  Away from rest
                </Button>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Easing</span>
              <div className="flex items-center gap-1">
                <Select
                  ariaLabel="Easing"
                  value={easingName}
                  options={ALL_17_EASINGS}
                  onValueChange={(val) =>
                    patchBlock('Easing', (b) => {
                      b.easing = { kind: 'preset', name: val as EasingPresetName };
                    })
                  }
                  className="h-6 flex-1 text-[11px]"
                />
                {isSpring ? (
                  <SpringDialog
                    easing={block.easing}
                    onChange={(next) => patchBlock('Spring', (b) => { b.easing = next; })}
                  />
                ) : (
                  <EasingCurveDialog
                    easing={block.easing}
                    onChange={(next) => patchBlock('Easing curve', (b) => { b.easing = next; })}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
