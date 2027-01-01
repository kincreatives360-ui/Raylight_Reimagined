import { EasingCurveDialog } from '@/components/inspector/EasingCurveDialog';
import { SpringDialog } from '@/components/inspector/SpringDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { selectEasingByName } from '@/engine/animation/easing';
import { ALL_17_EASINGS, SPRING_NAMES } from '@/components/inspector/animate-inspector-options';
import { cn } from '@/lib/cn';
import type { AnimationBlock, EasingPresetName, LayerNode } from '@/model/project-document';

interface AnimationBlockCardProps {
  block: AnimationBlock;
  layer: LayerNode;
  selected: boolean;
  onSelect: () => void;
  onUpdateLayer: (label: string, update: (layer: LayerNode) => void) => void;
  patchBlock: (label: string, update: (block: AnimationBlock) => void) => void;
}

export function AnimationBlockCard({ block, layer, selected, onSelect, onUpdateLayer, patchBlock }: AnimationBlockCardProps) {
  const easingName = block.easing.kind === 'preset'
    ? block.easing.name
    : block.easing.kind === 'bezier' ? 'Custom bezier' : 'Custom spring';
  const isSpring = block.easing.kind === 'spring-simple' || block.easing.kind === 'spring-physics' || SPRING_NAMES.has(easingName);

  return (
    <div className={cn('space-y-2 rounded-lg border p-2.5 transition-colors', selected ? 'border-primary bg-primary/10' : 'border-border bg-card/70 hover:bg-card')}>
      <div className="flex items-center justify-between">
        <button type="button" onClick={onSelect} aria-pressed={selected} className="flex cursor-pointer items-center gap-1.5 text-left font-semibold capitalize text-foreground">
          <Icon name="diamond" size={11} className="text-[var(--color-animation)]" />
          <span>{block.property === 'wiggle' && typeof block.values.target === 'string' ? `Wiggle · ${block.values.target}`
            : block.property === 'maskSweep' ? 'Mask sweep' : block.property === 'followPath' ? 'Follow path'
              : block.property === 'morphInto' ? 'Morph' : block.property === 'changeText' ? 'Change text' : block.property}</span>
        </button>
        <Button size="icon-sm" variant="ghost" aria-label={`Remove ${block.property} animation`}
          onClick={() => onUpdateLayer(`Remove ${block.property}`, (next) => { next.animations = next.animations.filter((item) => item.id !== block.id); })}>
          <Icon name="x" size={11} />
        </Button>
      </div>

      {block.property === 'position' ? <div className="grid grid-cols-3 gap-1">
        {(['x', 'y', 'z'] as const).map((axis) => <NumberField key={axis} prefix={axis.toUpperCase()} value={Number(block.values[axis] ?? 0)}
          onChange={(value) => patchBlock(`Position ${axis.toUpperCase()}`, (next) => { next.values[axis] = value; })} />)}
      </div> : null}
      {block.property === 'tilt' ? <div className="grid grid-cols-2 gap-1.5">
        {(['tiltX', 'tiltY'] as const).map((axis) => <NumberField key={axis} prefix={axis === 'tiltX' ? 'X' : 'Y'} unit="°" value={Number(block.values[axis] ?? 0)} min={-180} max={180}
          onChange={(value) => patchBlock(`Tilt ${axis === 'tiltX' ? 'X' : 'Y'}`, (next) => { next.values[axis] = value; })} />)}
      </div> : null}
      {block.property === 'rotation' ? <NumberField prefix="Angle" unit="°" value={Number(block.values.rotation ?? 0)} min={-360} max={360}
        onChange={(value) => patchBlock('Rotation', (next) => { next.values.rotation = value; })} /> : null}
      {block.property === 'scale' ? <NumberField prefix="To" unit="%" value={Number(block.values.scale ?? 100)} min={0} max={500}
        onChange={(value) => patchBlock('Scale', (next) => { next.values.scale = value; })} /> : null}
      {block.property === 'opacity' ? <NumberField prefix="To" unit="%" value={Number(block.values.opacity ?? 100)} min={0} max={100}
        onChange={(value) => patchBlock('Opacity', (next) => { next.values.opacity = value; })} /> : null}
      {block.property === 'size' ? <div className="grid grid-cols-2 gap-1.5">
        {(['width', 'height'] as const).map((axis) => <NumberField key={axis} prefix={axis === 'width' ? 'W' : 'H'} value={Number(block.values[axis] ?? layer.transform[axis])} min={1}
          onChange={(value) => patchBlock(`Size ${axis === 'width' ? 'W' : 'H'}`, (next) => { next.values[axis] = value; })} />)}
      </div> : null}
      {block.property === 'followPath' ? <div className="grid grid-cols-2 gap-1.5">
        <NumberField prefix="Radius X" value={Number(block.values.radiusX ?? 160)} min={0} onChange={(value) => patchBlock('Path radius X', (next) => { next.values.radiusX = value; })} />
        <NumberField prefix="Radius Y" value={Number(block.values.radiusY ?? 80)} min={0} onChange={(value) => patchBlock('Path radius Y', (next) => { next.values.radiusY = value; })} />
      </div> : null}
      {block.property === 'morphInto' ? <div className="grid grid-cols-2 gap-1.5">
        <NumberField prefix="Corner" value={Number(block.values.targetCornerRadius ?? 100)} min={0} onChange={(value) => patchBlock('Morph corner radius', (next) => { next.values.targetCornerRadius = value; })} />
        <NumberField prefix="Duration" unit="s" value={Number(block.values.duration ?? block.duration)} min={0.01} step={0.1} onChange={(value) => patchBlock('Morph duration', (next) => { next.values.duration = value; })} />
      </div> : null}
      {block.property === 'maskSweep' ? <div className="grid grid-cols-2 gap-1.5">
        <NumberField prefix="Angle" unit="°" value={Number(block.values.angle ?? 0)} min={-360} max={360} onChange={(value) => patchBlock('Mask sweep angle', (next) => { next.values.angle = value; })} />
        <NumberField prefix="Feather" unit="%" value={Number(block.values.feather ?? 0)} min={0} max={100} onChange={(value) => patchBlock('Mask sweep feather', (next) => { next.values.feather = value; })} />
      </div> : null}
      {block.property === 'text' ? <div className="grid grid-cols-2 gap-1.5">
        <NumberField prefix="Font size" unit="px" value={Number(block.values.fontSize ?? layer.typography?.fontSize ?? 86)} min={1} onChange={(value) => patchBlock('Text font size', (next) => { next.values.fontSize = value; })} />
        <NumberField prefix="Tracking" unit="px" value={Number(block.values.letterSpacing ?? 0)} min={-20} max={100} onChange={(value) => patchBlock('Text tracking', (next) => { next.values.letterSpacing = value; })} />
      </div> : null}
      {block.property === 'wiggle' ? <div className="space-y-1.5">
        {layer.type !== 'effects' ? <Select ariaLabel="Wiggle target" value={String(block.values.target ?? 'Position')} options={['Position', 'Rotation', 'Scale', 'Opacity']}
          onValueChange={(value) => patchBlock('Wiggle target', (next) => { next.values.target = value; })} className="h-6 text-[11px]" /> : null}
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField prefix="Amt" value={Number(block.values.amount ?? 21)} min={0} max={500} onChange={(value) => patchBlock('Wiggle amount', (next) => { next.values.amount = value; })} />
          <NumberField prefix="Hz" value={Number(block.values.hz ?? 2)} min={0.1} max={30} step={0.1} onChange={(value) => patchBlock('Wiggle speed', (next) => { next.values.hz = value; })} />
        </div>
      </div> : null}
      {block.property === 'shimmer' ? <NumberField prefix="Int" unit="%" value={Number(block.values.intensity ?? 100)} min={0} max={300}
        onChange={(value) => patchBlock('Shimmer intensity', (next) => { next.values.intensity = value; })} /> : null}
      {block.property === 'emphasis' ? <div className="grid grid-cols-2 gap-1.5">
        <Select ariaLabel="Emphasis style" value={String(block.values.style ?? 'Shake')} options={['Shake', 'Pulse', 'Bounce', 'Flash']}
          onValueChange={(value) => patchBlock('Emphasis style', (next) => { next.values.style = value; })} className="h-6 text-[11px]" />
        <NumberField prefix="Str" unit="%" value={Number(block.values.strength ?? 100)} min={0} max={300} onChange={(value) => patchBlock('Emphasis strength', (next) => { next.values.strength = value; })} />
      </div> : null}
      {block.property === 'counter' ? <div className="grid grid-cols-2 gap-1.5">
        <NumberField prefix="From" value={Number(block.values.from ?? 0)} onChange={(value) => patchBlock('Counter from', (next) => { next.values.from = value; })} />
        <NumberField prefix="To" value={Number(block.values.to ?? 100)} onChange={(value) => patchBlock('Counter to', (next) => { next.values.to = value; })} />
      </div> : null}
      {block.property === 'changeText' ? <Input placeholder="Change to…" value={String(block.values.text ?? '')}
        onChange={(event) => patchBlock('Change text', (next) => { next.values.text = event.target.value; })} /> : null}

      {block.property !== 'wiggle' ? <div className="space-y-1">
        <span className="text-[10px] text-muted-foreground">Direction &amp; mode</span>
        <div className="grid grid-cols-2 gap-1">
          <Button size="xs" variant={block.direction === 'settle-into-rest' ? 'primary' : 'secondary'} onClick={() => patchBlock('Direction', (next) => { next.direction = 'settle-into-rest'; })} className="h-6 text-[10px]">Into rest</Button>
          <Button size="xs" variant={block.direction === 'move-away-from-rest' ? 'primary' : 'secondary'} onClick={() => patchBlock('Direction', (next) => { next.direction = 'move-away-from-rest'; })} className="h-6 text-[10px]">Away</Button>
        </div>
        {['position', 'tilt', 'rotation', 'scale', 'size'].includes(block.property) ? <div className="grid grid-cols-2 gap-1">
          <Button size="xs" variant={block.mode === 'relative' ? 'primary' : 'secondary'} onClick={() => patchBlock('Mode', (next) => { next.mode = 'relative'; })} className="h-6 text-[10px]">Relative</Button>
          <Button size="xs" variant={block.mode === 'pinned' ? 'primary' : 'secondary'} onClick={() => patchBlock('Mode', (next) => { next.mode = 'pinned'; })} className="h-6 text-[10px]">Pinned</Button>
        </div> : null}
      </div> : null}

      {block.property !== 'wiggle' ? <div className="space-y-1">
        <span className="text-[10px] text-muted-foreground">Easing</span>
        <div className="flex items-center gap-1">
          <Select ariaLabel={`${block.property} easing`} value={easingName} options={ALL_17_EASINGS}
            onValueChange={(ease) => patchBlock('Easing', (next) => { next.easing = selectEasingByName(ease as EasingPresetName); })} className="h-6 flex-1 text-[11px]" />
          {isSpring ? <SpringDialog easing={block.easing} onChange={(value) => patchBlock('Spring', (next) => { next.easing = value; })} />
            : <EasingCurveDialog easing={block.easing} onChange={(value) => patchBlock('Easing curve', (next) => { next.easing = value; })} />}
        </div>
      </div> : null}
    </div>
  );
}
