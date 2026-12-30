import { Handle, Position, type NodeProps } from '@xyflow/react';

export interface StackInputNodeData {
  layerCount: number;
  [key: string]: unknown;
}

export function StackInputNode({ data }: NodeProps) {
  const d = data as StackInputNodeData;
  return (
    <div
      data-ui="effect-graph.stack-input-node"
      className="min-w-[148px] rounded-lg border border-[#3c3c3c] bg-[#1e1e1e] px-3 py-2 text-xs text-[#f8f8f8] shadow-md"
    >
      <div className="font-semibold">Below</div>
      <div className="text-[10px] text-muted-foreground">
        {d.layerCount} {d.layerCount === 1 ? 'layer' : 'layers'} + background
      </div>
      <Handle type="source" position={Position.Right} className="!size-2 !bg-[#bebebe]" />
    </div>
  );
}
