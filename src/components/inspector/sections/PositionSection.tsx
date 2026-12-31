import type { IconName } from '@/assets/icons/registry';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import type { AnimatableProperty, LayerNode, Transform3D } from '@/model/project-document';

const ALIGN_ACTIONS: ReadonlyArray<{
  id: 'L' | 'C' | 'R' | 'T' | 'M' | 'B';
  label: string;
  icon: IconName;
}> = [
  { id: 'L', label: 'Align left', icon: 'align-left' },
  { id: 'C', label: 'Align horizontal center', icon: 'align-center-h' },
  { id: 'R', label: 'Align right', icon: 'align-right' },
  { id: 'T', label: 'Align top', icon: 'align-top' },
  { id: 'M', label: 'Align vertical center', icon: 'align-center-v' },
  { id: 'B', label: 'Align bottom', icon: 'align-bottom' },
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
                    const scale = (t.scale ?? 100) / 100;
                    const halfW = (t.width * scale) / 2;
                    const halfH = (t.height * scale) / 2;
                    const halfCompW = compWidth / 2;
                    const halfCompH = compHeight / 2;
                    if (a.id === 'L') onPatchTransform({ x: Math.round(-halfCompW + halfW) }, 'Align left');
                    else if (a.id === 'C') onPatchTransform({ x: 0 }, 'Align center X');
                    else if (a.id === 'R') onPatchTransform({ x: Math.round(halfCompW - halfW) }, 'Align right');
                    else if (a.id === 'T') onPatchTransform({ y: Math.round(-halfCompH + halfH) }, 'Align top');
                    else if (a.id === 'M') onPatchTransform({ y: 0 }, 'Align middle Y');
                    else if (a.id === 'B') onPatchTransform({ y: Math.round(halfCompH - halfH) }, 'Align bottom');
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
          <Button
            size="xs"
            variant="secondary"
            aria-label="Rotate 90°"
            onClick={() => onPatchTransform({ rotation: (t.rotation + 90) % 360 }, 'Rotate 90°')}
          >
            90°
          </Button>
          <Button
            size="xs"
            variant={t.lockToPlane ? 'primary' : 'secondary'}
            aria-pressed={t.lockToPlane}
            onClick={() => onPatchTransform({ lockToPlane: !t.lockToPlane }, 'Toggle lock to plane')}
          >
            Plane
          </Button>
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
