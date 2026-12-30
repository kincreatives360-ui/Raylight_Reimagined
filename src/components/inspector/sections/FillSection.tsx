import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import type { AnimatableProperty, LayerNode } from '@/model/project-document';

export interface FillSectionProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
  onAnimateProperty?: (prop: AnimatableProperty) => void;
}

export function FillSection({ layer, showKeyframes, onUpdateLayer, onAnimateProperty }: FillSectionProps) {
  const hasFillAnim = layer.animations.some((a) => a.property === 'appearance');
  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Fill</span>
        <Button
          data-ui="sidebar.fill.add"
          size="xs"
          variant="ghost"
          onClick={() => onUpdateLayer('Toggle fill', (l) => { l.fill.enabled = !l.fill.enabled; })}
          className="h-5 px-1.5 text-[10px]"
        >
          {layer.fill.enabled ? 'Disable' : 'Enable'}
        </Button>
      </div>

      {layer.fill.enabled ? (
        <ColorRow
          hex={layer.fill.color}
          opacity={layer.fill.opacity}
          showKeyframe={showKeyframes}
          keyframed={hasFillAnim}
          onToggleKeyframe={() => onAnimateProperty?.('appearance')}
          onChangeHex={(hex) => onUpdateLayer('Change fill color', (l) => { l.fill.color = hex; })}
          onChangeOpacity={(op) => onUpdateLayer('Change fill opacity', (l) => { l.fill.opacity = op; })}
        />
      ) : null}
    </div>
  );
}
