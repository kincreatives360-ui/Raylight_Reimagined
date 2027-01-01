import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useMemo } from 'react';
import { EffectNode } from '@/components/effect-graph/nodes/EffectNode';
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
};

function EffectGraphInner({ comp, onAddShot }: { comp: CompNode; onAddShot: () => void }) {
  const { fitView } = useReactFlow();
  const mutate = useDocumentStore((s) => s.mutate);
  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const shotId = usePlaybackStore((s) => resolveTargetShot(comp, activeShotId, selectedShotId, s.currentTime)?.id ?? null);
  const shot = comp.shots.find((item) => item.id === shotId) ?? null;
  const effectsLayer = shot?.layers.find((l) => l.type === 'effects');
  const layerNames = (shot?.layers ?? [])
    .filter((l) => l.type !== 'effects')
    .map((l) => l.name);

  const updateEffectsLayer = (label: string, fn: (fxLayer: NonNullable<typeof effectsLayer>) => void) => {
    if (!shot || !effectsLayer) return;
    mutate(label, (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      const targetFx = targetShot?.layers.find((l) => l.id === effectsLayer.id);
      if (targetFx) fn(targetFx);
    });
  };

  const { nodes, edges } = useMemo(() => {
    const sorted = sortPostEffectsCanonical(effectsLayer?.adjustmentEffects ?? []);
    const builtNodes: Node[] = [];
    const builtEdges: Edge[] = [];

    builtNodes.push({
      id: 'stack-in',
      type: 'stackInput',
      position: { x: 24, y: 56 },
      data: { layerCount: Math.max(0, (shot?.layers.length ?? 1) - 1) },
    });

    let prevId = 'stack-in';
    sorted.forEach((fx, idx) => {
      const nodeId = `fx-${fx.id}`;
      builtNodes.push({
        id: nodeId,
        type: 'effectNode',
        position: { x: 220 + idx * 210, y: 44 },
        data: {
          effect: fx,
          layerNames,
          onSelect: () => {
            if (effectsLayer) selectLayer(effectsLayer.id);
          },
          onToggleVisibility: () =>
            updateEffectsLayer(`Toggle ${fx.effectId}`, (l) => {
              const target = l.adjustmentEffects?.find((e) => e.id === fx.id);
              if (target) target.visible = !target.visible;
            }),
          onRemove: () =>
            updateEffectsLayer(`Remove ${fx.effectId}`, (l) => {
              if (l.adjustmentEffects) {
                l.adjustmentEffects = l.adjustmentEffects.filter((e) => e.id !== fx.id);
              }
            }),
          onChangeMask: (mask: string) =>
            updateEffectsLayer(`Mask ${fx.effectId}`, (l) => {
              const target = l.adjustmentEffects?.find((e) => e.id === fx.id);
              if (target) target.maskSource = mask;
            }),
          onPatchParams: (patch: Record<string, number | string | boolean>) =>
            updateEffectsLayer(`Edit ${fx.effectId}`, (l) => {
              const target = l.adjustmentEffects?.find((e) => e.id === fx.id);
              if (target) Object.assign(target.params, patch);
            }),
          onChangeMix: (mix: number) =>
            updateEffectsLayer(`Mix ${fx.effectId}`, (l) => {
              const target = l.adjustmentEffects?.find((e) => e.id === fx.id);
              if (target) target.mix = mix;
            }),
        },
      });
      builtEdges.push({
        id: `e-${prevId}-${nodeId}`,
        source: prevId,
        target: nodeId,
        animated: fx.visible,
        style: { stroke: '#5a5a5a', strokeWidth: 1.5 },
      });
      prevId = nodeId;
    });

    const outId = 'stack-out';
    builtNodes.push({
      id: outId,
      type: 'stackOutput',
      position: { x: 220 + sorted.length * 210, y: 52 },
      data: {
        strength: effectsLayer?.adjustmentStrength ?? 100,
        onAddEffect: (effectId: PostEffectId) =>
          updateEffectsLayer(`Add ${effectId}`, (l) => {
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

    return { nodes: builtNodes, edges: builtEdges };
  }, [effectsLayer, shot?.layers.length]);

  const handleAddEffectsLayer = () => {
    if (!shot) return;
    mutate('Add effects layer', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      targetShot?.layers.unshift(createLayer('effects', 'Effects'));
    });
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
      {effectsLayer ? (
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          fitView
          colorMode="dark"
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#555" />
        </ReactFlow>
      ) : (
        <div data-ui="node-view.empty.no-effects-layer" className="absolute inset-0 flex items-center justify-center">
          <div className="max-w-xs text-center">
            <h2 className="text-sm font-medium text-foreground">No effects layer</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Add an effects layer to create a node chain for {shot.name}.
            </p>
            <Button data-ui="node-view.empty.add-effects-layer" size="sm" className="mt-4" onClick={handleAddEffectsLayer}>
              Add effects layer
            </Button>
          </div>
        </div>
      )}

      {/* Top-Right Graph Controls */}
      {effectsLayer ? (
        <div className="absolute right-2 top-2 z-20 flex items-center gap-1.5">
          <Button
            data-ui="effect-graph.add-effects-layer"
            size="xs"
            variant="secondary"
            onClick={handleAddEffectsLayer}
          >
            + Effects layer
          </Button>
          <Button
            data-ui="effect-graph.fit"
            size="xs"
            variant="secondary"
            onClick={() => fitView({ padding: 0.2, duration: 250 })}
          >
            Fit
          </Button>
        </div>
      ) : null}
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
