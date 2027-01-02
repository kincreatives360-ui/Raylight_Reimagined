import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useCallback, useMemo, useState } from 'react';
import { EffectNode } from '@/components/effect-graph/nodes/EffectNode';
import { LayerSourceNode } from '@/components/effect-graph/nodes/LayerSourceNode';
import { StackInputNode } from '@/components/effect-graph/nodes/StackInputNode';
import { StackOutputNode } from '@/components/effect-graph/nodes/StackOutputNode';
import { Button } from '@/components/ui/Button';
import { sortPostEffectsCanonical } from '@/engine/postfx/canonical-order';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { createEffectNode, createLayer } from '@/model/factories';
import type { CompNode, PostEffectId } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

const NODE_TYPES = {
  stackInput: StackInputNode,
  effectNode: EffectNode,
  stackOutput: StackOutputNode,
  layerSource: LayerSourceNode,
};

function EffectGraphInner({ comp, onAddShot }: { comp: CompNode; onAddShot: () => void }) {
  const { fitView } = useReactFlow();
  const [nodePositions, setNodePositions] = useState<Record<string, { x: number; y: number }>>({});
  const mutate = useDocumentStore((s) => s.mutate);
  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const shotId = usePlaybackStore((s) => resolveTargetShot(comp, activeShotId, selectedShotId, s.currentTime)?.id ?? null);
  const shot = comp.shots.find((item) => item.id === shotId) ?? null;
  const effectsLayers = (shot?.layers ?? []).filter((l) => l.type === 'effects');
  const contentLayers = useMemo(() => {
    const out: NonNullable<typeof shot>['layers'] = [];
    const walk = (list: NonNullable<typeof shot>['layers']) => {
      for (const l of list) {
        if (l.type !== 'effects') out.push(l);
        if (l.children) walk(l.children);
      }
    };
    if (shot) walk(shot.layers);
    return out;
  }, [shot]);
  const contentLayerCount = (shot?.layers ?? []).filter((l) => l.type !== 'effects').length;
  const layerNames = contentLayers.map((l) => l.name);

  const onNodesChange = useCallback((changes: NodeChange[]) => {
    setNodePositions((prev) => {
      let next: Record<string, { x: number; y: number }> | null = null;
      for (const ch of changes) {
        if (ch.type === 'position' && ch.position) {
          if (!next) next = { ...prev };
          next[ch.id] = ch.position;
        }
      }
      return next ?? prev;
    });
  }, []);

  const updateEffectsLayerById = (
    effectsLayerId: string,
    label: string,
    fn: (fxLayer: NonNullable<typeof effectsLayers[number]>) => void,
  ) => {
    if (!shot) return;
    mutate(label, (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      const targetFx = targetShot?.layers.find((l) => l.id === effectsLayerId);
      if (targetFx) fn(targetFx);
    });
  };

  const { nodes, edges } = useMemo(() => {
    const builtNodes: Node[] = [];
    const builtEdges: Edge[] = [];

    effectsLayers.forEach((fxLayer, rowIdx) => {
      const yOffset = rowIdx * 160;
      const sorted = sortPostEffectsCanonical(fxLayer.adjustmentEffects ?? []);
      const inId = `stack-in-${fxLayer.id}`;

      const maskedLayerIds = new Set<string>();
      sorted.forEach((fx) => {
        const matched = contentLayers.find((l) => l.id === fx.maskSource || l.name === fx.maskSource);
        if (matched) maskedLayerIds.add(matched.id);
      });
      const belowCount = Math.max(0, contentLayerCount - maskedLayerIds.size);

      builtNodes.push({
        id: inId,
        type: 'stackInput',
        position: nodePositions[inId] ?? { x: 24, y: 56 + yOffset },
        data: { layerCount: belowCount },
      });

      let prevId = inId;
      sorted.forEach((fx, idx) => {
        const nodeId = `fx-${fxLayer.id}-${fx.id}`;
        builtNodes.push({
          id: nodeId,
          type: 'effectNode',
          position: nodePositions[nodeId] ?? { x: 220 + idx * 210, y: 44 + yOffset },
          data: {
            effect: fx,
            layerNames,
            onSelect: () => selectLayer(fxLayer.id),
            onToggleVisibility: () =>
              updateEffectsLayerById(fxLayer.id, `Toggle ${fx.effectId}`, (l) => {
                const target = l.adjustmentEffects?.find((e) => e.id === fx.id);
                if (target) target.visible = !target.visible;
              }),
            onRemove: () =>
              updateEffectsLayerById(fxLayer.id, `Remove ${fx.effectId}`, (l) => {
                if (l.adjustmentEffects) {
                  l.adjustmentEffects = l.adjustmentEffects.filter((e) => e.id !== fx.id);
                }
              }),
            onChangeMask: (mask: string) =>
              updateEffectsLayerById(fxLayer.id, `Mask ${fx.effectId}`, (l) => {
                const target = l.adjustmentEffects?.find((e) => e.id === fx.id);
                if (target) target.maskSource = mask;
              }),
            onPatchParams: (patch: Record<string, number | string | boolean>) =>
              updateEffectsLayerById(fxLayer.id, `Edit ${fx.effectId}`, (l) => {
                const target = l.adjustmentEffects?.find((e) => e.id === fx.id);
                if (target) Object.assign(target.params, patch);
              }),
            onChangeMix: (mix: number) =>
              updateEffectsLayerById(fxLayer.id, `Mix ${fx.effectId}`, (l) => {
                const target = l.adjustmentEffects?.find((e) => e.id === fx.id);
                if (target) target.mix = mix;
              }),
          },
        });
        builtEdges.push({
          id: `e-${prevId}-${nodeId}`,
          source: prevId,
          sourceHandle: prevId === inId ? undefined : 'out',
          target: nodeId,
          targetHandle: 'in',
          animated: fx.visible,
          style: { stroke: '#5a5a5a', strokeWidth: 1.5 },
        });

        // Dynamic LayerSourceNode wired into purple map:mask socket
        const maskLayer = contentLayers.find((l) => l.id === fx.maskSource || l.name === fx.maskSource);
        if (maskLayer) {
          const srcNodeId = `src-${fxLayer.id}-${fx.id}-${maskLayer.id}`;
          builtNodes.push({
            id: srcNodeId,
            type: 'layerSource',
            position: nodePositions[srcNodeId] ?? { x: 220 + idx * 210 - 180, y: 122 + yOffset },
            data: {
              layerName: maskLayer.name,
              usedBy: fx.effectId,
              visible: maskLayer.visible,
              onToggleVisibility: () => {
                if (!shot) return;
                mutate(`Toggle ${maskLayer.name}`, (draft) => {
                  const target = draft.canvas.comps
                    .find((c) => c.id === comp.id)
                    ?.shots.find((s) => s.id === shot.id)
                    ?.layers.find((l) => l.id === maskLayer.id);
                  if (target) target.visible = !target.visible;
                });
              },
            },
          });
          builtEdges.push({
            id: `e-mask-${srcNodeId}-${nodeId}`,
            source: srcNodeId,
            target: nodeId,
            targetHandle: 'map:mask',
            animated: maskLayer.visible,
            style: { stroke: '#a855f7', strokeWidth: 1.5 },
          });
        }
        prevId = nodeId;
      });

      const outId = `stack-out-${fxLayer.id}`;
      builtNodes.push({
        id: outId,
        type: 'stackOutput',
        position: nodePositions[outId] ?? { x: 220 + sorted.length * 210, y: 52 + yOffset },
        data: {
          layerName: fxLayer.name,
          strength: fxLayer.adjustmentStrength ?? 100,
          selected: selectedLayerIds.includes(fxLayer.id),
          onSelect: () => selectLayer(fxLayer.id),
          onAddEffect: (effectId: PostEffectId) =>
            updateEffectsLayerById(fxLayer.id, `Add ${effectId}`, (l) => {
              if (!l.adjustmentEffects) l.adjustmentEffects = [];
              l.adjustmentEffects.push(createEffectNode(effectId));
              l.adjustmentEffects = sortPostEffectsCanonical(l.adjustmentEffects);
            }),
        },
      });
      builtEdges.push({
        id: `e-${prevId}-${outId}`,
        source: prevId,
        target: outId,
        style: { stroke: '#5a5a5a', strokeWidth: 1.5 },
      });
    });

    return { nodes: builtNodes, edges: builtEdges };
  }, [effectsLayers, contentLayers, contentLayerCount, selectedLayerIds, nodePositions]);

  const handleAddEffectsLayer = () => {
    if (!shot) return;
    const fx = createLayer('effects', 'Effects');
    mutate('Add effects layer', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      targetShot?.layers.unshift(fx);
    });
    selectLayer(fx.id);
  };

  if (!shot) {
    return (
      <div
        data-ui="node-view.empty.no-shot"
        data-effect-graph=""
        className="flex flex-1 items-center justify-center bg-[#141414] p-6 text-center"
      >
        <div className="max-w-xs">
          <h2 className="text-sm font-medium text-foreground">No shots in this comp</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Add a shot to build and edit its effect chain here.
          </p>
          <Button data-ui="node-view.empty.add-shot" size="sm" className="mt-4" onClick={onAddShot}>
            Add shot
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-effect-graph=""
      data-ui-mode="motion-design"
      className="effect-graph-canvas relative flex-1 bg-[#141414]"
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodesChange={onNodesChange}
        fitView
        colorMode="dark"
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#555" />
      </ReactFlow>

      {effectsLayers.length === 0 ? (
        <div
          data-ui="node-view.empty.no-effects-layer"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        >
          <Button
            data-ui="effect-graph.add-effects-layer"
            size="sm"
            variant="secondary"
            className="pointer-events-auto"
            onClick={handleAddEffectsLayer}
          >
            Add effects layer
          </Button>
        </div>
      ) : null}

      {/* Top-Right Graph Controls */}
      <div className="absolute right-2 top-2 z-20 flex items-center gap-1.5">
        {effectsLayers.length > 0 ? (
          <Button
            data-ui="effect-graph.add-effects-layer"
            size="xs"
            variant="secondary"
            onClick={handleAddEffectsLayer}
          >
            Add effects layer
          </Button>
        ) : null}
        <Button
          data-ui="effect-graph.fit"
          size="xs"
          variant="secondary"
          onClick={() => fitView({ padding: 0.2, duration: 250 })}
        >
          Fit
        </Button>
      </div>
    </div>
  );
}

export function EffectGraphCanvas({ comp, onAddShot }: { comp: CompNode; onAddShot: () => void }) {
  return (
    <ReactFlowProvider>
      <EffectGraphInner comp={comp} onAddShot={onAddShot} />
    </ReactFlowProvider>
  );
}
