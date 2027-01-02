import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

export interface LayerSourceNodeData {
  layerName: string;
  usedBy: string;
  visible: boolean;
  onToggleVisibility?: () => void;
  [key: string]: unknown;
}

export function LayerSourceNode({ data }: NodeProps) {
  const d = data as LayerSourceNodeData;
  return (
    <div
      data-ui="effect-graph.layer-source-node"
      className={`min-w-[152px] rounded-lg border bg-[#1e1e1e] px-2.5 py-2 text-xs text-[#f8f8f8] shadow-md ${
        d.visible ? 'border-purple-500/60' : 'border-[#2a2a2a] opacity-55'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium">{d.layerName}</span>
        {d.onToggleVisibility ? (
          <Button
            data-ui="effect-graph.layer-source-node.visibility"
            size="icon-sm"
            variant="ghost"
            aria-label={d.visible ? `Hide ${d.layerName}` : `Show ${d.layerName}`}
            onClick={d.onToggleVisibility}
          >
            <Icon name={d.visible ? 'eye' : 'eye-off'} size={11} />
          </Button>
        ) : null}
      </div>
      <div className="mt-0.5 truncate text-[10px] text-purple-300/80">
        Used by {d.usedBy}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!size-2 !bg-purple-400"
      />
    </div>
  );
}
