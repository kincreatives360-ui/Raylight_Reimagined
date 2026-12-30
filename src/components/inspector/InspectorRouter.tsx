import { AnimateTabInspector } from '@/components/inspector/AnimateTabInspector';
import { CameraMoveInspector } from '@/components/inspector/CameraMoveInspector';
import { CompInspectorPanel } from '@/components/inspector/CompInspectorPanel';
import { EffectsLayerInspector } from '@/components/inspector/EffectsLayerInspector';
import { RoomLightAnimateTab } from '@/components/inspector/RoomLightAnimateTab';
import { RoomLightInspector } from '@/components/inspector/RoomLightInspector';
import { AppearanceSection } from '@/components/inspector/sections/AppearanceSection';
import { DeviceFrameSection } from '@/components/inspector/sections/DeviceFrameSection';
import { FillSection } from '@/components/inspector/sections/FillSection';
import { LayoutSection } from '@/components/inspector/sections/LayoutSection';
import { MaskSection } from '@/components/inspector/sections/MaskSection';
import { PositionSection } from '@/components/inspector/sections/PositionSection';
import { StrokeSection } from '@/components/inspector/sections/StrokeSection';
import { TiltSection } from '@/components/inspector/sections/TiltSection';
import { TypographySection } from '@/components/inspector/sections/TypographySection';
import { findLayerById, updateLayerById } from '@/lib/layer-tree-ops';
import { createAnimationBlock } from '@/model/factories';
import type { AnimatableProperty, CompNode, LayerNode, ShotNode, Transform3D } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface InspectorRouterProps {
  comp: CompNode;
  inComp: boolean;
  showFrameRate: boolean;
  showKeyframes: boolean;
}

