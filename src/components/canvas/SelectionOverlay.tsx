import { useEffect, useRef, type PointerEvent } from 'react';
import * as THREE from 'three';
import { applyFrameResizeConstraints } from '@/engine/layout/auto-layout';
import { detectSmartSelection } from '@/engine/tools/selection-geometry';
import { applySmartSelectionGapInShot, scaleLayerProportionally } from '@/engine/tools/selection-ops';
import { documentToWorld } from '@/engine/webgl/camera-coordinates';
import { layerDragPlane, resolveProjectedLayer, worldDeltaToParent } from '@/engine/webgl/layer-projection';
import { clientToNdc } from '@/engine/webgl/GizmoController';
import { transformToEuler } from '@/engine/webgl/TransformEngine';
import {
  configureCompCamera,
  projectTransformBounds,
  type OrbitOffset,
} from '@/engine/webgl/CameraController';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { findLayerById, findParentLayerById, isArrangeActive } from '@/lib/layer-tree-ops';
import type { CompNode, LayerNode, Transform3D } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useEyedropperStore } from '@/stores/eyedropper-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface SelectionOverlayProps {
  comp: CompNode;
  orbit: OrbitOffset;
  viewportWidth: number;
  viewportHeight: number;
  fullBleedMatte?: boolean;
}

type HandleCorner = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

