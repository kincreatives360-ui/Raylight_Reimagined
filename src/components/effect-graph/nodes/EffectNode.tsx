import { Handle, Position, type NodeProps } from '@xyflow/react';
import { EffectSettingsPopover } from '@/components/inspector/EffectSettingsPopover';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Select } from '@/components/ui/Select';
import type { PostEffectNode } from '@/model/project-document';

export interface EffectNodeData {
  effect: PostEffectNode;
  layerNames?: string[];
  onSelect?: () => void;
  onToggleVisibility: () => void;
  onRemove?: () => void;
  onChangeMask: (mask: string) => void;
  onPatchParams: (patch: Record<string, number | string | boolean>) => void;
  onChangeMix: (mix: number) => void;
  [key: string]: unknown;
}

export function EffectNode({ data }: NodeProps) {
  const d = data as EffectNodeData;
  const fx = d.effect;

  return (
    <div
      data-ui="effect-graph.effect-node"
      onClick={() => d.onSelect?.()}
      className={`min-w-[164px] rounded-lg border bg-[#1e1e1e] px-2.5 py-2 text-xs text-[#f8f8f8] shadow-md ${
        fx.visible ? 'border-[#3c3c3c]' : 'border-[#2a2a2a] opacity-50'
      }`}
    >
      <Handle id="in" type="target" position={Position.Left} className="!top-[22px] !size-2 !bg-[#bebebe]" />

      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium">{fx.effectId}</span>
        <div className="nodrag flex items-center gap-0.5">
          <EffectSettingsPopover
            effect={fx}
            onPatchParams={d.onPatchParams}
            onChangeMix={d.onChangeMix}
          />
          <Button
            data-ui="effect-graph.effect-node.visibility"
            size="icon-sm"
            variant="ghost"
            aria-label={fx.visible ? `Hide ${fx.effectId}` : `Show ${fx.effectId}`}
            onClick={d.onToggleVisibility}
          >
            <Icon name={fx.visible ? 'eye' : 'eye-off'} size={11} />
          </Button>
          {d.onRemove ? (
            <Button
              data-ui="effect-graph.effect-node.remove"
              size="icon-sm"
              variant="ghost"
              aria-label={`Remove ${fx.effectId}`}
              onClick={d.onRemove}
            >
              <Icon name="x" size={11} />
            </Button>
          ) : null}
        </div>
      </div>

      {/* Mask / Source Socket: Where Everywhere + Generated + Shot layers */}
      <Handle
        id="map:mask"
        type="target"
        position={Position.Left}
        className="!top-[54px] !size-2 !bg-purple-500"
      />
      <div className="nodrag mt-1.5 flex items-center justify-between gap-1 border-t border-white/10 pt-1.5 text-[10px]">
        <span className="text-muted-foreground">Where</span>
        <Select
          dataUi="effect-graph.socket.source"
          ariaLabel="Effect mask source"
          value={fx.maskSource}
          options={[
            'Everywhere',
            'Center',
            'Edges',
            'Noise',
            'Gradient',
            'This picture',
            'Foreground',
            'Background',
            ...(d.layerNames ?? []),
          ]}
          onValueChange={(val) => d.onChangeMask(val)}
          align="end"
          className="h-5 w-28 px-1.5 text-[10px]"
        />
      </div>

      <Handle id="out" type="source" position={Position.Right} className="!top-[22px] !size-2 !bg-[#bebebe]" />
    </div>
  );
}
