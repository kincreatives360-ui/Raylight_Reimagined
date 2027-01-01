import { useEffect, useRef, type PointerEvent } from 'react';
import * as THREE from 'three';
import { layerDragPlane, resolveProjectedLayer, worldDeltaToParent } from '@/engine/webgl/layer-projection';
import { clientToNdc } from '@/engine/webgl/GizmoController';
import { transformToEuler } from '@/engine/webgl/TransformEngine';
import {
  configureCompCamera,
  projectTransformBounds,
  type OrbitOffset,
} from '@/engine/webgl/CameraController';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import type { CompNode, LayerNode, Transform3D } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface SelectionOverlayProps {
  comp: CompNode;
  orbit: OrbitOffset;
  viewportWidth: number;
  viewportHeight: number;
  fullBleedMatte?: boolean;
}

type HandleCorner = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

function findLayerRecursive(layers: LayerNode[], id: string): LayerNode | null {
  for (const l of layers) {
    if (l.id === id) return l;
    if (l.children) {
      const found = findLayerRecursive(l.children, id);
      if (found) return found;
    }
  }
  return null;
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
  const overlayRef = useRef<HTMLDivElement>(null);

  const resizeRef = useRef<{
    layerId: string;
    shotId: string;
    pointerId: number;
    corner: HandleCorner;
    initial: Transform3D;
    camera: THREE.PerspectiveCamera;
    plane: THREE.Plane;
    parent: THREE.Matrix4;
    hit: THREE.Vector3;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && resizeRef.current) {
        e.stopPropagation();
        resizeRef.current = null;
        useDocumentStore.getState().abortTransaction();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (resizeRef.current) {
        resizeRef.current = null;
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

  if (selectedLayerIds.length === 0) return null;

  const selectedLayers = selectedLayerIds
    .map((id) => comp.shots.map((shot) => findLayerRecursive(shot.layers, id)).find(Boolean))
    .filter((l): l is LayerNode => Boolean(l && l.visible && l.type !== 'effects' && l.type !== 'audio'));

  if (selectedLayers.length === 0) return null;

  const beginResize = (e: PointerEvent<HTMLDivElement>, layer: LayerNode, corner: HandleCorner) => {
    if (e.button !== 0 || layer.locked) return;
    const shot = comp.shots.find((item) => findLayerRecursive(item.layers, layer.id));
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
    useDocumentStore.getState().beginTransaction(`Resize ${layer.name}`);
    resizeRef.current = {
      layerId: layer.id,
      shotId: shot.id,
      pointerId: e.pointerId,
      corner,
      initial: { ...layer.transform },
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

    if (r.initial.aspectLocked && (r.corner.length === 2)) {
      const ratio = r.initial.width / Math.max(1, r.initial.height);
      nextH = Math.max(16, Math.round(nextW / ratio));
      nextY = r.initial.y + (r.corner.includes('s') ? 1 : -1) * (nextH - r.initial.height) / 2;
    }

    const shift = new THREE.Vector3(
      (nextX - r.initial.x) * scale, -(nextY - r.initial.y) * scale, 0,
    ).applyEuler(transformToEuler(r.initial));

    useDocumentStore.getState().mutate('Resize layer', (draft) => {
      const c = draft.canvas.comps.find((item) => item.id === comp.id);
      const shot = c?.shots.find((item) => item.id === r.shotId);
      const target = shot ? findLayerRecursive(shot.layers, r.layerId) : null;
      if (target) {
        target.transform.width = nextW;
        target.transform.height = nextH;
        target.transform.x = r.initial.x + shift.x;
        target.transform.y = r.initial.y - shift.y;
        target.transform.z = r.initial.z + shift.z;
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

  return (
    <div ref={overlayRef} data-ui="canvas.selection-overlay" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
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
            {/* Dimension readout pill */}
            <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-xs bg-primary px-1.5 py-0.5 font-mono text-[9px] font-medium text-primary-contrast shadow-sm">
              {Math.round(layer.transform.width)} × {Math.round(layer.transform.height)}
            </div>

            {/* 8 Interactive Resize Handles */}
            {!layer.locked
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