function buildLayoutGuideStyle(layer: LayerNode): React.CSSProperties | null {
  const g = layer.layoutGuide;
  if (layer.type !== 'frame' || !g?.enabled) return null;
  const hex = g.color.replace(/^#/, '') || 'FF0000';
  const r = Number.parseInt(hex.slice(0, 2), 16) || 255;
  const gr = Number.parseInt(hex.slice(2, 4), 16) || 0;
  const b = Number.parseInt(hex.slice(4, 6), 16) || 0;
  const alpha = Math.min(1, Math.max(0.03, g.opacity / 100));
  const rgba = `rgba(${r}, ${gr}, ${b}, ${alpha})`;
  const step = Math.max(4, Math.round(g.size));
  if (g.kind === 'Columns') {
    return {
      backgroundImage: `repeating-linear-gradient(to right, ${rgba} 0px, ${rgba} ${Math.max(2, step)}px, transparent ${Math.max(2, step)}px, transparent ${Math.max(4, step * 2)}px)`,
    };
  }
  if (g.kind === 'Rows') {
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, ${rgba} 0px, ${rgba} ${Math.max(2, step)}px, transparent ${Math.max(2, step)}px, transparent ${Math.max(4, step * 2)}px)`,
    };
  }
  return {
    backgroundImage: `linear-gradient(to right, ${rgba} 1px, transparent 1px), linear-gradient(to bottom, ${rgba} 1px, transparent 1px)`,
    backgroundSize: `${step}px ${step}px`,
  };
}

/**
 * Interactive 2D/3D projected selection bounding box & 8 resize handles for Stage S03 F-024.
 * Projects the selected layer's 3D bounding box through the active Comp perspective camera
 * and wraps resize drags in a single F-010 undo transaction.
 */
export function SelectionOverlay({
  comp,
  orbit,
  viewportWidth,
  viewportHeight,
  fullBleedMatte = false,
}: SelectionOverlayProps) {
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const eyedropperActive = useEyedropperStore((s) => s.active);
  const overlayRef = useRef<HTMLDivElement>(null);

  const gapDragRef = useRef<{
    pointerId: number;
    shotId: string;
    selectedIds: string[];
    axis: 'horizontal' | 'vertical';
    startClient: number;
    initialGap: number;
    pxPerDocUnit: number;
  } | null>(null);

  const resizeRef = useRef<{
    layerId: string;
    shotId: string;
    pointerId: number;
    corner: HandleCorner;
    initial: Transform3D;
    initialLayer: LayerNode;
    isScaleTool: boolean;
    camera: THREE.PerspectiveCamera;
    plane: THREE.Plane;
    parent: THREE.Matrix4;
    hit: THREE.Vector3;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (resizeRef.current || gapDragRef.current)) {
        e.stopPropagation();
        resizeRef.current = null;
        gapDragRef.current = null;
        useDocumentStore.getState().abortTransaction();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (resizeRef.current || gapDragRef.current) {
        resizeRef.current = null;
        gapDragRef.current = null;
        useDocumentStore.getState().abortTransaction();
      }
    };
  }, []);

  useEffect(() => {
    const updateBounds = (timeSec: number) => {
      const frame = resolveCameraFrame(comp, timeSec);
      const frameShot = frame.shot;
      const camera = new THREE.PerspectiveCamera();
      configureCompCamera(camera, comp.width, comp.height, comp.lensMm, orbit, frame.camera,
        fullBleedMatte ? { width: viewportWidth, height: viewportHeight, paddingPx: 12 } : undefined);
      const root = overlayRef.current;
      if (!root) return;
      for (const layerId of selectedLayerIds) {
        const element = root.querySelector<HTMLDivElement>(`[data-layer-id="${CSS.escape(layerId)}"]`);
        if (!element) continue;
        const resolved = frameShot ? resolveProjectedLayer(frameShot.layers, layerId, frame.localTimeSec) : null;
        if (!resolved || !resolved.visible || resolved.layer.type === 'effects' || resolved.layer.type === 'audio') {
          element.style.display = 'none';
          continue;
        }
        const box = projectTransformBounds(resolved.layer.transform, camera, viewportWidth, viewportHeight, resolved.parentWorld);
        if (!box) {
          element.style.display = 'none';
          continue;
        }
        element.style.display = '';
        element.style.left = `${box.left}px`;
        element.style.top = `${box.top}px`;
        element.style.width = `${box.width}px`;
        element.style.height = `${box.height}px`;
      }
    };
    updateBounds(usePlaybackStore.getState().getPreviewTime());
    return usePlaybackStore.getState().subscribePreviewTime(updateBounds);
  }, [comp, fullBleedMatte, orbit, selectedLayerIds, viewportHeight, viewportWidth]);

  if (eyedropperActive || selectedLayerIds.length === 0) return null;

  const selectedLayers = selectedLayerIds
    .map((id) => comp.shots.map((shot) => findLayerById(shot.layers, id)).find(Boolean))
    .filter((l): l is LayerNode => Boolean(l && l.visible && l.type !== 'effects' && l.type !== 'audio'));

  if (selectedLayers.length === 0) return null;

  const beginResize = (e: PointerEvent<HTMLDivElement>, layer: LayerNode, corner: HandleCorner) => {
    if (e.button !== 0 || layer.locked || isArrangeActive(layer)) return;
    const shot = comp.shots.find((item) => findLayerById(item.layers, layer.id));
    if (!shot || resizeRef.current) return;
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const frame = resolveCameraFrame(comp, usePlaybackStore.getState().getPreviewTime());
    if (frame.shot?.id !== shot.id) return;
    const resolved = resolveProjectedLayer(shot.layers, layer.id, frame.localTimeSec);
    if (!resolved) return;
    const camera = new THREE.PerspectiveCamera();
    configureCompCamera(camera, comp.width, comp.height, comp.lensMm, orbit, frame.camera,
      fullBleedMatte ? { width: viewportWidth, height: viewportHeight, paddingPx: 12 } : undefined);
    const plane = layerDragPlane(resolved.layer.transform, resolved.parentWorld);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(clientToNdc(e.clientX, e.clientY, rect), camera);
    const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const isScaleTool = activeTool === 'scale';
    useDocumentStore.getState().beginTransaction(`${isScaleTool ? 'Scale' : 'Resize'} ${layer.name}`);
    resizeRef.current = {
      layerId: layer.id,
      shotId: shot.id,
      pointerId: e.pointerId,
      corner,
      initial: { ...resolved.layer.transform },
      initialLayer: structuredClone(layer),
      isScaleTool,
      camera, plane, parent: resolved.parentWorld, hit,
    };
  };

  const moveResize = (e: PointerEvent<HTMLDivElement>) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(clientToNdc(e.clientX, e.clientY, rect), r.camera);
    const hit = ray.ray.intersectPlane(r.plane, new THREE.Vector3());
    if (!hit) return;
    const local = worldDeltaToParent(hit.sub(r.hit), r.parent)
      .applyQuaternion(new THREE.Quaternion().setFromEuler(transformToEuler(r.initial)).invert());
    const scale = Math.max(0.001, (r.initial.scale ?? 100) / 100);
    const dx = local.x / scale;
    const dy = -local.y / scale;

    let nextW = r.initial.width;
    let nextH = r.initial.height;
    let nextX = r.initial.x;
    let nextY = r.initial.y;

    if (r.corner.includes('e')) {
      nextW = Math.max(16, Math.round(r.initial.width + dx));
      nextX = Math.round(r.initial.x + (nextW - r.initial.width) / 2);
    } else if (r.corner.includes('w')) {
      nextW = Math.max(16, Math.round(r.initial.width - dx));
      nextX = Math.round(r.initial.x - (nextW - r.initial.width) / 2);
    }

    if (r.corner.includes('s')) {
      nextH = Math.max(16, Math.round(r.initial.height + dy));
      nextY = Math.round(r.initial.y + (nextH - r.initial.height) / 2);
    } else if (r.corner.includes('n')) {
      nextH = Math.max(16, Math.round(r.initial.height - dy));
      nextY = Math.round(r.initial.y - (nextH - r.initial.height) / 2);
    }

    const preserveAspect = r.isScaleTool || (r.corner.length === 2 && (r.initial.aspectLocked || e.shiftKey));
    if (preserveAspect) {
      const ratio = r.initial.width / Math.max(1, r.initial.height);
      if (r.corner === 'n' || r.corner === 's') {
        nextW = Math.max(16, Math.round(nextH * ratio));
      } else {
        nextH = Math.max(16, Math.round(nextW / ratio));
        nextY = r.initial.y + (r.corner.includes('s') ? 1 : r.corner.includes('n') ? -1 : 0) * (nextH - r.initial.height) / 2;
      }
    }

    const shift = new THREE.Vector3(
      (nextX - r.initial.x) * scale, -(nextY - r.initial.y) * scale, 0,
    ).applyEuler(transformToEuler(r.initial));

    useDocumentStore.getState().mutate(r.isScaleTool ? 'Scale layer' : 'Resize layer', (draft) => {
      const c = draft.canvas.comps.find((item) => item.id === comp.id);
      const shot = c?.shots.find((item) => item.id === r.shotId);
      const target = shot ? findLayerById(shot.layers, r.layerId) : null;
      if (target) {
        if (r.isScaleTool) {
          const factor = nextW / Math.max(1, r.initial.width);
          Object.assign(target, structuredClone(r.initialLayer));
          scaleLayerProportionally(target, factor, shot);
          target.transform.x = r.initial.x + shift.x;
          target.transform.y = r.initial.y - shift.y;
          target.transform.z = r.initial.z + shift.z;
          return;
        }
        const prevW = target.transform.width;
        const prevH = target.transform.height;
        target.transform.width = nextW;
        target.transform.height = nextH;
        target.transform.x = r.initial.x + shift.x;
        target.transform.y = r.initial.y - shift.y;
        target.transform.z = r.initial.z + shift.z;
        if (target.type === 'frame') {
          if (target.autoLayout?.enabled) {
            if (!target.layoutSizing) target.layoutSizing = { widthMode: 'fixed', heightMode: 'fixed' };
            if ((r.corner.includes('e') || r.corner.includes('w')) && target.layoutSizing.widthMode === 'hug') {
              target.layoutSizing.widthMode = 'fixed';
            }
            if ((r.corner.includes('n') || r.corner.includes('s')) && target.layoutSizing.heightMode === 'hug') {
              target.layoutSizing.heightMode = 'fixed';
            }
          } else {
            applyFrameResizeConstraints(target, prevW, prevH, nextW, nextH);
          }
        }
      }
    });
  };

  const endResize = (e: PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!resizeRef.current || resizeRef.current.pointerId !== e.pointerId) return;
    resizeRef.current = null;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (cancelled) useDocumentStore.getState().abortTransaction();
    else useDocumentStore.getState().commitTransaction();
  };

  const handles: ReadonlyArray<{ corner: HandleCorner; className: string; cursor: string }> = [
    { corner: 'nw', className: '-left-1 -top-1', cursor: 'nwse-resize' },
    { corner: 'ne', className: '-right-1 -top-1', cursor: 'nesw-resize' },
    { corner: 'sw', className: '-bottom-1 -left-1', cursor: 'nesw-resize' },
    { corner: 'se', className: '-bottom-1 -right-1', cursor: 'nwse-resize' },
    { corner: 'n', className: 'left-1/2 -top-1 -translate-x-1/2', cursor: 'ns-resize' },
    { corner: 's', className: 'left-1/2 -bottom-1 -translate-x-1/2', cursor: 'ns-resize' },
    { corner: 'w', className: '-left-1 top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
    { corner: 'e', className: '-right-1 top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
  ];

  const frame = resolveCameraFrame(comp, usePlaybackStore.getState().getPreviewTime());
  const camera = new THREE.PerspectiveCamera();
  configureCompCamera(camera, comp.width, comp.height, comp.lensMm, orbit, frame.camera,
    fullBleedMatte ? { width: viewportWidth, height: viewportHeight, paddingPx: 12 } : undefined);

  // Smart Selection only applies to 2+ sibling layers sharing the same parent coordinate space
  const sharedParentInfo = (() => {
    if (!frame.shot || selectedLayers.length < 2) return null;
    const firstParent = findParentLayerById(frame.shot.layers, selectedLayers[0].id);
    const firstParentId = firstParent?.id ?? null;
    const allSameParent = selectedLayers.every(
      (l) => (findParentLayerById(frame.shot!.layers, l.id)?.id ?? null) === firstParentId,
    );
    if (!allSameParent) return null;
    const firstResolved = resolveProjectedLayer(frame.shot.layers, selectedLayers[0].id, frame.localTimeSec);
    return { parentWorld: firstResolved?.parentWorld ?? new THREE.Matrix4() };
  })();

  const smartRun = sharedParentInfo ? detectSmartSelection(selectedLayers) : null;

  const projectLocalPoint = (
    x: number,
    y: number,
    parentWorld: THREE.Matrix4,
  ): { left: number; top: number } | null => {
    const v = documentToWorld(x, y, 0).applyMatrix4(parentWorld).project(camera);
    if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) return null;
    return {
      left: (v.x * 0.5 + 0.5) * viewportWidth,
      top: (-v.y * 0.5 + 0.5) * viewportHeight,
    };
  };

  return (
    <div ref={overlayRef} data-ui="canvas.selection-overlay" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {/* Smart Selection interactive spacing handles when 2+ sibling layers form a row/column run */}
      {smartRun && sharedParentInfo && frame.shot
        ? smartRun.gaps.map((g, idx) => {
            const pt = projectLocalPoint(g.midX, g.midY, sharedParentInfo.parentWorld);
            if (!pt) return null;
            const shotId = frame.shot!.id;
            return (
              <button
                key={`${g.afterId}-${g.beforeId}-${idx}`}
                type="button"
                data-ui="canvas.smart-selection.gap-handle"
                title={`Drag to adjust ${smartRun.axis} spacing (${Math.round(g.gap)}px)`}
                style={{ left: pt.left, top: pt.top }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const pxPerDocUnit =
                    (smartRun.axis === 'horizontal' ? viewportWidth : viewportHeight) /
                    Math.max(1, smartRun.axis === 'horizontal' ? comp.width : comp.height);
                  useDocumentStore.getState().beginTransaction('Adjust smart selection spacing');
                  gapDragRef.current = {
                    pointerId: e.pointerId,
                    shotId,
                    selectedIds: [...selectedLayerIds],
                    axis: smartRun.axis,
                    startClient: smartRun.axis === 'horizontal' ? e.clientX : e.clientY,
                    initialGap: smartRun.averageGap,
                    pxPerDocUnit: Math.max(0.05, pxPerDocUnit),
                  };
                }}
                onPointerMove={(e) => {
                  const gd = gapDragRef.current;
                  if (!gd || gd.pointerId !== e.pointerId) return;
                  e.stopPropagation();
                  const deltaPx = (gd.axis === 'horizontal' ? e.clientX : e.clientY) - gd.startClient;
                  const nextGap = Math.round(gd.initialGap + deltaPx / gd.pxPerDocUnit);
                  useDocumentStore.getState().mutate('Adjust smart selection spacing', (draft) => {
                    const c = draft.canvas.comps.find((item) => item.id === comp.id);
                    const s = c?.shots.find((item) => item.id === gd.shotId);
                    if (s) applySmartSelectionGapInShot(s, gd.selectedIds, nextGap);
                  });
                }}
                onPointerUp={(e) => {
                  if (!gapDragRef.current || gapDragRef.current.pointerId !== e.pointerId) return;
                  gapDragRef.current = null;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                  useDocumentStore.getState().commitTransaction();
                }}
                onPointerCancel={(e) => {
                  if (!gapDragRef.current || gapDragRef.current.pointerId !== e.pointerId) return;
                  gapDragRef.current = null;
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                  useDocumentStore.getState().abortTransaction();
                }}
                className={`pointer-events-auto absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full bg-measure px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white shadow-sm transition-transform hover:scale-110 ${
                  smartRun.axis === 'horizontal' ? 'cursor-ew-resize' : 'cursor-ns-resize'
                }`}
              >
                {Math.round(g.gap)}
              </button>
            );
          })
        : null}

      {selectedLayers.map((layer) => {
        const resolved = frame.shot ? resolveProjectedLayer(frame.shot.layers, layer.id, frame.localTimeSec) : null;
        const box = resolved ? projectTransformBounds(resolved.layer.transform, camera, viewportWidth, viewportHeight, resolved.parentWorld) : null;
        return (
          <div
            key={layer.id}
            data-ui="canvas.selection-box"
            data-layer-id={layer.id}
            style={{
              left: box?.left ?? 0,
              top: box?.top ?? 0,
              width: box?.width ?? 0,
              height: box?.height ?? 0,
              display: resolved?.visible && box ? undefined : 'none',
            }}
            className="pointer-events-none absolute border border-primary shadow-[0_0_0_1px_rgba(0,0,0,0.35)]"
          >
            {/* Optional Frame Layout Guide overlay (editor-only, never exported) */}
            {(() => {
              const guideStyle = buildLayoutGuideStyle(layer);
              return guideStyle ? (
                <div
                  data-ui="canvas.frame-layout-guide"
                  style={guideStyle}
                  className="pointer-events-none absolute inset-0"
                />
              ) : null;
            })()}

            {/* Dimension readout pill */}
            <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-xs bg-primary px-1.5 py-0.5 font-mono text-[9px] font-medium text-primary-contrast shadow-sm">
              {Math.round(layer.transform.width)} × {Math.round(layer.transform.height)}
            </div>

            {/* 8 Interactive Resize Handles (disabled when locked or Arrange-driven) */}
            {!layer.locked && !isArrangeActive(layer)
              ? handles.map((h) => (
                  <div
                    key={h.corner}
                    data-ui={`canvas.handle.${h.corner}`}
                    onPointerDown={(e) => beginResize(e, layer, h.corner)}
                    onPointerMove={moveResize}
                    onPointerUp={(e) => endResize(e, false)}
                    onPointerCancel={(e) => endResize(e, true)}
                    onLostPointerCapture={(e) => endResize(e, true)}
                    style={{ cursor: h.cursor }}
                    className={`pointer-events-auto absolute size-2 rounded-[1px] border border-primary bg-white shadow-xs ${h.className}`}
                  />
                ))
              : null}
          </div>
        );
      })}
    </div>
  );
}
