import { Button } from '@/components/ui/Button';
import { NumberField } from '@/components/ui/NumberField';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import type { AnimatableProperty, LayerNode, Transform3D } from '@/model/project-document';

export interface TiltSectionProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onPatchTransform: (patch: Partial<Transform3D>, label?: string) => void;
  onAnimateProperty?: (prop: AnimatableProperty) => void;
}

export function TiltSection({
  layer,
  showKeyframes,
  onBeginTx,
  onEndTx,
  onPatchTransform,
  onAnimateProperty,
}: TiltSectionProps) {
  const t = layer.transform;
  const isTiltedAnim = layer.animations.some((a) => a.property === 'tilt');
  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Tilt</span>
        <div className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="xs"
                variant="ghost"
                aria-label="Reset tilt"
                onClick={() => onPatchTransform({ tiltX: 0, tiltY: 0 }, 'Reset tilt')}
                className="h-5 px-1.5 text-[10px]"
              >
                Reset
              </Button>
            </TooltipTrigger>
            <TooltipContent>Reset tilt</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="xs"
                variant="ghost"
                aria-label="Mirror tilt"
                onClick={() => onPatchTransform({ tiltX: -t.tiltX, tiltY: -t.tiltY }, 'Mirror tilt')}
                className="h-5 px-1.5 text-[10px]"
              >
                Mirror
              </Button>
            </TooltipTrigger>
            <TooltipContent>Mirror tilt</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="xs"
                variant={t.lockToPlane ? 'primary' : 'ghost'}
                aria-label="Align to plane"
                aria-pressed={t.lockToPlane}
                onClick={() => onPatchTransform({ lockToPlane: !t.lockToPlane }, 'Align to plane')}
                className="h-5 px-1.5 text-[10px]"
              >
                Plane
              </Button>
            </TooltipTrigger>
            <TooltipContent>Align to plane</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <NumberField
          prefix="X"
          unit="°"
          value={t.tiltX}
          min={-180}
          max={180}
          showKeyframe={showKeyframes}
          keyframed={isTiltedAnim}
          onToggleKeyframe={() => onAnimateProperty?.('tilt')}
          onScrubStart={() => onBeginTx('Tilt X')}
          onScrubEnd={onEndTx}
          onChange={(tiltX) => onPatchTransform({ tiltX }, 'Tilt X')}
        />
        <NumberField
          prefix="Y"
          unit="°"
          value={t.tiltY}
          min={-180}
          max={180}
          showKeyframe={showKeyframes}
          keyframed={isTiltedAnim}
          onToggleKeyframe={() => onAnimateProperty?.('tilt')}
          onScrubStart={() => onBeginTx('Tilt Y')}
          onScrubEnd={onEndTx}
          onChange={(tiltY) => onPatchTransform({ tiltY }, 'Tilt Y')}
        />
      </div>
    </div>
  );
}
