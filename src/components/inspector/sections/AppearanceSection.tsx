import { NumberField } from '@/components/ui/NumberField';
import { ALL_BLEND_MODES } from '@/engine/webgl/BlendModes';
import type { AnimatableProperty, BlendMode, LayerNode } from '@/model/project-document';

export interface AppearanceSectionProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
  onAnimateProperty?: (prop: AnimatableProperty) => void;
}

export function AppearanceSection({
  layer,
  showKeyframes,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
  onAnimateProperty,
}: AppearanceSectionProps) {
  const blendDisabled = Boolean(layer.deviceFrame?.enabled);
  const showRadius = layer.type !== 'group' && layer.type !== 'text';
  const hasOpacityAnim = layer.animations.some((a) => a.property === 'opacity');
  const hasRadiusAnim = layer.animations.some((a) => a.property === 'appearance');

  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Appearance</span>
        <select
          data-ui="sidebar.blend-mode.layer"
          aria-label="Layer blend mode"
          disabled={blendDisabled}
          value={layer.blendMode}
          onChange={(e) =>
            onUpdateLayer('Change blend mode', (l) => {
              l.blendMode = e.target.value as BlendMode;
            })
          }
          className="h-5 rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none disabled:opacity-45"
        >
          {ALL_BLEND_MODES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <div className={showRadius ? 'grid grid-cols-2 gap-1.5' : ''}>
        <NumberField
          prefix="Op"
          unit="%"
          value={layer.opacity}
          min={0}
          max={100}
          showKeyframe={showKeyframes}
          keyframed={hasOpacityAnim}
          onToggleKeyframe={() => onAnimateProperty?.('opacity')}
          onScrubStart={() => onBeginTx('Opacity')}
          onScrubEnd={onEndTx}
          onChange={(opacity) => onUpdateLayer('Change opacity', (l) => { l.opacity = opacity; })}
        />
        {showRadius ? (
          <NumberField
            prefix="R"
            unit="%"
            value={layer.cornerRadius}
            min={0}
            max={100}
            showKeyframe={showKeyframes}
            keyframed={hasRadiusAnim}
            onToggleKeyframe={() => onAnimateProperty?.('appearance')}
            onScrubStart={() => onBeginTx('Corner radius')}
            onScrubEnd={onEndTx}
            onChange={(r) => onUpdateLayer('Corner radius', (l) => { l.cornerRadius = r; })}
          />
        ) : null}
      </div>
    </div>
  );
}
