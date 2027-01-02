import type { IconName } from '@/assets/icons/registry';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import { computeAlignTransforms, computeFlipTransforms, type AlignAxis } from '@/engine/tools/selection-geometry';
import { cn } from '@/lib/cn';
import type { AnimatableProperty, LayerNode, Transform3D } from '@/model/project-document';

const ALIGN_ACTIONS: ReadonlyArray<{
  id: AlignAxis;
  label: string;
  icon: IconName;
}> = [
  { id: 'left', label: 'Align left', icon: 'align-left' },
  { id: 'center-h', label: 'Align horizontal center', icon: 'align-center-h' },
  { id: 'right', label: 'Align right', icon: 'align-right' },
  { id: 'top', label: 'Align top', icon: 'align-top' },
  { id: 'center-v', label: 'Align vertical center', icon: 'align-center-v' },
  { id: 'bottom', label: 'Align bottom', icon: 'align-bottom' },
];

export interface PositionSectionProps {
  layer: LayerNode;
  compWidth: number;
  compHeight: number;
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onPatchTransform: (patch: Partial<Transform3D>, label?: string) => void;
  onAnimateProperty?: (prop: AnimatableProperty) => void;
}

export function PositionSection({
  layer,
  compWidth,
  compHeight,
  showKeyframes,
  onBeginTx,
  onEndTx,
  onPatchTransform,
  onAnimateProperty,
}: PositionSectionProps) {
  const t = layer.transform;
  const isGroup = layer.type === 'group';
  const hasAnim = (p: AnimatableProperty) => layer.animations.some((a) => a.property === p);

  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Position</span>
        <div className="flex items-center gap-0.5">
          {ALIGN_ACTIONS.map((a) => (
            <Tooltip key={a.id}>
              <TooltipTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={a.label}
                  onClick={() => {
                    const [aligned] = computeAlignTransforms(
                      [layer],
                      a.id,
                      { width: compWidth, height: compHeight },
                      'canvas',
                    );
                    if (aligned) onPatchTransform({ x: aligned.x, y: aligned.y }, a.label);
                  }}
                  className="h-5 w-5 px-0 text-muted-foreground hover:text-foreground"
                >
                  <Icon name={a.icon} size={13} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{a.label}</TooltipContent>
            </Tooltip>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <NumberField
          prefix="X"
          value={t.x}
          showKeyframe={showKeyframes}
          keyframed={hasAnim('position')}
          onToggleKeyframe={() => onAnimateProperty?.('position')}
          onScrubStart={() => onBeginTx('Move X')}
          onScrubEnd={onEndTx}
          onChange={(x) => onPatchTransform({ x }, 'Move X')}
        />
        <NumberField
          prefix="Y"
          value={t.y}
          showKeyframe={showKeyframes}
          keyframed={hasAnim('position')}
          onToggleKeyframe={() => onAnimateProperty?.('position')}
          onScrubStart={() => onBeginTx('Move Y')}
          onScrubEnd={onEndTx}
          onChange={(y) => onPatchTransform({ y }, 'Move Y')}
        />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <NumberField
          prefix="Z"
          value={t.z}
          showKeyframe={showKeyframes}
          keyframed={hasAnim('position')}
          onToggleKeyframe={() => onAnimateProperty?.('position')}
          onScrubStart={() => onBeginTx('Move Z')}
          onScrubEnd={onEndTx}
          onChange={(z) => onPatchTransform({ z }, 'Move Z')}
        />
        <NumberField
          unit="°"
          value={t.rotation}
          showKeyframe={showKeyframes}
          keyframed={hasAnim('rotation')}
          onToggleKeyframe={() => onAnimateProperty?.('rotation')}
          onScrubStart={() => onBeginTx('Rotate')}
          onScrubEnd={onEndTx}
          onChange={(rotation) => onPatchTransform({ rotation }, 'Rotate')}
        />
      </div>

      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="xs"
                variant="secondary"
                aria-label="Rotate 90°"
                onClick={() => onPatchTransform({ rotation: (t.rotation + 90) % 360 }, 'Rotate 90°')}
              >
                90°
              </Button>
            </TooltipTrigger>
            <TooltipContent>Rotate 90°</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon-sm"
                variant="secondary"
                aria-label="Flip horizontal"
                onClick={() => {
                  const [flipped] = computeFlipTransforms([layer], 'horizontal');
                  if (flipped) {
                    onPatchTransform(
                      { tiltY: flipped.tiltY, rotation: flipped.rotation },
                      'Flip horizontal',
                    );
                  }
                }}
                className="h-6 w-6 px-0"
              >
                <Icon name="flip-h" size={12} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Flip horizontal</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon-sm"
                variant="secondary"
                aria-label="Flip vertical"
                onClick={() => {
                  const [flipped] = computeFlipTransforms([layer], 'vertical');
                  if (flipped) {
                    onPatchTransform(
                      { tiltX: flipped.tiltX, rotation: flipped.rotation },
                      'Flip vertical',
                    );
                  }
                }}
                className="h-6 w-6 px-0"
              >
                <Icon name="flip-v" size={12} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Flip vertical</TooltipContent>
          </Tooltip>
          <Button
            size="xs"
            variant={t.lockToPlane ? 'primary' : 'secondary'}
            aria-pressed={t.lockToPlane}
            onClick={() => onPatchTransform({ lockToPlane: !t.lockToPlane }, 'Toggle lock to plane')}
          >
            Plane
          </Button>
          {!isGroup ? (
            <Popover>
              <Tooltip>
                <TooltipTrigger asChild>
                  <PopoverTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant={t.pivot.x !== 0.5 || t.pivot.y !== 0.5 ? 'primary' : 'secondary'}
                      aria-label="Pivot"
                      className="h-6 w-6 px-0"
                    >
                      <Icon name="focus-group" size={12} />
                    </Button>
                  </PopoverTrigger>
                </TooltipTrigger>
                <TooltipContent>Pivot</TooltipContent>
              </Tooltip>
              <PopoverContent align="start" className="w-36 space-y-2 p-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold">Pivot</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {Math.round(t.pivot.x * 100)}%, {Math.round(t.pivot.y * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-md border border-border bg-secondary/60 p-1.5">
                  {[0, 0.5, 1].map((py) =>
                    [0, 0.5, 1].map((px) => {
                      const active = Math.abs(t.pivot.x - px) < 0.01 && Math.abs(t.pivot.y - py) < 0.01;
                      return (
                        <button
                          key={`${px}-${py}`}
                          type="button"
                          aria-label={`Pivot ${Math.round(px * 100)}% ${Math.round(py * 100)}%`}
                          onClick={() => onPatchTransform({ pivot: { x: px, y: py } }, 'Set pivot')}
                          className="flex size-6 cursor-pointer items-center justify-center rounded-xs hover:bg-primary/20"
                        >
                          <span
                            className={cn(
                              'block rounded-full',
                              active ? 'size-2 bg-primary' : 'size-1 bg-muted-foreground/50',
                            )}
                          />
                        </button>
                      );
                    }),
                  )}
                </div>
              </PopoverContent>
            </Popover>
          ) : null}
        </div>

        {!isGroup ? (
          <div className="grid grid-cols-2 gap-0.5 rounded-md bg-secondary/70 p-0.5">
            {(['flat', '3d'] as const).map((mode) => (
              <Button
                key={mode}
                size="xs"
                variant="ghost"
                aria-pressed={t.stacking === mode}
                onClick={() => onPatchTransform({ stacking: mode }, `Stacking ${mode}`)}
                className="h-5 px-2 text-[10px] uppercase"
              >
                {mode}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
