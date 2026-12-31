import { useEffect, useRef, type PointerEvent } from 'react';
import * as THREE from 'three';
import { evaluateLayerAtTime } from '@/engine/animation/evaluator';
import {
  computeCompMatteRect,
  configureCompCamera,
  type OrbitOffset,
} from '@/engine/webgl/CameraController';
import { findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import { transformToEuler } from '@/engine/webgl/TransformEngine';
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

function projectLayerBounds(
  layer: LayerNode,
  comp: CompNode,
  orbit: OrbitOffset,
  viewportW: number,
  viewportH: number,
  fullBleedMatte = false,
): { left: number; top: number; width: number; height: number } | null {
  if (viewportW <= 0 || viewportH <= 0) return null;
  const camera = new THREE.PerspectiveCamera();
  configureCompCamera(
    camera,
    comp.width,
    comp.height,
    comp.lensMm,
    orbit,
    undefined,
    fullBleedMatte ? { width: viewportW, height: viewportH, paddingPx: 12 } : undefined,
  );
  camera.updateMatrixWorld();

  const t = layer.transform;
  const scale = (t.scale ?? 100) / 100;
  const hw = (Math.max(16, t.width) * scale) / 2;
  const hh = (Math.max(16, t.height) * scale) / 2;
  const hd = (Math.max(0, t.depth) * scale) / 2;
  const euler = transformToEuler(t);
  const pos = new THREE.Vector3(t.x, -t.y, t.z);

  const corners = [
    new THREE.Vector3(-hw, -hh, -hd),
    new THREE.Vector3(hw, -hh, -hd),
    new THREE.Vector3(hw, hh, -hd),
    new THREE.Vector3(-hw, hh, -hd),
    new THREE.Vector3(-hw, -hh, hd),
    new THREE.Vector3(hw, -hh, hd),
    new THREE.Vector3(hw, hh, hd),
    new THREE.Vector3(-hw, hh, hd),
  ];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const c of corners) {
    c.applyEuler(euler).add(pos).project(camera);
    const sx = ((c.x + 1) / 2) * viewportW;
    const sy = ((1 - c.y) / 2) * viewportH;
    minX = Math.min(minX, sx);
    minY = Math.min(minY, sy);
    maxX = Math.max(maxX, sx);
    maxY = Math.max(maxY, sy);
  }

  if (!Number.isFinite(minX)) return null;
  return {
    left: minX,
    top: minY,
    width: Math.max(16, maxX - minX),
    height: Math.max(16, maxY - minY),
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
  const activeShotId = usePlaybackStore((s) => findActiveShot(comp, s.currentTime)?.id ?? null);
  const activeShot = comp.shots.find((shot) => shot.id === activeShotId) ?? null;
  const currentTime = usePlaybackStore.getState().currentTime;
  const overlayRef = useRef<HTMLDivElement>(null);

  const resizeRef = useRef<{
    layerId: string;
    corner: HandleCorner;
    startX: number;
    startY: number;
    initial: Transform3D;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && resizeRef.current) {
        resizeRef.current = null;
        useDocumentStore.getState().abortTransaction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!activeShot) return;
    const updateBounds = (timeSec: number) => {
      const root = overlayRef.current;
      if (!root) return;
      for (const layerId of selectedLayerIds) {
        const element = root.querySelector<HTMLDivElement>(`[data-layer-id="${CSS.escape(layerId)}"]`);
        if (!element) continue;
        const layer = findLayerRecursive(activeShot.layers, layerId);
        if (!layer || !layer.visible || layer.type === 'effects' || layer.type === 'audio') {
          element.style.display = 'none';
          continue;
        }
        const evaluated = evaluateLayerAtTime(layer, Math.max(0, timeSec - activeShot.startTime));
        const box = evaluated.visible
          ? projectLayerBounds(evaluated, comp, orbit, viewportWidth, viewportHeight, fullBleedMatte)
          : null;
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
    updateBounds(currentTime);
    return usePlaybackStore.getState().subscribeTime(updateBounds);
  }, [activeShot, comp, currentTime, fullBleedMatte, orbit, selectedLayerIds, viewportHeight, viewportWidth]);

  if (!activeShot || selectedLayerIds.length === 0) return null;

  const selectedLayers = selectedLayerIds
    .map((id) => findLayerRecursive(activeShot.layers, id))
    .filter((l): l is LayerNode => Boolean(l && l.visible && l.type !== 'effects' && l.type !== 'audio'));

  if (selectedLayers.length === 0) return null;

  const matte = fullBleedMatte
    ? computeCompMatteRect(viewportWidth, viewportHeight, comp.width, comp.height, 12)
    : { width: viewportWidth, height: viewportHeight };
  const pxToWorldX = comp.width / Math.max(1, matte.width);
  const pxToWorldY = comp.height / Math.max(1, matte.height);

  const beginResize = (e: PointerEvent<HTMLDivElement>, layer: LayerNode, corner: HandleCorner) => {
    if (e.button !== 0 || layer.locked) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    useDocumentStore.getState().beginTransaction(`Resize ${layer.name}`);
    resizeRef.current = {
      layerId: layer.id,
      corner,
      startX: e.clientX,
      startY: e.clientY,
      initial: { ...layer.transform },
    };
  };

  const moveResize = (e: PointerEvent<HTMLDivElement>) => {
    const r = resizeRef.current;
    if (!r) return;
    e.stopPropagation();
    const dx = (e.clientX - r.startX) * pxToWorldX;
    const dy = (e.clientY - r.startY) * pxToWorldY;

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
    }

    useDocumentStore.getState().mutate('Resize layer', (draft) => {
      const c = draft.canvas.comps.find((item) => item.id === comp.id);
      const shot = c ? findActiveShot(c, usePlaybackStore.getState().currentTime) : null;
      const target = shot ? findLayerRecursive(shot.layers, r.layerId) : null;
      if (target) {
        target.transform.width = nextW;
        target.transform.height = nextH;
        target.transform.x = nextX;
        target.transform.y = nextY;
      }
    });
  };

  const endResize = (e: PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!resizeRef.current) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    resizeRef.current = null;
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

  const localTimeSec = Math.max(0, currentTime - activeShot.startTime);

  return (
    <div ref={overlayRef} data-ui="canvas.selection-overlay" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {selectedLayers.map((layer) => {
        const evaluated = evaluateLayerAtTime(layer, localTimeSec);
        const box = projectLayerBounds(evaluated, comp, orbit, viewportWidth, viewportHeight, fullBleedMatte);
        if (!box) return null;
        return (
          <div
            key={layer.id}
            data-ui="canvas.selection-box"
            data-layer-id={layer.id}
            style={{
              left: box.left,
              top: box.top,
              width: box.width,
              height: box.height,
              display: evaluated.visible ? undefined : 'none',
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
