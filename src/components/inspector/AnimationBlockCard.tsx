import { EasingCurveDialog } from '@/components/inspector/EasingCurveDialog';
import { SpringDialog } from '@/components/inspector/SpringDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { selectEasingByName } from '@/engine/animation/easing';
import { listGuideLayers } from '@/engine/animation/follow-path';
import { findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import { ALL_17_EASINGS, SPRING_NAMES } from '@/components/inspector/animate-inspector-options';
import { cn } from '@/lib/cn';
import type { AnimationBlock, EasingPresetName, LayerNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

interface AnimationBlockCardProps {
  block: AnimationBlock;
  layer: LayerNode;
  selected: boolean;
  onSelect: () => void;
  onUpdateLayer: (label: string, update: (layer: LayerNode) => void) => void;
  patchBlock: (label: string, update: (block: AnimationBlock) => void) => void;
}

const STAGGER_ORDERS = [
  'In order',
  'Reverse order',
  'From center',
  'From edges',
  'Left to right',
  'Top to bottom',
  'Random',
] as const;

export function AnimationBlockCard({ block, layer, selected, onSelect, onUpdateLayer, patchBlock }: AnimationBlockCardProps) {
  const comps = useDocumentStore((s) => s.document.canvas.comps);
  const activeCompId = useEditorUIStore((s) => s.activeCompId);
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

      <div className="grid grid-cols-2 gap-1.5">
        <NumberField
          prefix="Start"
          unit="s"
          value={block.startTime}
          min={0}
          step={0.1}
          onChange={(value) => patchBlock('Animation start', (next) => { next.startTime = Math.max(0, value); })}
        />
        <NumberField
          prefix="Dur"
          unit="s"
          value={block.duration}
          min={0.05}
          step={0.1}
          onChange={(value) => patchBlock('Animation duration', (next) => { next.duration = Math.max(0.05, value); })}
        />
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
      {block.property === 'followPath' ? (() => {
        const comp = comps.find((c) => c.id === activeCompId) ?? comps[0];
        const shot = comp ? findActiveShot(comp, usePlaybackStore.getState().currentTime) : null;
        const guides = shot ? listGuideLayers(shot.layers, layer.id) : [];
        const guideRef = String(block.values.guideId ?? block.values.guide ?? '');
        const selectedGuide = guides.find((g) => g.id === guideRef || g.name === guideRef) ?? guides[0];
        const guideNames = guides.length > 0 ? guides.map((g) => g.name) : ['None'];
        const rotateOn = Boolean(block.values.rotateAlongPath);

        return (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-muted-foreground">Guide</span>
              <Select
                dataUi="sidebar.follow-path.guide"
                ariaLabel="Follow path guide"
                value={selectedGuide?.name ?? 'None'}
                options={guideNames}
                onValueChange={(name) => {
                  const match = guides.find((g) => g.name === name);
                  if (match) patchBlock('Follow path guide', (next) => { next.values.guideId = match.id; });
                }}
                align="end"
                className="h-6 w-32 text-[11px]"
              />
            </div>
            <div className="flex items-center gap-1">
              <NumberField
                prefix="Start"
                unit="%"
                value={Number(block.values.start ?? 0)}
                min={0}
                max={100}
                onChange={(value) => patchBlock('Follow path start', (next) => { next.values.start = value; })}
              />
              <NumberField
                prefix="End"
                unit="%"
                value={Number(block.values.end ?? 100)}
                min={0}
                max={500}
                onChange={(value) => patchBlock('Follow path end', (next) => { next.values.end = value; })}
              />
              <Button
                size="icon-sm"
                variant={rotateOn ? 'secondary' : 'ghost'}
                aria-label="Rotate along path"
                aria-pressed={rotateOn}
                title="Rotate along path"
                onClick={() => patchBlock('Rotate along path', (next) => { next.values.rotateAlongPath = rotateOn ? 0 : 1; })}
              >
                <Icon name="arrow" size={11} />
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-muted-foreground">Ride</span>
              <Select
                ariaLabel="Follow path ride"
                value={String(block.values.ride ?? 'On the path')}
                options={['On the path', 'From where it is']}
                onValueChange={(value) => patchBlock('Follow path ride', (next) => { next.values.ride = value; })}
                align="end"
                className="h-6 w-32 text-[11px]"
              />
            </div>
          </div>
        );
      })() : null}
      {block.property === 'arrange' ? (() => {
        const fromType = layer.cloner?.arrange.type === 'Columns' ? 'Grid' : (layer.cloner?.arrange.type ?? 'Grid');
        const toType = String(block.values.toType ?? fromType);
        const staggerOrder = String(block.values.staggerOrder ?? 'In order');
        const activeEff = layer.cloner?.effectors.find((e) => e.enabled);
        return (
          <div className="space-y-2">
            {/* Live Changes summary matching raylight.app */}
            <div className="space-y-0.5 rounded-md bg-secondary/45 px-2 py-1.5 text-[10px]">
              <div className="text-muted-foreground">Changes</div>
              <div className="flex items-center justify-between text-foreground">
                <span className="text-muted-foreground">Type</span>
                <span className="font-medium">{fromType} → {toType}</span>
              </div>
              {activeEff ? (
                <div className="flex items-center justify-between text-foreground">
                  <span className="text-muted-foreground">{activeEff.type}</span>
                  <span className="font-mono text-[10px]">
                    {activeEff.type === 'Scatter'
                      ? `${activeEff.scatter ?? 0} / Z ${activeEff.z ?? 0} / ${activeEff.rotation ?? 0}°`
                      : 'Active'}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <Select
                ariaLabel="Arrange target type"
                value={toType}
                options={['Grid', 'Circle', 'Sphere', 'Path']}
                onValueChange={(value) => patchBlock('Arrange type', (next) => { next.values.toType = value; })}
                className="h-6 text-[11px]"
              />
              <NumberField
                prefix="×"
                value={Number(block.values.count ?? layer.cloner?.arrange.count ?? 12)}
                min={1}
                max={200}
                onChange={(value) => patchBlock('Arrange count', (next) => { next.values.count = Math.max(1, Math.round(value)); })}
              />
            </div>

            <div className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Stagger</span>
              <div className="grid grid-cols-2 gap-1.5">
                <NumberField
                  prefix="%"
                  value={Number(block.values.stagger ?? 0)}
                  min={0}
                  max={100}
                  onChange={(value) => patchBlock('Arrange stagger', (next) => { next.values.stagger = value; })}
                />
                <Select
                  ariaLabel="Arrange stagger order"
                  value={staggerOrder}
                  options={STAGGER_ORDERS}
                  onValueChange={(value) => patchBlock('Arrange stagger order', (next) => { next.values.staggerOrder = value; })}
                  className="h-6 text-[11px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <NumberField prefix="Gap X" value={Number(block.values.spacingX ?? layer.cloner?.arrange.spacingX ?? 140)} onChange={(value) => patchBlock('Arrange spacing X', (next) => { next.values.spacingX = value; })} />
              <NumberField prefix="Gap Y" value={Number(block.values.spacingY ?? layer.cloner?.arrange.spacingY ?? 140)} onChange={(value) => patchBlock('Arrange spacing Y', (next) => { next.values.spacingY = value; })} />
            </div>
            <div className="grid grid-cols-3 gap-1">
              <NumberField prefix="R" value={Number(block.values.radius ?? layer.cloner?.arrange.radius ?? 220)} min={0} onChange={(value) => patchBlock('Arrange radius', (next) => { next.values.radius = value; })} />
              <NumberField prefix="Spr" unit="%" value={Number(block.values.spread ?? layer.cloner?.arrange.spread ?? 100)} min={0} max={100} onChange={(value) => patchBlock('Arrange spread', (next) => { next.values.spread = value; })} />
              <NumberField prefix="Sld" unit="%" value={Number(block.values.slide ?? layer.cloner?.arrange.slide ?? 0)} min={-200} max={200} onChange={(value) => patchBlock('Arrange slide', (next) => { next.values.slide = value; })} />
            </div>
          </div>
        );
      })() : null}
      {block.property === 'effectors' ? <div className="space-y-1.5">
        <NumberField
          prefix="Mix"
          unit="%"
          value={Number(block.values.mix ?? 0)}
          min={0}
          max={200}
          onChange={(value) => patchBlock('Effectors mix', (next) => { next.values.mix = value; })}
        />
      </div> : null}
      {block.property === 'sweep' ? <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField prefix="Ang" unit="°" value={Number(block.values.angle ?? 0)} min={-360} max={360} onChange={(value) => patchBlock('Sweep angle', (next) => { next.values.angle = value; })} />
          <NumberField prefix="Edge" unit="%" value={Number(block.values.edge ?? 60)} min={1} max={100} onChange={(value) => patchBlock('Sweep edge', (next) => { next.values.edge = value; })} />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField prefix="Size" unit="%" value={Number(block.values.scale ?? 0)} min={0} max={300} onChange={(value) => patchBlock('Sweep size', (next) => { next.values.scale = value; })} />
          <NumberField prefix="Op" unit="%" value={Number(block.values.opacity ?? 0)} min={0} max={100} onChange={(value) => patchBlock('Sweep opacity', (next) => { next.values.opacity = value; })} />
        </div>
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
        <span className="text-[10px] text-muted-foreground">{block.property === 'arrange' ? 'Direction' : 'Direction & mode'}</span>
        <div className="grid grid-cols-2 gap-1">
          <Button size="xs" variant={block.direction === 'settle-into-rest' ? 'primary' : 'secondary'} aria-label="Settle into rest" onClick={() => patchBlock('Direction', (next) => { next.direction = 'settle-into-rest'; })} className="h-6 text-[10px]">
            {block.property === 'arrange' ? '←' : 'Into rest'}
          </Button>
          <Button size="xs" variant={block.direction === 'move-away-from-rest' ? 'primary' : 'secondary'} aria-label="Move away from rest" onClick={() => patchBlock('Direction', (next) => { next.direction = 'move-away-from-rest'; })} className="h-6 text-[10px]">
            {block.property === 'arrange' ? '→' : 'Away'}
          </Button>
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
