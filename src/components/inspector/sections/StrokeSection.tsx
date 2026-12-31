import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import type { LayerNode, StrokeConfig } from '@/model/project-document';

export interface StrokeSectionProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

export function StrokeSection({ layer, showKeyframes, onBeginTx, onEndTx, onUpdateLayer }: StrokeSectionProps) {
  const s = layer.stroke;
  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Stroke</span>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => onUpdateLayer('Toggle stroke', (l) => { l.stroke.enabled = !l.stroke.enabled; })}
          className="h-5 px-1.5 text-[10px]"
        >
          {s.enabled ? 'Disable' : 'Enable'}
        </Button>
      </div>

      {s.enabled ? (
        <div className="space-y-1.5">
          <ColorRow
            hex={s.color}
            opacity={s.opacity}
            showKeyframe={showKeyframes}
            onChangeHex={(color) => onUpdateLayer('Stroke color', (l) => { l.stroke.color = color; })}
            onChangeOpacity={(opacity) => onUpdateLayer('Stroke opacity', (l) => { l.stroke.opacity = opacity; })}
          />
          <div className="grid grid-cols-2 gap-1.5">
            <Select
              ariaLabel="Stroke alignment"
              value={s.alignment}
              options={['Inside', 'Center', 'Outside']}
              onValueChange={(val) =>
                onUpdateLayer('Stroke alignment', (l) => {
                  l.stroke.alignment = val as StrokeConfig['alignment'];
                })
              }
              className="h-6"
            />
            <NumberField
              unit="px"
              value={s.width}
              min={0}
              max={100}
              step={0.2}
              showKeyframe={showKeyframes}
              onScrubStart={() => onBeginTx('Stroke width')}
              onScrubEnd={onEndTx}
              onChange={(width) => onUpdateLayer('Stroke width', (l) => { l.stroke.width = width; })}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
