import { Button } from '@/components/ui/Button';
import { NumberField } from '@/components/ui/NumberField';
import type { LayerNode } from '@/model/project-document';

export interface MaskSectionProps {
  layer: LayerNode;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

export function MaskSection({ layer, onBeginTx, onEndTx, onUpdateLayer }: MaskSectionProps) {
  const m = layer.mask;
  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Mask</span>
        <Button
          size="xs"
          variant="ghost"
          onClick={() => onUpdateLayer('Toggle mask', (l) => { l.mask.enabled = !l.mask.enabled; })}
          className="h-5 px-1.5 text-[10px]"
        >
          {m.enabled ? 'Disable' : 'Enable'}
        </Button>
      </div>

      {m.enabled ? (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <Button
              size="xs"
              variant={m.shape === 'rectangle' ? 'primary' : 'secondary'}
              onClick={() => onUpdateLayer('Mask rectangle', (l) => { l.mask.shape = 'rectangle'; })}
              className="flex-1"
            >
              Rect
            </Button>
            <Button
              size="xs"
              variant={m.shape === 'ellipse' ? 'primary' : 'secondary'}
              onClick={() => onUpdateLayer('Mask ellipse', (l) => { l.mask.shape = 'ellipse'; })}
              className="flex-1"
            >
              Ellipse
            </Button>
            <Button
              size="xs"
              variant={m.invert ? 'primary' : 'secondary'}
              onClick={() => onUpdateLayer('Invert mask', (l) => { l.mask.invert = !l.mask.invert; })}
            >
              Invert
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-1">
            <NumberField
              prefix="F"
              unit="px"
              value={m.feather}
              min={0}
              max={200}
              onScrubStart={() => onBeginTx('Mask feather')}
              onScrubEnd={onEndTx}
              onChange={(feather) => onUpdateLayer('Mask feather', (l) => { l.mask.feather = feather; })}
            />
            <NumberField
              prefix="O"
              unit="%"
              value={m.opacity}
              min={0}
              max={100}
              onScrubStart={() => onBeginTx('Mask opacity')}
              onScrubEnd={onEndTx}
              onChange={(opacity) => onUpdateLayer('Mask opacity', (l) => { l.mask.opacity = opacity; })}
            />
            <NumberField
              prefix="G"
              unit="px"
              value={m.grow}
              min={-100}
              max={100}
              onScrubStart={() => onBeginTx('Mask grow')}
              onScrubEnd={onEndTx}
              onChange={(grow) => onUpdateLayer('Mask grow', (l) => { l.mask.grow = grow; })}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
