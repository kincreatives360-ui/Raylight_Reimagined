import { Handle, Position, type NodeProps } from '@xyflow/react';
import { EffectPicker } from '@/components/inspector/EffectPicker';
import { cn } from '@/lib/cn';
import type { PostEffectId } from '@/model/project-document';

export interface StackOutputNodeData {
  layerName?: string;
  strength: number;
  selected?: boolean;
  onSelect?: () => void;
  onAddEffect: (effectId: PostEffectId) => void;
  [key: string]: unknown;
}

export function StackOutputNode({ data }: NodeProps) {
  const d = data as StackOutputNodeData;
  return (
    <div
      data-ui="effect-graph.stack-output-node"
      onClick={d.onSelect}
      className={cn(
        'min-w-[152px] rounded-lg border border-primary/60 bg-[#1e1e1e] px-3 py-2 text-xs text-[#f8f8f8] shadow-md',
        d.selected && 'ring-2 ring-primary',
      )}
    >
      <Handle type="target" position={Position.Left} className="!size-2 !bg-[#bebebe]" />
      <div className="font-semibold">{d.layerName ?? 'Effects'} · {d.strength}%</div>
      <div className="nodrag mt-1.5">
        <EffectPicker
          dataUi="effect-graph.stack-output-node.add-effect"
          triggerLabel="+ Add effect"
          onSelect={d.onAddEffect}
          className="h-5 w-full justify-center text-[10px]"
        />
      </div>
    </div>
  );
}
