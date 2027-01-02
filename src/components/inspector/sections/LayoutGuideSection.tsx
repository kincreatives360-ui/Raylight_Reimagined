import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { createDefaultLayoutGuide } from '@/model/factories';
import type { LayerNode, LayoutGuideConfig } from '@/model/project-document';

export interface LayoutGuideSectionProps {
  layer: LayerNode;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

export function LayoutGuideSection({
  layer,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
}: LayoutGuideSectionProps) {
  const guide = layer.layoutGuide ?? createDefaultLayoutGuide(false);

  const patchGuide = (label: string, fn: (g: LayoutGuideConfig) => void) => {
    onUpdateLayer(label, (l) => {
      if (!l.layoutGuide) l.layoutGuide = createDefaultLayoutGuide(true);
      fn(l.layoutGuide);
    });
  };

  return (
    <div data-ui="inspector.layout-guide" className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Layout guide</span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={guide.enabled ? 'Remove layout guide' : 'Add layout guide'}
          onClick={() =>
            patchGuide(guide.enabled ? 'Remove layout guide' : 'Add layout guide', (g) => {
              g.enabled = !g.enabled;
            })
          }
        >
          <Icon name={guide.enabled ? 'minus' : 'plus'} size={12} />
        </Button>
      </div>

      {guide.enabled ? (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <Select
              ariaLabel="Layout guide type"
              value={guide.kind}
              options={['Grid', 'Columns', 'Rows']}
              onValueChange={(v) =>
                patchGuide('Layout guide type', (g) => {
                  g.kind = v as LayoutGuideConfig['kind'];
                })
              }
              className="h-7 text-[11px]"
            />
            <NumberField
              prefix="Size"
              unit="px"
              value={guide.size}
              min={2}
              max={256}
              onScrubStart={() => onBeginTx('Layout guide size')}
              onScrubEnd={onEndTx}
              onChange={(size) =>
                patchGuide('Layout guide size', (g) => {
                  g.size = Math.max(2, size);
                })
              }
            />
          </div>
          <ColorRow
            hex={guide.color}
            opacity={guide.opacity}
            onChangeHex={(hex) =>
              patchGuide('Layout guide color', (g) => {
                g.color = hex;
              })
            }
            onChangeOpacity={(opacity) =>
              patchGuide('Layout guide opacity', (g) => {
                g.opacity = opacity;
              })
            }
          />
        </div>
      ) : null}
    </div>
  );
}
