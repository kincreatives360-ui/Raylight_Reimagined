import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import type { AutoLayoutAlignSelf, AutoLayoutChildConfig, LayerNode } from '@/model/project-document';

export interface AutoLayoutChildSectionProps {
  layer: LayerNode;
  parentLayer?: LayerNode | null;
  onBeginTx?: (label: string) => void;
  onEndTx?: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

const ALIGN_SELF_OPTIONS: Array<{ value: AutoLayoutAlignSelf; label: string }> = [
  { value: 'auto', label: 'Auto (inherit)' },
  { value: 'start', label: 'Start' },
  { value: 'center', label: 'Center' },
  { value: 'end', label: 'End' },
  { value: 'stretch', label: 'Stretch' },
];

export function AutoLayoutChildSection({
  layer,
  parentLayer = null,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
}: AutoLayoutChildSectionProps) {
  const cfg: AutoLayoutChildConfig = layer.autoLayoutChild ?? { placement: 'flow' };
  const placement = cfg.placement;
  const isParentGrid = parentLayer?.autoLayout?.direction === 'grid';

  const patchChild = (label: string, next: Partial<AutoLayoutChildConfig>) => {
    onUpdateLayer(label, (l) => {
      l.autoLayoutChild = { ...(l.autoLayoutChild ?? { placement: 'flow' }), ...next };
    });
  };

  return (
    <div data-ui="inspector.auto-layout-child" className="space-y-2 border-b border-border pb-3">
      <span className="text-[11px] font-semibold text-foreground">Auto layout child</span>
      <div className="space-y-1">
        <span className="text-[10px] text-muted-foreground">Placement</span>
        <Select
          ariaLabel="Auto layout placement"
          value={placement === 'ignore' ? 'Ignore layout' : 'Flow with layout'}
          options={['Flow with layout', 'Ignore layout']}
          onValueChange={(val) =>
            patchChild('Change auto layout placement', {
              placement: val === 'Ignore layout' ? 'ignore' : 'flow',
            })
          }
          className="h-6 w-full text-[11px]"
        />
      </div>

      {placement === 'flow' ? (
        <>
          <div className="space-y-1">
            <span className="text-[10px] text-muted-foreground">Align self</span>
            <Select
              ariaLabel="Align self"
              value={cfg.alignSelf ?? 'auto'}
              options={ALIGN_SELF_OPTIONS}
              onValueChange={(val) =>
                patchChild('Change align self', { alignSelf: val as AutoLayoutAlignSelf })
              }
              className="h-6 w-full text-[11px]"
            />
          </div>

          {isParentGrid ? (
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="Col"
                ariaLabel="Grid column span"
                value={cfg.colSpan ?? 1}
                min={1}
                max={parentLayer?.autoLayout?.grid?.columns ?? 24}
                step={1}
                onScrubStart={() => onBeginTx?.('Grid column span')}
                onScrubEnd={onEndTx}
                onChange={(v) => patchChild('Grid column span', { colSpan: Math.max(1, Math.round(v)) })}
              />
              <NumberField
                prefix="Row"
                ariaLabel="Grid row span"
                value={cfg.rowSpan ?? 1}
                min={1}
                max={24}
                step={1}
                onScrubStart={() => onBeginTx?.('Grid row span')}
                onScrubEnd={onEndTx}
                onChange={(v) => patchChild('Grid row span', { rowSpan: Math.max(1, Math.round(v)) })}
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="Grow"
                ariaLabel="Flex grow weight"
                value={cfg.grow ?? 1}
                min={0}
                max={20}
                step={0.5}
                onScrubStart={() => onBeginTx?.('Flex grow')}
                onScrubEnd={onEndTx}
                onChange={(v) => patchChild('Flex grow', { grow: Math.max(0, v) })}
              />
              <NumberField
                prefix="Shr"
                ariaLabel="Flex shrink weight"
                value={cfg.shrink ?? 0}
                min={0}
                max={20}
                step={0.5}
                onScrubStart={() => onBeginTx?.('Flex shrink')}
                onScrubEnd={onEndTx}
                onChange={(v) => patchChild('Flex shrink', { shrink: Math.max(0, v) })}
              />
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
