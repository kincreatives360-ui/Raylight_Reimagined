import { AnimateTabInspector } from '@/components/inspector/AnimateTabInspector';
import { BackgroundSection } from '@/components/inspector/BackgroundSection';
import { CameraMoveInspector } from '@/components/inspector/CameraMoveInspector';
import { CompInspectorPanel } from '@/components/inspector/CompInspectorPanel';
import { EffectsLayerInspector } from '@/components/inspector/EffectsLayerInspector';
import { MultiSelectionInspector } from '@/components/inspector/MultiSelectionInspector';
import { RoomLightAnimateTab } from '@/components/inspector/RoomLightAnimateTab';
import { RoomLightInspector } from '@/components/inspector/RoomLightInspector';
import { AppearanceSection } from '@/components/inspector/sections/AppearanceSection';
import { ArrangeSection } from '@/components/inspector/sections/ArrangeSection';
import { AutoLayoutChildSection } from '@/components/inspector/sections/AutoLayoutChildSection';
import { AutoLayoutSection } from '@/components/inspector/sections/AutoLayoutSection';
import { ConstraintsSection } from '@/components/inspector/sections/ConstraintsSection';
import { DesignSystemSection } from '@/components/inspector/sections/DesignSystemSection';
import { DeviceFrameSection } from '@/components/inspector/sections/DeviceFrameSection';
import { FillSection } from '@/components/inspector/sections/FillSection';
import { ImageCropSection } from '@/components/inspector/sections/ImageCropSection';
import { LayerExportSection } from '@/components/inspector/sections/LayerExportSection';
import { LayoutGuideSection } from '@/components/inspector/sections/LayoutGuideSection';
import { LayoutSection } from '@/components/inspector/sections/LayoutSection';
import { MaskSection } from '@/components/inspector/sections/MaskSection';
import { PositionSection } from '@/components/inspector/sections/PositionSection';
import { SelectionColorsSection } from '@/components/inspector/sections/SelectionColorsSection';
import { StrokeSection } from '@/components/inspector/sections/StrokeSection';
import { TiltSection } from '@/components/inspector/sections/TiltSection';
import { TypographySection } from '@/components/inspector/sections/TypographySection';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  findOwningComponentInstance,
  recordInstanceEditsAsOverrides,
} from '@/engine/design-system/components';
import { clonePlain } from '@/lib/clone-plain';
import { findLayerById, findParentLayerById, updateLayerById } from '@/lib/layer-tree-ops';
import { createAnimationBlock } from '@/model/factories';
import type {
  AnimatableProperty,
  CompNode,
  LayerNode,
  ShotNode,
  Transform3D,
} from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface InspectorRouterProps {
  comp: CompNode;
  inComp: boolean;
  showFrameRate: boolean;
  showKeyframes: boolean;
  onOpenExport?: () => void;
}

/**
 * Resolves a shot's primary ("hero") content layer for the Shot Inspector (matches raylight.app):
 * - Skips `effects` and `audio` layers
 * - Prefers the primary leaf media/text/shape layer inside a Group (preferring image/video first)
 * - Returns `null` when the shot has no content layers (empty shot)
 */
function findShotHeroLayer(shot: ShotNode): LayerNode | null {
  const leaves: LayerNode[] = [];
  const walk = (layers: LayerNode[]) => {
    for (const l of layers) {
      if (l.type === 'effects' || l.type === 'audio') continue;
      if (l.type === 'group' || l.type === 'frame' || l.type === 'cloner') {
        if (l.children && l.children.length > 0) walk(l.children);
        continue;
      }
      leaves.push(l);
    }
  };
  walk(shot.layers);
  if (leaves.length === 0) return null;
  const mediaLeaf = leaves.find((l) => l.type === 'image' || l.type === 'video');
  return mediaLeaf ?? leaves[0];
}

function ShotFooterSections({
  comp,
  shot,
  showKeyframes,
  onOpenExport,
  topBorder = true,
}: {
  comp: CompNode;
  shot: ShotNode;
  showKeyframes: boolean;
  onOpenExport?: () => void;
  topBorder?: boolean;
}) {
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);
  const fallbackHex = comp.background.type === 'color' ? comp.background.hex : '000102';

  return (
    <div className={topBorder ? 'space-y-3 border-t border-border pt-3 text-xs' : 'space-y-3 text-xs'}>
      <BackgroundSection
        mode="shot"
        background={shot.background}
        fallbackHex={fallbackHex}
        showKeyframes={showKeyframes}
        showShaderControls={false}
        onBeginTx={beginTransaction}
        onEndTx={(ok) => (ok ? commitTransaction() : abortTransaction())}
        onChangeBackground={(label, next) =>
          mutate(label, (draft) => {
            const targetShot = draft.canvas.comps
              .find((c) => c.id === comp.id)
              ?.shots.find((s) => s.id === shot.id);
            if (!targetShot) return;
            targetShot.background = next;
          })
        }
      />

      <div className="space-y-1.5 border-t border-border pt-3" data-ui="inspector.export-shot">
        <div className="text-[11px] font-medium text-muted-foreground">Export shot</div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-label="Export this shot"
          onClick={() => onOpenExport?.()}
          className="w-full justify-between text-xs"
        >
          <span>Export this shot</span>
          <span className="flex items-center gap-1 text-muted-foreground">
            Export…
            <Icon name="chevron-right" size={11} />
          </span>
        </Button>
      </div>
    </div>
  );
}

