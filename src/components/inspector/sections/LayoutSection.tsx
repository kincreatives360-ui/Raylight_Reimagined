import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import type { AnimatableProperty, LayerNode, Transform3D } from '@/model/project-document';

export interface LayoutSectionProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onPatchTransform: (patch: Partial<Transform3D>, label?: string) => void;
  onAnimateProperty?: (prop: AnimatableProperty) => void;
}

export function LayoutSection({
  layer,
  showKeyframes,
  onBeginTx,
  onEndTx,
  onPatchTransform,
  onAnimateProperty,
}: LayoutSectionProps) {
  const t = layer.transform;
  const isScaledAnim = layer.animations.some((a) => a.property === 'scale');
  const hasDepth =
    layer.type === 'rectangle' ||
    layer.type === 'ellipse' ||
    layer.type === 'polygon' ||
    layer.type === 'text';

  if (layer.type === 'group') {
    return (
      <div className="space-y-2 border-b border-border pb-3">
        <span className="text-[11px] font-semibold text-foreground">Scale</span>
        <NumberField
          prefix="S"
          unit="%"
          value={t.scale}
          min={1}
          max={1000}
          showKeyframe={showKeyframes}
          keyframed={isScaledAnim}
          onToggleKeyframe={() => onAnimateProperty?.('scale')}
          onScrubStart={() => onBeginTx('Scale group')}
          onScrubEnd={onEndTx}
          onChange={(scale) => onPatchTransform({ scale }, 'Scale group')}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Layout</span>
        <Button
          size="icon-sm"
          variant={t.aspectLocked ? 'primary' : 'ghost'}
          aria-label="Lock aspect ratio"
          aria-pressed={t.aspectLocked}
          onClick={() => onPatchTransform({ aspectLocked: !t.aspectLocked }, 'Toggle aspect lock')}
        >
          <Icon name="link" size={12} />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <NumberField
          prefix="W"
          value={t.width}
          min={4}
          max={8000}
          onScrubStart={() => onBeginTx('Resize W')}
          onScrubEnd={onEndTx}
          onChange={(width) => {
            if (t.aspectLocked && t.width > 0) {
              const ratio = t.height / t.width;
              onPatchTransform({ width, height: Math.max(4, Math.round(width * ratio)) }, 'Resize W');
            } else {
              onPatchTransform({ width }, 'Resize W');
            }
          }}
        />
        <NumberField
          prefix="H"
          value={t.height}
          min={4}
          max={8000}
          onScrubStart={() => onBeginTx('Resize H')}
          onScrubEnd={onEndTx}
          onChange={(height) => {
            if (t.aspectLocked && t.height > 0) {
              const ratio = t.width / t.height;
              onPatchTransform({ height, width: Math.max(4, Math.round(height * ratio)) }, 'Resize H');
            } else {
              onPatchTransform({ height }, 'Resize H');
            }
          }}
        />
      </div>

      {hasDepth ? (
        <NumberField
          prefix="D"
          value={t.depth}
          min={0}
          max={500}
          onScrubStart={() => onBeginTx('Extrude depth')}
          onScrubEnd={onEndTx}
          onChange={(depth) => onPatchTransform({ depth }, 'Extrude depth')}
        />
      ) : null}
    </div>
  );
}
