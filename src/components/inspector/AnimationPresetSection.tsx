import { EasingCurveDialog } from '@/components/inspector/EasingCurveDialog';
import { SpringDialog } from '@/components/inspector/SpringDialog';
import { Button } from '@/components/ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/cn';
import { selectEasingByName } from '@/engine/animation/easing';
import type { EasingPresetName, LayerNode, PresetAnimation } from '@/model/project-document';
import { ALL_17_EASINGS, SLIDE_DIRECTIONS, SPRING_NAMES } from '@/components/inspector/animate-inspector-options';

export interface AnimationPresetSectionProps {
  layer: LayerNode;
  slot: 'entrance' | 'exit';
  title: string;
  options: PresetAnimation['preset'][];
  onUpdateLayer: (label: string, update: (layer: LayerNode) => void) => void;
}

export function AnimationPresetSection({ layer, slot, title, options, onUpdateLayer }: AnimationPresetSectionProps) {
  const preset = layer[slot];
  const easingName = preset
    ? preset.easing.kind === 'preset'
      ? preset.easing.name
      : preset.easing.kind === 'bezier' ? 'Custom bezier' : 'Custom spring'
    : 'Ease out';
  const isSpring = Boolean(preset && (
    preset.easing.kind === 'spring-simple' || preset.easing.kind === 'spring-physics' || SPRING_NAMES.has(easingName)
  ));

  return (
    <div className="space-y-1.5 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">{title}</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-ui={slot === 'entrance' ? 'sidebar.presets.add.in' : 'sidebar.presets.add.out'} size="icon-sm" variant="ghost" aria-label={slot === 'entrance' ? 'Add entrance style' : 'Add exit style'}>
              <Icon name="plus" size={12} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            {options.map((name) => (
              <DropdownMenuItem key={name} onSelect={() => onUpdateLayer(`Set ${title} ${name}`, (next) => {
                next[slot] = {
                  preset: name,
                  duration: name === 'Rack Focus' ? 0.7 : name === 'Typewriter' || name === 'Focus' || name === 'Blur' ? 0.6 : 0.5,
                  delay: slot === 'entrance' ? 0 : undefined,
                  direction: name === 'Slide' || name === 'Wipe' ? 'Slide up' : undefined,
                  distance: name === 'Slide' || name === 'Float' ? 1 : undefined,
                  scale: name === 'Scale' || name === 'Focus' ? 92 : undefined,
                  speed: name === 'Typewriter' ? 55 : undefined,
                  enabled: true,
                  easing: { kind: 'preset', name: slot === 'entrance' ? 'Ease out' : 'Ease in' },
                };
              })}>{name}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {preset ? (
        <div className="flex h-7 items-center justify-between rounded-md border border-border bg-card px-2">
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" className={cn('flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-[11px] font-medium hover:text-primary', preset.enabled === false && 'opacity-45 line-through')}>
                <span className="truncate">{preset.preset}</span>
                <span className="font-mono text-[10px] text-muted-foreground">{Math.round(preset.duration * 1000)}ms</span>
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-60 space-y-2.5 p-3 text-xs">
              <div className="font-semibold text-foreground">{title}: {preset.preset}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <NumberField prefix="Dur" unit="ms" value={Math.round(preset.duration * 1000)} min={100} max={5000} step={50}
                  onChange={(ms) => onUpdateLayer(`${slot} duration`, (next) => { if (next[slot]) next[slot]!.duration = Math.max(0.1, ms / 1000); })} />
                {slot === 'entrance' ? <NumberField prefix="Delay" unit="ms" value={Math.round((preset.delay ?? 0) * 1000)} min={0} max={5000} step={50}
                  onChange={(ms) => onUpdateLayer('Entrance delay', (next) => { if (next.entrance) next.entrance.delay = Math.max(0, ms / 1000); })} /> : null}
              </div>
              {preset.preset === 'Slide' ? (
                <div className="space-y-1"><span className="text-[10px] text-muted-foreground">Direction</span>
                  <Select ariaLabel={`${slot} direction`} value={preset.direction ?? 'Slide up'} options={SLIDE_DIRECTIONS}
                    onValueChange={(direction) => onUpdateLayer(`${slot} direction`, (next) => { if (next[slot]) next[slot]!.direction = direction as PresetAnimation['direction']; })} className="h-6 text-[11px]" />
                </div>
              ) : null}
              {preset.preset === 'Slide' || preset.preset === 'Float' ? <NumberField prefix="Distance" value={preset.distance ?? 1} min={0.1} max={10} step={0.1}
                onChange={(distance) => onUpdateLayer(`${slot} distance`, (next) => { if (next[slot]) next[slot]!.distance = distance; })} /> : null}
              {preset.preset === 'Scale' || preset.preset === 'Focus' ? <NumberField prefix="Scale" unit="%" value={preset.scale ?? 92} min={0} max={200}
                onChange={(scale) => onUpdateLayer(`${slot} scale`, (next) => { if (next[slot]) next[slot]!.scale = scale; })} /> : null}
              {preset.preset === 'Typewriter' ? <NumberField prefix="Speed" unit="ms" value={preset.speed ?? 55} min={10} max={300}
                onChange={(speed) => onUpdateLayer('Typewriter speed', (next) => { if (next[slot]) next[slot]!.speed = speed; })} /> : null}
              <div className="space-y-1"><span className="text-[10px] text-muted-foreground">Easing</span>
                <div className="flex items-center gap-1">
                  <Select ariaLabel={`${slot} easing`} value={easingName} options={ALL_17_EASINGS}
                    onValueChange={(ease) => onUpdateLayer(`${slot} easing`, (next) => { if (next[slot]) next[slot]!.easing = selectEasingByName(ease as EasingPresetName); })} className="h-6 flex-1 text-[11px]" />
                  {isSpring ? <SpringDialog easing={preset.easing} onChange={(value) => onUpdateLayer(`${slot} spring`, (next) => { if (next[slot]) next[slot]!.easing = value; })} />
                    : <EasingCurveDialog easing={preset.easing} onChange={(value) => onUpdateLayer(`${slot} easing curve`, (next) => { if (next[slot]) next[slot]!.easing = value; })} />}
                </div>
              </div>
            </PopoverContent>
          </Popover>
          <div className="flex items-center gap-0.5">
            <Button size="icon-sm" variant="ghost" aria-label={preset.enabled === false ? `Show ${preset.preset}` : `Hide ${preset.preset}`}
              onClick={() => onUpdateLayer(`Toggle ${slot}`, (next) => { if (next[slot]) next[slot]!.enabled = next[slot]!.enabled === false; })}>
              <Icon name={preset.enabled === false ? 'eye-off' : 'eye'} size={11} />
            </Button>
            <Button size="icon-sm" variant="ghost" aria-label={`Remove ${preset.preset}`} onClick={() => onUpdateLayer(`Remove ${slot}`, (next) => { next[slot] = null; })}>
              <Icon name="x" size={11} />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