export function InspectorRouter({
  comp,
  inComp,
  showFrameRate,
  showKeyframes,
  onOpenExport,
}: InspectorRouterProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);

  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectedLightId = useEditorUIStore((s) => s.selectedLightId);
  const selectedRoom = useEditorUIStore((s) => s.selectedRoom);
  const selectedCameraMoveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const moveShotId = useEditorUIStore((s) => s.selectedCameraMoveShotId);
  const inspectorTab = useEditorUIStore((s) => s.inspectorTab);

  const activeShot: ShotNode | undefined =
    comp.shots.find((s) => s.id === activeShotId) ??
    comp.shots.find((s) => s.id === selectedShotId) ??
    comp.shots[0];

  // 0. Camera Move Inspector (no Design/Animate tabs)
  const moveShot = comp.shots.find((s) => s.id === moveShotId) ?? activeShot;
  if (inComp && moveShot && selectedCameraMoveId) {
    const move = moveShot.camera.moves?.find((m) => m.id === selectedCameraMoveId);
    if (move) {
      return (
        <CameraMoveInspector
          compId={comp.id}
          compWidth={comp.width}
          compHeight={comp.height}
          shot={moveShot}
          move={move}
        />
      );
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

  // 3. Multi-Selection Inspector (when 2+ layers are selected in Design tab)
  if (inComp && selectedLayerIds.length > 1 && (!showKeyframes || inspectorTab === 'design')) {
    let multiShot: ShotNode | null = null;
    const matched: LayerNode[] = [];
    for (const s of comp.shots) {
      const hits = selectedLayerIds
        .map((id) => findLayerById(s.layers, id))
        .filter((l): l is LayerNode => Boolean(l));
      if (hits.length > 0) {
        multiShot = s;
        matched.push(...hits);
        break;
      }
    }
    if (multiShot && matched.length > 1) {
      return (
        <MultiSelectionInspector
          comp={comp}
          shot={multiShot}
          selectedLayers={matched}
        />
      );
    }
  }

  // 4. Single Layer Inspector (search across shots in active comp)
  let foundShot: ShotNode | null = null;
  let foundLayer: LayerNode | null = null;
  let isShotLevelSelection = false;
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
  } else if (inComp && selectedShotId) {
    const selectedShot = comp.shots.find((s) => s.id === selectedShotId) ?? null;
    if (selectedShot) {
      isShotLevelSelection = true;
      const heroLayer = findShotHeroLayer(selectedShot);
      if (heroLayer) {
        foundShot = selectedShot;
        foundLayer = heroLayer;
      } else {
        // Empty shot (0 content layers):
        // - Animate tab: completely blank below Design | Animate tabs (matches raylight.app)
        // - Design tab: only Background + Export shot sections
        if (showKeyframes && inspectorTab === 'animate') {
          return <div data-ui="inspector.empty-shot-animate" className="min-h-4" />;
        }
        return (
          <div data-ui="inspector.empty-shot-design" className="space-y-3 text-xs">
            <ShotFooterSections
              comp={comp}
              shot={selectedShot}
              showKeyframes={showKeyframes}
              onOpenExport={onOpenExport}
              topBorder={false}
            />
          </div>
        );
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
      if (!targetShot) return;
      const trackInstanceOverride = Boolean(findOwningComponentInstance(targetShot.layers, layerId));
      const beforeNode = trackInstanceOverride ? findLayerById(targetShot.layers, layerId) : null;
      const beforeSnapshot = beforeNode ? clonePlain(beforeNode) : null;
      updateLayerById(targetShot.layers, layerId, fn);
      if (beforeSnapshot) {
        const afterNode = findLayerById(targetShot.layers, layerId);
        if (afterNode) {
          recordInstanceEditsAsOverrides(targetShot.layers, layerId, beforeSnapshot, afterNode);
        }
      }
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

  // 6. Design Tab for Shape / Image / Text / Group / Frame / Cloner / Model
  const parentLayer = findParentLayerById(foundShot.layers, foundLayer.id);
  const isParentFrame = parentLayer?.type === 'frame';
  const isParentAutoLayout = Boolean(isParentFrame && parentLayer?.autoLayout?.enabled);
  const isFlowChild = isParentAutoLayout && foundLayer.autoLayoutChild?.placement !== 'ignore';
  const isGroup = foundLayer.type === 'group';
  const isFrame = foundLayer.type === 'frame';
  const isCloner = foundLayer.type === 'cloner';

  return (
    <div className="space-y-3 text-xs">
      <div className="font-semibold text-foreground">{foundLayer.name}</div>

      <DesignSystemSection
        compId={comp.id}
        shotId={shotId}
        layer={foundLayer}
        onUpdateLayer={updateLayer}
      />

      {foundLayer.type === 'text' ? (
        <TypographySection
          layer={foundLayer}
          shotLayers={foundShot.layers}
          showKeyframes={showKeyframes}
          onBeginTx={beginTransaction}
          onEndTx={onEndTx}
          onUpdateLayer={updateLayer}
        />
      ) : null}

      <PositionSection
        layer={foundLayer}
        compWidth={comp.width}
        compHeight={comp.height}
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
        parentLayer={parentLayer}
        showKeyframes={showKeyframes}
        onBeginTx={beginTransaction}
        onEndTx={onEndTx}
        onPatchTransform={patchTransform}
        onUpdateLayer={updateLayer}
        onAnimateProperty={handleAnimateProperty}
      />

      {isParentAutoLayout ? (
        <AutoLayoutChildSection
          layer={foundLayer}
          parentLayer={parentLayer}
          onBeginTx={beginTransaction}
          onEndTx={onEndTx}
          onUpdateLayer={updateLayer}
        />
      ) : null}

      {isParentFrame ? (
        <ConstraintsSection
          layer={foundLayer}
          disabled={isFlowChild}
          onUpdateLayer={updateLayer}
        />
      ) : null}

      {isFrame ? (
        <AutoLayoutSection
          layer={foundLayer}
          onBeginTx={beginTransaction}
          onEndTx={onEndTx}
          onUpdateLayer={updateLayer}
        />
      ) : null}

      {isFrame || isCloner ? (
        <ArrangeSection
          layer={foundLayer}
          shotLayers={foundShot.layers}
          showKeyframes={showKeyframes}
          onBeginTx={beginTransaction}
          onEndTx={onEndTx}
          onUpdateLayer={updateLayer}
          onAnimateProperty={handleAnimateProperty}
        />
      ) : null}

      <AppearanceSection
        layer={foundLayer}
        showKeyframes={showKeyframes}
        onBeginTx={beginTransaction}
        onEndTx={onEndTx}
        onUpdateLayer={updateLayer}
        onAnimateProperty={handleAnimateProperty}
      />

      {isGroup ? (
        <SelectionColorsSection layer={foundLayer} onUpdateLayer={updateLayer} />
      ) : null}

      {foundLayer.type === 'image' || foundLayer.type === 'video' ? (
        <>
          <ImageCropSection
            layer={foundLayer}
            onBeginTx={beginTransaction}
            onEndTx={onEndTx}
            onUpdateLayer={updateLayer}
          />
          <DeviceFrameSection
            layer={foundLayer}
            onBeginTx={beginTransaction}
            onEndTx={onEndTx}
            onUpdateLayer={updateLayer}
          />
        </>
      ) : null}

      {!isGroup &&
      !isCloner &&
      foundLayer.type !== 'image' &&
      foundLayer.type !== 'video' &&
      foundLayer.type !== 'line' &&
      foundLayer.type !== 'arrow' ? (
        <FillSection
          layer={foundLayer}
          showKeyframes={showKeyframes}
          onBeginTx={beginTransaction}
          onEndTx={onEndTx}
          onUpdateLayer={updateLayer}
          onAnimateProperty={handleAnimateProperty}
        />
      ) : null}

      {!isGroup && !isCloner ? (
        <>
          <StrokeSection
            layer={foundLayer}
            showKeyframes={showKeyframes}
            onBeginTx={beginTransaction}
            onEndTx={onEndTx}
            onUpdateLayer={updateLayer}
          />
          {!isFrame ? (
            <MaskSection
              layer={foundLayer}
              onBeginTx={beginTransaction}
              onEndTx={onEndTx}
              onUpdateLayer={updateLayer}
            />
          ) : null}
        </>
      ) : null}

      <EffectsLayerInspector
        layer={foundLayer}
        showKeyframes={showKeyframes}
        onUpdateLayer={updateLayer}
      />

      {isFrame ? (
        <LayoutGuideSection
          layer={foundLayer}
          onBeginTx={beginTransaction}
          onEndTx={onEndTx}
          onUpdateLayer={updateLayer}
        />
      ) : null}

      <LayerExportSection
        layer={foundLayer}
        defaultExpanded={!showKeyframes}
        onOpenExport={onOpenExport}
      />

      {isShotLevelSelection && showKeyframes ? (
        <ShotFooterSections
          comp={comp}
          shot={foundShot}
          showKeyframes={showKeyframes}
          onOpenExport={onOpenExport}
        />
      ) : null}
    </div>
  );
}
