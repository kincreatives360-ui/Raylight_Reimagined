import { useEffect, useRef, useState, type PointerEvent } from 'react';
import * as THREE from 'three';
import { getDynamicResizeCursor, getDynamicRotateCursor } from '@/components/canvas/overlay-cursors';
import { applyFrameResizeConstraints } from '@/engine/layout/auto-layout';
import { detectSmartSelection } from '@/engine/tools/selection-geometry';
import { applySmartSelectionGapInShot, scaleLayerProportionally } from '@/engine/tools/selection-ops';
import {
  configureCompCamera,
  projectTransformBounds,
  type OrbitOffset,
} from '@/engine/webgl/CameraController';
import { documentToWorld } from '@/engine/webgl/camera-coordinates';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { clientToNdc } from '@/engine/webgl/GizmoController';
import { layerDragPlane, resolveProjectedLayer, worldDeltaToParent } from '@/engine/webgl/layer-projection';
import {
  computeCornerRadiusFromLocalPoint,
  computeLineEndpointDrag,
  projectLayerOverlayQuad,
  type ProjectedOverlayQuad,
  type ScreenPoint,
} from '@/engine/webgl/shape-overlay-projection';
import { transformToEuler } from '@/engine/webgl/TransformEngine';
import { clonePlain } from '@/lib/clone-plain';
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
type RadiusCornerKey = 'tl' | 'tr' | 'br' | 'bl';