export function InspectorRouter({
  comp,
  inComp,
  showFrameRate,
  showKeyframes,
}: InspectorRouterProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);

  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectedLightId = useEditorUIStore((s) => s.selectedLightId);
  const selectedRoom = useEditorUIStore((s) => s.selectedRoom);
  const selectedCameraMoveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const inspectorTab = useEditorUIStore((s) => s.inspectorTab);

  const activeShot: ShotNode | undefined =
    comp.shots.find((s) => s.id === activeShotId) ?? comp.shots[0];

  // 0. Camera Move Inspector (no Design/Animate tabs)
  if (inComp && activeShot && selectedCameraMoveId) {
    const move = activeShot.camera.moves?.find((m) => m.id === selectedCameraMoveId);
    if (move) {
      return <CameraMoveInspector compId={comp.id} shot={activeShot} move={move} />;
    }
  }

  // 1. Room Inspector (Design & Animate tabs)
  if (inComp && activeShot && selectedRoom) {
    if (showKeyframes && inspectorTab === 'animate') {
      return <RoomLightAnimateTab compId={comp.id} shot={activeShot} mode="room" />;
    }
    return <RoomLightInspector compId={comp.id} shot={activeShot} mode="room" />;
  }

  // 2. Light / Spot Inspector (Design & Animate tabs)
  if (inComp && activeShot && selectedLightId) {
    const light = activeShot.lights.find((l) => l.id === selectedLightId);
    if (light) {
      if (showKeyframes && inspectorTab === 'animate') {
        return <RoomLightAnimateTab compId={comp.id} shot={activeShot} mode="light" light={light} />;
      }
      return <RoomLightInspector compId={comp.id} shot={activeShot} mode="light" light={light} />;
    }
  }

  // 3. Layer Inspector (search across shots in active comp)
  let foundShot: ShotNode | null = null;
  let foundLayer: LayerNode | null = null;
  const targetLayerId = selectedLayerIds[0];
  if (inComp && targetLayerId) {
    for (const s of comp.shots) {
      const hit = findLayerById(s.layers, targetLayerId);
      if (hit) {
        foundShot = s;
        foundLayer = hit;
        break;
      }
    }
  }

  if (!foundLayer || !foundShot) {
    return (
      <CompInspectorPanel
        comp={comp}
        inComp={inComp}
        showFrameRate={showFrameRate}
        showKeyframes={showKeyframes}
      />
    );
  }

  const shotId = foundShot.id;
  const layerId = foundLayer.id;

  const updateLayer = (label: string, fn: (l: LayerNode) => void) => {
    mutate(label, (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shotId);
      if (targetShot) updateLayerById(targetShot.layers, layerId, fn);
    });
  };

  const patchTransform = (patch: Partial<Transform3D>, label = 'Transform') => {
    updateLayer(label, (l) => Object.assign(l.transform, patch));
  };

  const onEndTx = (ok: boolean) => (ok ? commitTransaction() : abortTransaction());

  const handleAnimateProperty = (property: AnimatableProperty) => {
    const existing = foundLayer.animations.find((a) => a.property === property);
    if (existing) {
      useEditorUIStore.getState().selectBlock(existing.id);
      return;
    }
    const localStart = Math.max(0, Math.round((usePlaybackStore.getState().currentTime - foundShot.startTime) * 100) / 100);
    const block = createAnimationBlock(property, localStart, 1.5);
    updateLayer(`Animate ${property}`, (l) => {
      l.animations.push(block);
    });
    useEditorUIStore.getState().selectBlock(block.id);
  };

  // 4. Animate Tab (works for ALL layer types including Effects, Group, Shape, Image, Text)
  if (showKeyframes && inspectorTab === 'animate') {
    return <AnimateTabInspector layer={foundLayer} onUpdateLayer={updateLayer} />;
  }

  // 5. Effects Adjustment Layer (Design tab)
  if (foundLayer.type === 'effects') {
    return (
      <EffectsLayerInspector
        layer={foundLayer}
        showKeyframes={showKeyframes}
        onUpdateLayer={updateLayer}
      />
    );
  }

  // 6. Design Tab for Shape / Image / Text / Group / Model
  return (
    <div className="space-y-3 text-xs">
      <div className="font-semibold text-foreground">{foundLayer.name}</div>

      {foundLayer.type === 'text' ? (
        <TypographySection layer={foundLayer} showKeyframes={showKeyframes} onUpdateLayer={updateLayer} />
      ) : null}

      <PositionSection
        layer={foundLayer}
        showKeyframes={showKeyframes}
        onBeginTx={beginTransaction}
        onEndTx={onEndTx}
        onPatchTransform={patchTransform}
        onAnimateProperty={handleAnimateProperty}
      />

      <TiltSection
        layer={foundLayer}
        showKeyframes={showKeyframes}
        onBeginTx={beginTransaction}
        onEndTx={onEndTx}
        onPatchTransform={patchTransform}
        onAnimateProperty={handleAnimateProperty}
      />

      <LayoutSection
        layer={foundLayer}
        showKeyframes={showKeyframes}
        onBeginTx={beginTransaction}
        onEndTx={onEndTx}
        onPatchTransform={patchTransform}
        onAnimateProperty={handleAnimateProperty}
      />

      <AppearanceSection
        layer={foundLayer}
        showKeyframes={showKeyframes}
        onBeginTx={beginTransaction}
        onEndTx={onEndTx}
        onUpdateLayer={updateLayer}
        onAnimateProperty={handleAnimateProperty}
      />

      {foundLayer.type === 'image' || foundLayer.type === 'video' ? (
        <DeviceFrameSection layer={foundLayer} onUpdateLayer={updateLayer} />
      ) : null}

      {foundLayer.type !== 'group' && foundLayer.type !== 'image' && foundLayer.type !== 'video' ? (
        <FillSection
          layer={foundLayer}
          showKeyframes={showKeyframes}
          onUpdateLayer={updateLayer}
          onAnimateProperty={handleAnimateProperty}
        />
      ) : null}

      {foundLayer.type !== 'group' ? (
        <>
          <StrokeSection layer={foundLayer} showKeyframes={showKeyframes} onUpdateLayer={updateLayer} />
          <MaskSection layer={foundLayer} onUpdateLayer={updateLayer} />
        </>
      ) : null}

      <EffectsLayerInspector
        layer={foundLayer}
        showKeyframes={showKeyframes}
        onUpdateLayer={updateLayer}
      />
    </div>
  );
}