function formatDim(val: number): string {
  const rounded = Math.round(val * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function quadToPointsAttr(q: ProjectedOverlayQuad): string {
  return q.corners.map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`).join(' ');
}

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
 * Interactive 3D perspective selection overlay matching live Raylight 1-to-1:
 * - True 3D perspective `<polygon>` quad + 4 individually rotated `9×9` corner resize handles
 * - Invisible edge resize hit-zones & outside-corner rotation hit-zones with dynamic rotated SVG cursors
 * - Rectangle-only 3D-projected `10×10` circular corner-radius drag handles with live numeric pill
 * - Line & Arrow 3D-plane endpoint dragging with horizontal/vertical pink alignment guides
 * - Rotated `W × H` pill below the projected bottom edge, updated imperatively at 60fps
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
  const designSystemDoc = useDocumentStore((s) => s.document);
  const overlayRef = useRef<HTMLDivElement>(null);

  const [dragBadge, setDragBadge] = useState<{ x: number; y: number; text: string } | null>(null);
  const [lineSnapGuide, setLineSnapGuide] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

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
    layerType: LayerNode['type'];
    initial: Transform3D;
    initialLayer: LayerNode;
    isScaleTool: boolean;
    camera: THREE.PerspectiveCamera;
    plane: THREE.Plane;
    parent: THREE.Matrix4;
    hit: THREE.Vector3;
    originWorld: THREE.Vector3;
  } | null>(null);

  const rotateRef = useRef<{
    layerId: string;
    shotId: string;
    pointerId: number;
    initial: Transform3D;
    startAngleRad: number;
    camera: THREE.PerspectiveCamera;
    plane: THREE.Plane;
    parent: THREE.Matrix4;
    originWorld: THREE.Vector3;
  } | null>(null);

  const radiusRef = useRef<{
    layerId: string;
    shotId: string;
    pointerId: number;
    corner: RadiusCornerKey;
    initial: Transform3D;
    individualMode: boolean;
    camera: THREE.PerspectiveCamera;
    plane: THREE.Plane;
    parent: THREE.Matrix4;
    originWorld: THREE.Vector3;
  } | null>(null);

  const cancelAllDrags = () => {
    const hadAny = Boolean(resizeRef.current || rotateRef.current || radiusRef.current || gapDragRef.current);
    resizeRef.current = null;
    rotateRef.current = null;
    radiusRef.current = null;
    gapDragRef.current = null;
    setDragBadge(null);
    setLineSnapGuide(null);
    if (hadAny) useDocumentStore.getState().abortTransaction();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        (resizeRef.current || rotateRef.current || radiusRef.current || gapDragRef.current)
      ) {
        e.stopPropagation();
        cancelAllDrags();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      cancelAllDrags();
    };
  }, []);

  // Imperative 60fps preview-time sync: updates SVG quad, corner handles, edge lines, rotate zones,
  // Rectangle corner-radius dots, and rotated W x H pill without triggering React re-renders.
  useEffect(() => {
    const updateBounds = (timeSec: number) => {
      const frame = resolveCameraFrame(comp, timeSec);
      const frameShot = frame.shot;
      const camera = new THREE.PerspectiveCamera();
      configureCompCamera(
        camera,
        comp.width,
        comp.height,
        comp.lensMm,
        orbit,
        frame.camera,
        fullBleedMatte ? { width: viewportWidth, height: viewportHeight, paddingPx: 12 } : undefined,
      );
      const root = overlayRef.current;
      if (!root) return;

      for (const layerId of selectedLayerIds) {
        const escaped = CSS.escape(layerId);
        const groupEl = root.querySelector<HTMLElement>(`[data-layer-id="${escaped}"]`);
        if (!groupEl) continue;

        const resolved = frameShot ? resolveProjectedLayer(frameShot.layers, layerId, frame.localTimeSec) : null;
        if (!resolved || !resolved.visible || resolved.layer.type === 'effects' || resolved.layer.type === 'audio') {
          groupEl.style.display = 'none';
          continue;
        }
        const quad = projectLayerOverlayQuad(
          resolved.layer.transform,
          camera,
          viewportWidth,
          viewportHeight,
          resolved.parentWorld,
          resolved.layer.cornerRadius,
          resolved.layer.individualCorners ? resolved.layer.cornerRadii : undefined,
        );
        if (!quad) {
          groupEl.style.display = 'none';
          continue;
        }
        groupEl.style.display = '';

        const poly = groupEl.querySelector<SVGPolygonElement>('[data-overlay-poly]');
        if (poly) poly.setAttribute('points', quadToPointsAttr(quad));

        const cornerKeys: ReadonlyArray<'nw' | 'ne' | 'se' | 'sw'> = ['nw', 'ne', 'se', 'sw'];
        cornerKeys.forEach((ck, idx) => {
          const c = quad.corners[idx];
          const rectEl = groupEl.querySelector<SVGRectElement>(`[data-corner-handle="${ck}"]`);
          if (rectEl) {
            rectEl.setAttribute('x', (c.x - 4.5).toFixed(2));
            rectEl.setAttribute('y', (c.y - 4.5).toFixed(2));
            rectEl.setAttribute('transform', `rotate(${quad.cornerAnglesDeg[idx].toFixed(2)} ${c.x.toFixed(2)} ${c.y.toFixed(2)})`);
          }
          const rotEl = groupEl.querySelector<SVGCircleElement>(`[data-rotate-handle="${ck}"]`);
          if (rotEl) {
            const rp = quad.rotatePoints[idx];
            rotEl.setAttribute('cx', rp.x.toFixed(2));
            rotEl.setAttribute('cy', rp.y.toFixed(2));
          }
        });

        const edgePairs: ReadonlyArray<[string, number, number]> = [
          ['n', 0, 1],
          ['e', 1, 2],
          ['s', 3, 2],
          ['w', 0, 3],
        ];
        edgePairs.forEach(([ek, i0, i1]) => {
          const lineEl = groupEl.querySelector<SVGLineElement>(`[data-edge-handle="${ek}"]`);
          if (lineEl) {
            lineEl.setAttribute('x1', quad.corners[i0].x.toFixed(2));
            lineEl.setAttribute('y1', quad.corners[i0].y.toFixed(2));
            lineEl.setAttribute('x2', quad.corners[i1].x.toFixed(2));
            lineEl.setAttribute('y2', quad.corners[i1].y.toFixed(2));
          }
        });

        const radiusKeys: readonly RadiusCornerKey[] = ['tl', 'tr', 'br', 'bl'];
        radiusKeys.forEach((rk, idx) => {
          const dot = groupEl.querySelector<HTMLDivElement>(`[data-radius-dot="${rk}"]`);
          if (dot) {
            dot.style.left = `${quad.radiusDots[idx].x}px`;
            dot.style.top = `${quad.radiusDots[idx].y}px`;
          }
        });

        const pillEl = groupEl.querySelector<HTMLDivElement>('[data-dim-pill]');
        if (pillEl) {
          pillEl.style.left = `${quad.pillPos.x}px`;
          pillEl.style.top = `${quad.pillPos.y}px`;
          pillEl.style.transform = `translateX(-50%) rotate(${quad.bottomEdgeRad.toFixed(5)}rad)`;
          pillEl.textContent = `${formatDim(resolved.layer.transform.width)} × ${formatDim(resolved.layer.transform.height)}`;
        }

        const guideEl = groupEl.querySelector<HTMLDivElement>('[data-ui="canvas.frame-layout-guide"]');
        if (guideEl) {
          const box = projectTransformBounds(
            resolved.layer.transform,
            camera,
            viewportWidth,
            viewportHeight,
            resolved.parentWorld,
          );
          if (box) {
            guideEl.style.left = `${box.left}px`;
            guideEl.style.top = `${box.top}px`;
            guideEl.style.width = `${box.width}px`;
            guideEl.style.height = `${box.height}px`;
          }
        }
      }
    };

    updateBounds(usePlaybackStore.getState().getPreviewTime());
    return usePlaybackStore.getState().subscribePreviewTime(updateBounds);
  }, [
    comp,
    designSystemDoc.components,
    designSystemDoc.componentSets,
    designSystemDoc.paintStyles,
    designSystemDoc.textStyles,
    designSystemDoc.variableCollections,
    designSystemDoc.variables,
    fullBleedMatte,
    orbit,
    selectedLayerIds,
    viewportHeight,
    viewportWidth,
  ]);

  if (eyedropperActive || selectedLayerIds.length === 0) return null;

  const selectedLayers = selectedLayerIds
    .map((id) => comp.shots.map((shot) => findLayerById(shot.layers, id)).find(Boolean))
    .filter((l): l is LayerNode => Boolean(l && l.visible && l.type !== 'effects' && l.type !== 'audio'));

  if (selectedLayers.length === 0) return null;

  const buildDragPlaneContext = (layer: LayerNode, clientX: number, clientY: number) => {
    const shot = comp.shots.find((item) => findLayerById(item.layers, layer.id));
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!shot || !rect || !rect.width || !rect.height) return null;
    const frame = resolveCameraFrame(comp, usePlaybackStore.getState().getPreviewTime());
    if (frame.shot?.id !== shot.id) return null;
    const resolved = resolveProjectedLayer(shot.layers, layer.id, frame.localTimeSec);
    if (!resolved) return null;
    const camera = new THREE.PerspectiveCamera();
    configureCompCamera(
      camera,
      comp.width,
      comp.height,
      comp.lensMm,
      orbit,
      frame.camera,
      fullBleedMatte ? { width: viewportWidth, height: viewportHeight, paddingPx: 12 } : undefined,
    );
    const plane = layerDragPlane(resolved.layer.transform, resolved.parentWorld);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(clientToNdc(clientX, clientY, rect), camera);
    const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit) return null;
    const originWorld = documentToWorld(
      resolved.layer.transform.x,
      resolved.layer.transform.y,
      resolved.layer.transform.z,
    ).applyMatrix4(resolved.parentWorld);
    return { shot, rect, resolved, camera, plane, hit, originWorld };
  };

  // --- 1. Corner & Edge Resize (plus Line/Arrow 3D-plane endpoint drag) ---
  const beginResize = (e: PointerEvent<Element>, layer: LayerNode, corner: HandleCorner) => {
    if (e.button !== 0 || layer.locked || isArrangeActive(layer) || activeTool === 'tilt') return;
    if (resizeRef.current || rotateRef.current || radiusRef.current) return;
    const ctx = buildDragPlaneContext(layer, e.clientX, e.clientY);
    if (!ctx) return;

    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const isScaleTool = activeTool === 'scale';
    useDocumentStore.getState().beginTransaction(`${isScaleTool ? 'Scale' : 'Resize'} ${layer.name}`);
    resizeRef.current = {
      layerId: layer.id,
      shotId: ctx.shot.id,
      pointerId: e.pointerId,
      corner,
      layerType: layer.type,
      initial: { ...ctx.resolved.layer.transform },
      initialLayer: clonePlain(layer),
      isScaleTool,
      camera: ctx.camera,
      plane: ctx.plane,
      parent: ctx.resolved.parentWorld,
      hit: ctx.hit,
      originWorld: ctx.originWorld,
    };
  };

  const moveResize = (e: PointerEvent<Element>) => {
    const r = resizeRef.current;
    if (!r || r.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(clientToNdc(e.clientX, e.clientY, rect), r.camera);
    const hit = ray.ray.intersectPlane(r.plane, new THREE.Vector3());
    if (!hit) return;

    const invRot = new THREE.Quaternion().setFromEuler(transformToEuler(r.initial)).invert();

    // Line & Arrow endpoint drag keeps opposite endpoint anchored in 3D plane
    if ((r.layerType === 'line' || r.layerType === 'arrow') && !r.isScaleTool) {
      const localFromCenter = worldDeltaToParent(hit.clone().sub(r.originWorld), r.parent).applyQuaternion(invRot);
      const which: 'start' | 'end' = r.corner === 'nw' || r.corner === 'sw' || r.corner === 'w' ? 'start' : 'end';
      const next = computeLineEndpointDrag(
        r.initial,
        which,
        { x: localFromCenter.x, y: localFromCenter.y },
        e.shiftKey,
      );
      if (next.snappedHorizontal || next.snappedVertical) {
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        setLineSnapGuide(
          next.snappedHorizontal
            ? { x1: 0, y1: py, x2: rect.width, y2: py }
            : { x1: px, y1: 0, x2: px, y2: rect.height },
        );
      } else {
        setLineSnapGuide(null);
      }
      useDocumentStore.getState().mutate('Adjust line endpoint', (draft) => {
        const c = draft.canvas.comps.find((item) => item.id === comp.id);
        const shot = c?.shots.find((item) => item.id === r.shotId);
        const target = shot ? findLayerById(shot.layers, r.layerId) : null;
        if (!target) return;
        target.transform.x = next.x;
        target.transform.y = next.y;
        target.transform.z = next.z;
        target.transform.width = next.width;
        target.transform.rotation = next.rotation;
      });
      return;
    }

    const local = worldDeltaToParent(hit.sub(r.hit), r.parent).applyQuaternion(invRot);
    const scale = Math.max(0.001, (r.initial.scale ?? 100) / 100);
    const dx = local.x / scale;
    const dy = -local.y / scale;

    let nextW = r.initial.width;
    let nextH = r.initial.height;
    let nextX = r.initial.x;
    let nextY = r.initial.y;

    if (r.corner.includes('e')) {
      nextW = Math.max(16, Math.round(r.initial.width + dx));
      nextX = r.initial.x + (nextW - r.initial.width) / 2;
    } else if (r.corner.includes('w')) {
      nextW = Math.max(16, Math.round(r.initial.width - dx));
      nextX = r.initial.x - (nextW - r.initial.width) / 2;
    }

    if (r.corner.includes('s')) {
      nextH = Math.max(16, Math.round(r.initial.height + dy));
      nextY = r.initial.y + (nextH - r.initial.height) / 2;
    } else if (r.corner.includes('n')) {
      nextH = Math.max(16, Math.round(r.initial.height - dy));
      nextY = r.initial.y - (nextH - r.initial.height) / 2;
    }

    const preserveAspect = r.isScaleTool || (r.corner.length === 2 && (r.initial.aspectLocked || e.shiftKey));
    if (preserveAspect) {
      const ratio = r.initial.width / Math.max(1, r.initial.height);
      if (r.corner === 'n' || r.corner === 's') {
        nextW = Math.max(16, Math.round(nextH * ratio));
      } else {
        nextH = Math.max(16, Math.round(nextW / ratio));
        nextY =
          r.initial.y +
          (r.corner.includes('s') ? 1 : r.corner.includes('n') ? -1 : 0) * ((nextH - r.initial.height) / 2);
      }
    }

    const shift = new THREE.Vector3(
      (nextX - r.initial.x) * scale,
      -(nextY - r.initial.y) * scale,
      0,
    ).applyEuler(transformToEuler(r.initial));

    useDocumentStore.getState().mutate(r.isScaleTool ? 'Scale layer' : 'Resize layer', (draft) => {
      const c = draft.canvas.comps.find((item) => item.id === comp.id);
      const shot = c?.shots.find((item) => item.id === r.shotId);
      const target = shot ? findLayerById(shot.layers, r.layerId) : null;
      if (!target) return;
      if (r.isScaleTool) {
        const factor = nextW / Math.max(1, r.initial.width);
        Object.assign(target, clonePlain(r.initialLayer));
        scaleLayerProportionally(target, factor);
        target.transform.x = r.initial.x + shift.x;
        target.transform.y = r.initial.y - shift.y;
        target.transform.z = r.initial.z + shift.z;
        return;
      }
      const prevW = target.transform.width;
      const prevH = target.transform.height;
      target.transform.width = nextW;
      target.transform.height = nextH;
      target.transform.x = Math.round((r.initial.x + shift.x) * 10) / 10;
      target.transform.y = Math.round((r.initial.y - shift.y) * 10) / 10;
      target.transform.z = Math.round((r.initial.z + shift.z) * 10) / 10;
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
    });
  };

  const endResize = (e: PointerEvent<Element>, cancelled = false) => {
    if (!resizeRef.current || resizeRef.current.pointerId !== e.pointerId) return;
    resizeRef.current = null;
    setLineSnapGuide(null);
    e.stopPropagation();
    if ((e.currentTarget as Element).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    }
    if (cancelled) useDocumentStore.getState().abortTransaction();
    else useDocumentStore.getState().commitTransaction();
  };

  // --- 2. Outside-Corner 3D-Plane Rotation ---
  const beginRotate = (e: PointerEvent<Element>, layer: LayerNode) => {
    if (e.button !== 0 || layer.locked || isArrangeActive(layer) || activeTool === 'tilt') return;
    if (resizeRef.current || rotateRef.current || radiusRef.current) return;
    const ctx = buildDragPlaneContext(layer, e.clientX, e.clientY);
    if (!ctx) return;

    const invRot = new THREE.Quaternion().setFromEuler(transformToEuler(ctx.resolved.layer.transform)).invert();
    const localHit = worldDeltaToParent(ctx.hit.clone().sub(ctx.originWorld), ctx.resolved.parentWorld).applyQuaternion(invRot);
    const startAngleRad = Math.atan2(-localHit.y, localHit.x);

    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    useDocumentStore.getState().beginTransaction(`Rotate ${layer.name}`);
    rotateRef.current = {
      layerId: layer.id,
      shotId: ctx.shot.id,
      pointerId: e.pointerId,
      initial: { ...ctx.resolved.layer.transform },
      startAngleRad,
      camera: ctx.camera,
      plane: ctx.plane,
      parent: ctx.resolved.parentWorld,
      originWorld: ctx.originWorld,
    };
  };

  const moveRotate = (e: PointerEvent<Element>) => {
    const rot = rotateRef.current;
    if (!rot || rot.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(clientToNdc(e.clientX, e.clientY, rect), rot.camera);
    const hit = ray.ray.intersectPlane(rot.plane, new THREE.Vector3());
    if (!hit) return;

    const invRot = new THREE.Quaternion().setFromEuler(transformToEuler(rot.initial)).invert();
    const localHit = worldDeltaToParent(hit.sub(rot.originWorld), rot.parent).applyQuaternion(invRot);
    const curAngleRad = Math.atan2(-localHit.y, localHit.x);
    let deltaDeg = THREE.MathUtils.radToDeg(curAngleRad - rot.startAngleRad);
    if (deltaDeg > 180) deltaDeg -= 360;
    if (deltaDeg < -180) deltaDeg += 360;

    let nextRot = rot.initial.rotation + deltaDeg;
    if (e.shiftKey) {
      nextRot = Math.round(nextRot / 15) * 15;
    } else {
      nextRot = Math.round(nextRot * 10) / 10;
    }
    while (nextRot > 180) nextRot -= 360;
    while (nextRot <= -180) nextRot += 360;

    setDragBadge({
      x: e.clientX - rect.left + 16,
      y: e.clientY - rect.top - 16,
      text: `${Math.round(nextRot)}°`,
    });

    useDocumentStore.getState().mutate('Rotate layer', (draft) => {
      const c = draft.canvas.comps.find((item) => item.id === comp.id);
      const shot = c?.shots.find((item) => item.id === rot.shotId);
      const target = shot ? findLayerById(shot.layers, rot.layerId) : null;
      if (target) target.transform.rotation = nextRot;
    });
  };

  const endRotate = (e: PointerEvent<Element>, cancelled = false) => {
    if (!rotateRef.current || rotateRef.current.pointerId !== e.pointerId) return;
    rotateRef.current = null;
    setDragBadge(null);
    e.stopPropagation();
    if ((e.currentTarget as Element).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    }
    if (cancelled) useDocumentStore.getState().abortTransaction();
    else useDocumentStore.getState().commitTransaction();
  };

  // --- 3. Rectangle Corner-Radius Interactive Dot Drag (in 3D plane!) ---
  const beginCornerRadius = (e: PointerEvent<HTMLDivElement>, layer: LayerNode, corner: RadiusCornerKey) => {
    if (e.button !== 0 || layer.locked || activeTool === 'tilt') return;
    if (resizeRef.current || rotateRef.current || radiusRef.current) return;
    const ctx = buildDragPlaneContext(layer, e.clientX, e.clientY);
    if (!ctx) return;

    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    useDocumentStore.getState().beginTransaction('Adjust corner radius');
    radiusRef.current = {
      layerId: layer.id,
      shotId: ctx.shot.id,
      pointerId: e.pointerId,
      corner,
      initial: { ...ctx.resolved.layer.transform },
      individualMode: Boolean(layer.individualCorners || e.altKey),
      camera: ctx.camera,
      plane: ctx.plane,
      parent: ctx.resolved.parentWorld,
      originWorld: ctx.originWorld,
    };
  };

  const moveCornerRadius = (e: PointerEvent<HTMLDivElement>) => {
    const rd = radiusRef.current;
    if (!rd || rd.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(clientToNdc(e.clientX, e.clientY, rect), rd.camera);
    const hit = ray.ray.intersectPlane(rd.plane, new THREE.Vector3());
    if (!hit) return;

    const invRot = new THREE.Quaternion().setFromEuler(transformToEuler(rd.initial)).invert();
    const localHit = worldDeltaToParent(hit.sub(rd.originWorld), rd.parent).applyQuaternion(invRot);
    const nextPct = computeCornerRadiusFromLocalPoint(
      rd.initial.width,
      rd.initial.height,
      rd.initial.scale ?? 100,
      rd.corner,
      localHit.x,
      localHit.y,
    );

    const maxPx = Math.min(rd.initial.width, rd.initial.height) * 0.5;
    const approxPx = Math.round((nextPct / 100) * maxPx);
    setDragBadge({
      x: e.clientX - rect.left + 14,
      y: e.clientY - rect.top - 14,
      text: `${approxPx} (${nextPct}%)`,
    });

    const singleCorner = rd.individualMode || e.altKey;
    useDocumentStore.getState().mutate('Adjust corner radius', (draft) => {
      const c = draft.canvas.comps.find((item) => item.id === comp.id);
      const shot = c?.shots.find((item) => item.id === rd.shotId);
      const target = shot ? findLayerById(shot.layers, rd.layerId) : null;
      if (!target) return;
      if (singleCorner) {
        target.individualCorners = true;
        const prev = target.cornerRadii ?? {
          tl: target.cornerRadius,
          tr: target.cornerRadius,
          br: target.cornerRadius,
          bl: target.cornerRadius,
        };
        const next = { ...prev, [rd.corner]: nextPct };
        target.cornerRadii = next;
        target.cornerRadius = Math.round((next.tl + next.tr + next.br + next.bl) / 4);
      } else {
        target.cornerRadius = nextPct;
        target.cornerRadii = { tl: nextPct, tr: nextPct, br: nextPct, bl: nextPct };
      }
    });
  };

  const endCornerRadius = (e: PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!radiusRef.current || radiusRef.current.pointerId !== e.pointerId) return;
    radiusRef.current = null;
    setDragBadge(null);
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (cancelled) useDocumentStore.getState().abortTransaction();
    else useDocumentStore.getState().commitTransaction();
  };

  const frame = resolveCameraFrame(comp, usePlaybackStore.getState().getPreviewTime());
  const camera = new THREE.PerspectiveCamera();
  configureCompCamera(
    camera,
    comp.width,
    comp.height,
    comp.lensMm,
    orbit,
    frame.camera,
    fullBleedMatte ? { width: viewportWidth, height: viewportHeight, paddingPx: 12 } : undefined,
  );

  // Smart Selection only applies to 2+ sibling layers sharing a non-Auto-Layout parent coordinate space
  const sharedParentInfo = (() => {
    if (!frame.shot || selectedLayers.length < 2) return null;
    const firstParent = findParentLayerById(frame.shot.layers, selectedLayers[0].id);
    const firstParentId = firstParent?.id ?? null;
    const allSameParent = selectedLayers.every(
      (l) => (findParentLayerById(frame.shot!.layers, l.id)?.id ?? null) === firstParentId,
    );
    if (!allSameParent) return null;
    const isAutoLayoutParent = firstParent?.type === 'frame' && Boolean(firstParent.autoLayout?.enabled);
    if (isAutoLayoutParent && selectedLayers.some((l) => l.autoLayoutChild?.placement !== 'ignore')) {
      return null;
    }
    const resolvedLayers: LayerNode[] = [];
    let parentWorld = new THREE.Matrix4();
    for (let i = 0; i < selectedLayers.length; i++) {
      const proj = resolveProjectedLayer(frame.shot.layers, selectedLayers[i].id, frame.localTimeSec);
      if (i === 0 && proj) parentWorld = proj.parentWorld;
      resolvedLayers.push(proj?.layer ?? selectedLayers[i]);
    }
    return { parentWorld, resolvedLayers };
  })();

  const smartRun = sharedParentInfo ? detectSmartSelection(sharedParentInfo.resolvedLayers) : null;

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

  const handlesInteractive = activeTool !== 'tilt';

  return (
    <div ref={overlayRef} data-ui="canvas.selection-overlay" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {/* Horizontal / Vertical Pink Snap Guide during Line/Arrow endpoint drag */}
      {lineSnapGuide ? (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible">
          <line
            x1={lineSnapGuide.x1}
            y1={lineSnapGuide.y1}
            x2={lineSnapGuide.x2}
            y2={lineSnapGuide.y2}
            stroke="#ff2e93"
            strokeWidth="1"
          />
        </svg>
      ) : null}

      {/* Smart Selection interactive spacing handles when 2+ sibling layers form a row/column run */}
      {smartRun && sharedParentInfo && frame.shot && handlesInteractive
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

      {/* Per-layer 3D perspective SVG quad, 4 corner handles, edge/rotate hit-zones, corner-radius dots & W x H pill */}
      {selectedLayers.map((layer) => {
        const resolved = frame.shot ? resolveProjectedLayer(frame.shot.layers, layer.id, frame.localTimeSec) : null;
        const t = resolved?.layer.transform ?? layer.transform;
        const quad = resolved
          ? projectLayerOverlayQuad(
              t,
              camera,
              viewportWidth,
              viewportHeight,
              resolved.parentWorld,
              resolved.layer.cornerRadius,
              resolved.layer.individualCorners ? resolved.layer.cornerRadii : undefined,
            )
          : null;
        const guideBox =
          resolved && layer.type === 'frame' && layer.layoutGuide?.enabled
            ? projectTransformBounds(t, camera, viewportWidth, viewportHeight, resolved.parentWorld)
            : null;
        const guideStyle = buildLayoutGuideStyle(layer);

        const canEditHandles = handlesInteractive && !layer.locked && !isArrangeActive(layer);
        const isLineOrArrow = layer.type === 'line' || layer.type === 'arrow';
        const showRadiusDots =
          layer.type === 'rectangle' &&
          !layer.vectorGeometry &&
          !layer.vectorPoints?.length &&
          canEditHandles &&
          activeTool !== 'scale' &&
          selectedLayers.length === 1;

        const cornerConfigs: ReadonlyArray<{
          key: 'nw' | 'ne' | 'se' | 'sw';
          idx: number;
          nativeCursor: 'nwse-resize' | 'nesw-resize';
        }> = [
          { key: 'nw', idx: 0, nativeCursor: 'nwse-resize' },
          { key: 'ne', idx: 1, nativeCursor: 'nesw-resize' },
          { key: 'se', idx: 2, nativeCursor: 'nwse-resize' },
          { key: 'sw', idx: 3, nativeCursor: 'nesw-resize' },
        ];

        const edgeConfigs: ReadonlyArray<{
          key: 'n' | 'e' | 's' | 'w';
          i0: number;
          i1: number;
          edgeIdx: number;
          nativeCursor: 'ns-resize' | 'ew-resize';
        }> = [
          { key: 'n', i0: 0, i1: 1, edgeIdx: 0, nativeCursor: 'ns-resize' },
          { key: 'e', i0: 1, i1: 2, edgeIdx: 1, nativeCursor: 'ew-resize' },
          { key: 's', i0: 3, i1: 2, edgeIdx: 2, nativeCursor: 'ns-resize' },
          { key: 'w', i0: 0, i1: 3, edgeIdx: 3, nativeCursor: 'ew-resize' },
        ];

        const radiusKeys: readonly RadiusCornerKey[] = ['tl', 'tr', 'br', 'bl'];

        return (
          <div
            key={layer.id}
            data-ui="canvas.selection-box"
            data-layer-id={layer.id}
            style={{ display: resolved?.visible && quad ? undefined : 'none' }}
            className="pointer-events-none absolute inset-0"
          >
            {/* Optional Frame Layout Guide overlay (editor-only, never exported) */}
            {guideStyle && guideBox ? (
              <div
                data-ui="canvas.frame-layout-guide"
                style={{
                  ...guideStyle,
                  left: guideBox.left,
                  top: guideBox.top,
                  width: guideBox.width,
                  height: guideBox.height,
                }}
                className="pointer-events-none absolute"
              />
            ) : null}

            {/* Primary 3D Perspective Quad SVG + 4 Rotated Corner Handles + Invisible Edge/Rotate Zones */}
            {quad ? (
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              >
                <g>
                  <polygon
                    data-overlay-poly="true"
                    points={quadToPointsAttr(quad)}
                    fill="none"
                    stroke="var(--primary)"
                    strokeWidth="1.5"
                  />

                  {/* Invisible edge resize hit-zones (disabled on thin Line/Arrow so endpoints win) */}
                  {canEditHandles && !isLineOrArrow
                    ? edgeConfigs.map((ec) => {
                        const p0: ScreenPoint = quad.corners[ec.i0];
                        const p1: ScreenPoint = quad.corners[ec.i1];
                        const edgeCursor = getDynamicResizeCursor(
                          quad.edgeAnglesDeg[ec.edgeIdx],
                          quad.isTiltedOrRotated,
                          ec.nativeCursor,
                        );
                        return (
                          <line
                            key={ec.key}
                            data-edge-handle={ec.key}
                            data-ui={`canvas.handle.${ec.key}`}
                            x1={p0.x}
                            y1={p0.y}
                            x2={p1.x}
                            y2={p1.y}
                            stroke="transparent"
                            strokeWidth="12"
                            style={{ cursor: edgeCursor, pointerEvents: 'stroke' }}
                            onPointerDown={(e) => beginResize(e, layer, ec.key)}
                            onPointerMove={moveResize}
                            onPointerUp={(e) => endResize(e, false)}
                            onPointerCancel={(e) => endResize(e, true)}
                            onLostPointerCapture={(e) => endResize(e, true)}
                          />
                        );
                      })
                    : null}

                  {/* Outside-corner rotation hit-zones with Raylight dynamic curved rotation SVG cursors */}
                  {canEditHandles
                    ? cornerConfigs.map((cc) => {
                        const rp = quad.rotatePoints[cc.idx];
                        const rotCursor = getDynamicRotateCursor(quad.rotateAnglesDeg[cc.idx]);
                        return (
                          <circle
                            key={`rot-${cc.key}`}
                            data-rotate-handle={cc.key}
                            data-ui={`canvas.handle.rotate-${cc.key}`}
                            cx={rp.x}
                            cy={rp.y}
                            r="11"
                            fill="transparent"
                            style={{ cursor: rotCursor, pointerEvents: 'auto' }}
                            onPointerDown={(e) => beginRotate(e, layer)}
                            onPointerMove={moveRotate}
                            onPointerUp={(e) => endRotate(e, false)}
                            onPointerCancel={(e) => endRotate(e, true)}
                            onLostPointerCapture={(e) => endRotate(e, true)}
                          />
                        );
                      })
                    : null}

                  {/* 4 Corner Resize Handles (9x9 white square, 1.5px var(--primary), individually rotated) */}
                  {!layer.locked && !isArrangeActive(layer)
                    ? cornerConfigs.map((cc) => {
                        const c = quad.corners[cc.idx];
                        const angle = quad.cornerAnglesDeg[cc.idx];
                        const cursorAngle = isLineOrArrow
                          ? (quad.bottomEdgeRad * 180) / Math.PI
                          : quad.rotateAnglesDeg[cc.idx];
                        const cornerCursor = getDynamicResizeCursor(
                          cursorAngle,
                          quad.isTiltedOrRotated || isLineOrArrow,
                          cc.nativeCursor,
                        );
                        return (
                          <rect
                            key={cc.key}
                            data-corner-handle={cc.key}
                            data-ui={`canvas.handle.${cc.key}`}
                            x={c.x - 4.5}
                            y={c.y - 4.5}
                            width="9"
                            height="9"
                            fill="#ffffff"
                            stroke="var(--primary)"
                            strokeWidth="1.5"
                            transform={`rotate(${angle.toFixed(2)} ${c.x.toFixed(2)} ${c.y.toFixed(2)})`}
                            style={{
                              cursor: canEditHandles ? cornerCursor : 'default',
                              pointerEvents: canEditHandles ? 'auto' : 'none',
                            }}
                            onPointerDown={canEditHandles ? (e) => beginResize(e, layer, cc.key) : undefined}
                            onPointerMove={canEditHandles ? moveResize : undefined}
                            onPointerUp={canEditHandles ? (e) => endResize(e, false) : undefined}
                            onPointerCancel={canEditHandles ? (e) => endResize(e, true) : undefined}
                            onLostPointerCapture={canEditHandles ? (e) => endResize(e, true) : undefined}
                          />
                        );
                      })
                    : null}
                </g>
              </svg>
            ) : null}

            {/* Rectangle-only 3D-projected Corner-Radius Handles (4 x 10x10 circular white/blue dots) */}
            {quad && showRadiusDots
              ? radiusKeys.map((rk, idx) => {
                  const pt = quad.radiusDots[idx];
                  return (
                    <div
                      key={rk}
                      data-radius-dot={rk}
                      data-ui={`canvas.handle.radius-${rk}`}
                      title="Drag to adjust corner radius (Alt for individual corner)"
                      style={{
                        left: pt.x,
                        top: pt.y,
                        width: 10,
                        height: 10,
                        transform: 'translate(-50%, -50%)',
                        backgroundColor: '#ffffff',
                        border: '1.5px solid var(--primary)',
                      }}
                      onPointerDown={(e) => beginCornerRadius(e, layer, rk)}
                      onPointerMove={moveCornerRadius}
                      onPointerUp={(e) => endCornerRadius(e, false)}
                      onPointerCancel={(e) => endCornerRadius(e, true)}
                      onLostPointerCapture={(e) => endCornerRadius(e, true)}
                      className="pointer-events-auto absolute cursor-grab rounded-full shadow-sm active:cursor-grabbing"
                    />
                  );
                })
              : null}

            {/* Rotated Dimension Pill below the projected bottom edge */}
            {quad ? (
              <div
                data-dim-pill="true"
                style={{
                  left: quad.pillPos.x,
                  top: quad.pillPos.y,
                  transform: `translateX(-50%) rotate(${quad.bottomEdgeRad.toFixed(5)}rad)`,
                }}
                className="pointer-events-none absolute origin-top whitespace-nowrap rounded-sm bg-primary px-1.5 text-[11px] leading-4 font-medium text-primary-contrast tabular-nums shadow-sm"
              >
                {formatDim(t.width)} × {formatDim(t.height)}
              </div>
            ) : null}
          </div>
        );
      })}

      {/* Live Numeric Readout Pill during Rotation or Corner-Radius Drag */}
      {dragBadge ? (
        <div
          data-ui="canvas.drag-badge"
          style={{ left: dragBadge.x, top: dragBadge.y }}
          className="pointer-events-none absolute z-30 whitespace-nowrap rounded-sm bg-primary px-1.5 py-0.5 font-mono text-[10px] font-medium text-primary-contrast tabular-nums shadow-md"
        >
          {dragBadge.text}
        </div>
      ) : null}
    </div>
  );
}
