import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { toast } from 'sonner';
import * as THREE from 'three';
import { configureCompCamera, projectTransformBounds, type OrbitOffset } from '@/engine/webgl/CameraController';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { layerDragPlane, resolveProjectedLayer, worldDeltaToParent } from '@/engine/webgl/layer-projection';
import {
  beginFreeOrbitGesture, cancelFreeOrbitGesture, isDragPointer, startsOrbit, updateFreeOrbitGesture,
  type FreeOrbitGesture,
} from '@/engine/webgl/orbit-gestures';
import {
  clientToNdc,
  computeGizmoDragDelta,
} from '@/engine/webgl/GizmoController';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { resolveAutoLayoutFrame } from '@/engine/layout/layout-resolve';
import { findLayerById, findParentLayerById, isContainerLayerType, ungroupLayerInShot } from '@/lib/layer-tree-ops';
import { createAnimationBlock } from '@/model/factories';
import type { CompNode, Transform3D } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore, type ActiveTool } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

function resolveHitLayerId(obj: THREE.Object3D | null): string | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (typeof cur.userData?.layerId === 'string') return cur.userData.layerId;
    cur = cur.parent;
  }
  return null;
}

export interface MarqueeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SnapGuides {
  horizontal: boolean;
  vertical: boolean;
}

interface ViewportDragState {
  pointerId: number;
  captureTarget: HTMLCanvasElement;
  mode: 'orbit' | 'hand' | 'gizmo' | 'marquee';
  tool: ActiveTool;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  hasTransaction?: boolean;
  layerId?: string;
  initialTransform?: Transform3D;
  multiInitialTransforms?: Record<string, Transform3D>;
  marqueeStart?: { x: number; y: number };
  initialSelectedIds?: string[];
  planeOrigin?: THREE.Vector3;
  planeStartHit?: THREE.Vector3 | null;
  plane?: THREE.Plane;
  parentWorld?: THREE.Matrix4;
  shotId?: string;
  animateStartTime?: number;
  freeGesture?: FreeOrbitGesture;
  initialPan?: { panX: number; panY: number };
  initialView?: Pick<ReturnType<typeof useEditorUIStore.getState>, 'cameraViewMode' | 'freeOrbit' | 'pinnedCamera' | 'selectedCameraMoveId' | 'selectedCameraMoveShotId' | 'cameraFrameScope'>;
  moveId?: string;
  moveShotId?: string;
  moveScope?: 'start' | 'end';
}

function hitPlane(ndc: THREE.Vector2, camera: THREE.Camera, plane: THREE.Plane): THREE.Vector3 | null {
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray.intersectPlane(plane, new THREE.Vector3());
}

export interface UseViewportPointerInteractionOptions {
  activeTool: ActiveTool;
  compRef: RefObject<CompNode>;
  cameraRef: RefObject<THREE.PerspectiveCamera | null>;
  sceneRef: RefObject<THREE.Scene | null>;
  orbitRef: RefObject<OrbitOffset>;
  fullBleedMatteRef: RefObject<boolean>;
  setPan: (pan: { panX: number; panY: number }) => void;
}

export interface ViewportPointerHandlers {
  cursor: string;
  marqueeRect: MarqueeRect | null;
  snapGuides: SnapGuides | null;
  handlePointerDown: (e: PointerEvent<HTMLCanvasElement>) => void;
  handlePointerMove: (e: PointerEvent<HTMLCanvasElement>) => void;
  handlePointerUp: (e: PointerEvent<HTMLCanvasElement>) => void;
  handlePointerCancel: (e: PointerEvent<HTMLCanvasElement>) => void;
}

/**
 * 3D viewport pointer/gizmo/orbit/pan interaction hook for WebGLCanvas.
 * Handles 3D raycast selection, tilted-plane gizmo dragging, hand panning,
 * free/camera-move orbiting, and Escape transaction aborting.
 */
export function useViewportPointerInteraction({
  activeTool,
  compRef,
  cameraRef,
  sceneRef,
  orbitRef,
  fullBleedMatteRef,
  setPan,
}: UseViewportPointerInteractionOptions): ViewportPointerHandlers {
  const dragRef = useRef<ViewportDragState | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuides | null>(null);
  const setFreeOrbit = useEditorUIStore((s) => s.setFreeOrbit);

  const getTargetShot = (comp: CompNode | undefined | null) => {
    const ui = useEditorUIStore.getState();
    return resolveTargetShot(comp, ui.activeShotId, ui.selectedShotId, usePlaybackStore.getState().currentTime);
  };

  const cancelDrag = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setMarqueeRect(null);
    setSnapGuides(null);
    if (drag.captureTarget.hasPointerCapture(drag.pointerId)) drag.captureTarget.releasePointerCapture(drag.pointerId);
    if (drag.hasTransaction) useDocumentStore.getState().abortTransaction();
    if (drag.mode === 'marquee' && drag.initialSelectedIds) {
      useEditorUIStore.setState({ selectedLayerIds: drag.initialSelectedIds });
    }
    if (drag.freeGesture) {
      const restored = cancelFreeOrbitGesture(drag.freeGesture, drag.pointerId);
      if (restored) useEditorUIStore.setState(restored);
    }
    if (drag.initialPan) setPan(drag.initialPan);
    if (drag.initialView) useEditorUIStore.setState(drag.initialView);
  }, [setPan]);

  // Escape consumes the drag before the editor's selection hierarchy sees it.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragRef.current) {
        e.stopPropagation();
        cancelDrag();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      cancelDrag();
    };
  }, [cancelDrag]);

  useEffect(() => useEditorUIStore.subscribe((state, previous) => {
    if (state.cameraHandleDragging && !previous.cameraHandleDragging) cancelDrag();
  }), [cancelDrag]);

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || dragRef.current || useEditorUIStore.getState().cameraHandleDragging) return;

    // Hand pan mode
    if (activeTool === 'hand' && !startsOrbit(activeTool, e)) {
      const ui = useEditorUIStore.getState();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        pointerId: e.pointerId,
        captureTarget: e.currentTarget,
        mode: 'hand',
        tool: 'hand',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        initialPan: { panX: orbitRef.current.panX ?? 0, panY: orbitRef.current.panY ?? 0 },
        initialView: {
          cameraViewMode: ui.cameraViewMode, freeOrbit: ui.freeOrbit, pinnedCamera: ui.pinnedCamera,
          selectedCameraMoveId: ui.selectedCameraMoveId, selectedCameraMoveShotId: ui.selectedCameraMoveShotId,
          cameraFrameScope: ui.cameraFrameScope,
        },
      };
      return;
    }

    // Orbit mode (Orbit tool or Alt+Drag)
    if (startsOrbit(activeTool, e)) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const ui = useEditorUIStore.getState();
      const hasCameraMove = activeTool === 'orbit' && ui.cameraViewMode === 'move-edit' && Boolean(ui.selectedCameraMoveId);
      if (hasCameraMove) {
        useDocumentStore.getState().beginTransaction('Orbit camera move');
      }
      dragRef.current = {
        pointerId: e.pointerId,
        captureTarget: e.currentTarget,
        mode: 'orbit',
        tool: 'orbit',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        hasTransaction: hasCameraMove,
        freeGesture: hasCameraMove ? undefined : beginFreeOrbitGesture(
          e.pointerId, e.clientX, e.clientY, ui.freeOrbit, ui.cameraViewMode,
          ui.selectedCameraMoveId ? { id: ui.selectedCameraMoveId, scope: ui.cameraFrameScope, shotId: ui.selectedCameraMoveShotId } : undefined,
        ),
        moveId: hasCameraMove ? ui.selectedCameraMoveId ?? undefined : undefined,
        moveShotId: hasCameraMove ? ui.selectedCameraMoveShotId ?? getTargetShot(compRef.current)?.id : undefined,
        moveScope: ui.cameraFrameScope === 'start' ? 'start' : 'end',
      };
      return;
    }

    // 3D Raycast selection & gizmo manipulation (V, G, K, Y, X, Animate)
    if (
      activeTool !== 'select' &&
      activeTool !== 'move' &&
      activeTool !== 'scale' &&
      activeTool !== 'tilt' &&
      activeTool !== 'split' &&
      activeTool !== 'animate'
    ) {
      return;
    }

    const camera = cameraRef.current;
    const scene = sceneRef.current;
    if (!camera || !scene) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const frame = resolveCameraFrame(compRef.current, usePlaybackStore.getState().getPreviewTime());
    configureCompCamera(
      camera,
      compRef.current.width,
      compRef.current.height,
      compRef.current.lensMm,
      orbitRef.current,
      frame.camera,
      fullBleedMatteRef.current ? { width: rect.width, height: rect.height, paddingPx: 12 } : undefined,
    );
    camera.updateMatrixWorld();
    scene.updateMatrixWorld(true);

    const ndc = clientToNdc(e.clientX, e.clientY, rect);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(scene.children, true);

    let targetLayerId: string | null = null;
    for (const hit of hits) {
      const id = resolveHitLayerId(hit.object);
      if (id) {
        targetLayerId = id;
        break;
      }
    }

    const ui = useEditorUIStore.getState();
    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    if (targetLayerId) {
      if (!additive && ui.selectedLayerIds.includes(targetLayerId) && ui.selectedLayerIds.length > 1) {
        // Keep multi-selection intact when dragging one of the selected layers
      } else {
        ui.selectLayer(targetLayerId, { additive });
      }
    } else if (activeTool === 'select') {
      const initialSelectedIds = additive ? [...ui.selectedLayerIds] : [];
      if (!additive) ui.clearSelection();
      e.currentTarget.setPointerCapture(e.pointerId);
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      setMarqueeRect({ left: sx, top: sy, width: 0, height: 0 });
      dragRef.current = {
        pointerId: e.pointerId,
        captureTarget: e.currentTarget,
        mode: 'marquee',
        tool: 'select',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        marqueeStart: { x: sx, y: sy },
        initialSelectedIds,
      };
      return;
    } else {
      targetLayerId = ui.selectedLayerIds[0] ?? null;
    }

    if (!targetLayerId) return;
    const activeShot = getTargetShot(compRef.current);
    const layer = activeShot ? findLayerById(activeShot.layers, targetLayerId) : null;
    if (!layer || layer.locked) return;

    if (activeTool === 'split') {
      if (layer.deviceFrame?.enabled) {
        toast.info('Take it out of its device frame to split it.');
        return;
      }
      if (isContainerLayerType(layer.type) && activeShot) {
        const compId = compRef.current.id;
        const shotId = activeShot.id;
        const groupId = layer.id;
        useDocumentStore.getState().mutate('Split layers', (draft) => {
          const c = draft.canvas.comps.find((item) => item.id === compId);
          const s = c?.shots.find((item) => item.id === shotId);
          if (s) ungroupLayerInShot(s, groupId);
        });
      }
      return;
    }

    const projectedLayer = activeShot
      ? resolveProjectedLayer(activeShot.layers, layer.id, Math.max(0, usePlaybackStore.getState().currentTime - activeShot.startTime))
      : undefined;
    const dragParentLayer = activeShot ? findParentLayerById(activeShot.layers, layer.id) : null;
    const isFlowChild = Boolean(
      dragParentLayer?.type === 'frame' &&
        dragParentLayer.autoLayout?.enabled &&
        layer.autoLayoutChild?.placement !== 'ignore',
    );
    const initialTransform: Transform3D =
      isFlowChild && projectedLayer ? { ...projectedLayer.layer.transform } : { ...layer.transform };
    const parent = projectedLayer?.parentWorld ?? new THREE.Matrix4();
    const plane = layerDragPlane(projectedLayer?.layer.transform ?? initialTransform, parent);
    const planeStartHit = hitPlane(ndc, camera, plane);

    const currentSelectedIds = useEditorUIStore.getState().selectedLayerIds;
    const multiInitialTransforms: Record<string, Transform3D> = {};
    if (
      activeShot &&
      currentSelectedIds.length > 1 &&
      (activeTool === 'select' || activeTool === 'move' || activeTool === 'animate')
    ) {
      for (const sid of currentSelectedIds) {
        const l = findLayerById(activeShot.layers, sid);
        if (l && !l.locked) multiInitialTransforms[sid] = { ...l.transform };
      }
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    useDocumentStore.getState().beginTransaction(`Transform ${layer.name}`);
    dragRef.current = {
      pointerId: e.pointerId,
      captureTarget: e.currentTarget,
      mode: 'gizmo',
      tool: activeTool,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      hasTransaction: true,
      layerId: targetLayerId,
      initialTransform,
      multiInitialTransforms: Object.keys(multiInitialTransforms).length > 1 ? multiInitialTransforms : undefined,
      plane,
      parentWorld: parent,
      shotId: activeShot?.id,
      planeStartHit,
      animateStartTime:
        activeTool === 'animate' && activeShot
          ? Math.max(0, usePlaybackStore.getState().currentTime - activeShot.startTime)
          : undefined,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || !isDragPointer(drag.pointerId, e.pointerId)) return;

    if (drag.mode === 'hand') {
      const ui = useEditorUIStore.getState();
      if (ui.cameraViewMode !== 'free-inspection') setFreeOrbit(ui.freeOrbit);
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      const rect = e.currentTarget.getBoundingClientRect();
      const worldScaleX = compRef.current.width / Math.max(1, rect.width);
      const worldScaleY = compRef.current.height / Math.max(1, rect.height);
      const prev = useEditorUIStore.getState().viewportPan;
      setPan({
        panX: prev.panX - dx * worldScaleX,
        panY: prev.panY + dy * worldScaleY,
      });
      return;
    }

    if (drag.mode === 'orbit') {
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      if (drag.hasTransaction && drag.moveId) {
        const compId = compRef.current.id;
        const endKey = drag.moveScope ?? 'end';
        useDocumentStore.getState().mutate('Orbit camera move', (draft) => {
          const target = draft.canvas.comps
            .find((c) => c.id === compId)
            ?.shots.find((s) => s.id === drag.moveShotId)
            ?.camera.moves?.find((m) => m.id === drag.moveId);
          if (!target) return;
          target[endKey].orbitX = Math.round((target[endKey].orbitX - dx * 0.35) * 10) / 10;
          target[endKey].orbitY = Math.round(Math.max(-75, Math.min(75, target[endKey].orbitY + dy * 0.35)) * 10) / 10;
        });
      } else if (drag.freeGesture) {
        const angles = updateFreeOrbitGesture(drag.freeGesture, e.pointerId, e.clientX, e.clientY, e.shiftKey);
        if (angles) setFreeOrbit({
          ...angles, preset: null,
          absoluteAngles: drag.freeGesture.initialOrbit.absoluteAngles,
          relativeToYawDeg: drag.freeGesture.initialOrbit.relativeToYawDeg,
          relativeToPitchDeg: drag.freeGesture.initialOrbit.relativeToPitchDeg,
        });
      }
      return;
    }

    if (drag.mode === 'marquee' && drag.marqueeStart) {
      const rect = e.currentTarget.getBoundingClientRect();
      const curX = e.clientX - rect.left;
      const curY = e.clientY - rect.top;
      const box: MarqueeRect = {
        left: Math.min(drag.marqueeStart.x, curX),
        top: Math.min(drag.marqueeStart.y, curY),
        width: Math.abs(curX - drag.marqueeStart.x),
        height: Math.abs(curY - drag.marqueeStart.y),
      };
      setMarqueeRect(box);

      const camera = cameraRef.current;
      const activeShot = getTargetShot(compRef.current);
      if (camera && activeShot && rect.width > 0 && rect.height > 0) {
        const previewTime = usePlaybackStore.getState().getPreviewTime();
        const frame = resolveCameraFrame(compRef.current, previewTime);
        configureCompCamera(
          camera,
          compRef.current.width,
          compRef.current.height,
          compRef.current.lensMm,
          orbitRef.current,
          frame.camera,
          fullBleedMatteRef.current ? { width: rect.width, height: rect.height, paddingPx: 12 } : undefined,
        );
        camera.updateMatrixWorld();

        const hits: string[] = [...(drag.initialSelectedIds ?? [])];
        for (const candidate of activeShot.layers) {
          if (!candidate.visible || candidate.type === 'effects' || candidate.type === 'audio') continue;
          const resolved = resolveProjectedLayer(activeShot.layers, candidate.id, frame.localTimeSec);
          if (!resolved || !resolved.visible) continue;
          const bounds = projectTransformBounds(
            resolved.layer.transform,
            camera,
            rect.width,
            rect.height,
            resolved.parentWorld,
          );
          if (!bounds) continue;
          const intersects =
            bounds.left <= box.left + box.width &&
            bounds.left + bounds.width >= box.left &&
            bounds.top <= box.top + box.height &&
            bounds.top + bounds.height >= box.top;
          if (intersects && !hits.includes(candidate.id)) {
            hits.push(candidate.id);
          }
        }
        useEditorUIStore.setState({ selectedLayerIds: hits });
      }
      return;
    }

    if (!drag.layerId || !drag.initialTransform) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const screenDx = e.clientX - drag.startX;
    const screenDy = e.clientY - drag.startY;
    const worldScaleX = compRef.current.width / Math.max(1, rect.width);
    const worldScaleY = compRef.current.height / Math.max(1, rect.height);
    let planeDelta: THREE.Vector3 | null = null;

    if (drag.plane && drag.planeStartHit && cameraRef.current) {
      const ndc = clientToNdc(e.clientX, e.clientY, rect);
      const curHit = hitPlane(ndc, cameraRef.current, drag.plane);
      if (curHit) {
        planeDelta = worldDeltaToParent(curHit.clone().sub(drag.planeStartHit), drag.parentWorld ?? new THREE.Matrix4());
      }
    }

    const patch =
      (drag.tool === 'move' || drag.tool === 'animate' || drag.tool === 'select') && planeDelta
        ? {
            x: Math.round((drag.initialTransform.x + planeDelta.x) * 10) / 10,
            y: Math.round((drag.initialTransform.y - planeDelta.y) * 10) / 10,
            z: Math.round((drag.initialTransform.z + planeDelta.z) * 10) / 10,
          }
        : drag.tool === 'move' || drag.tool === 'animate'
        ? {
            x: Math.round(drag.initialTransform.x + screenDx * worldScaleX),
            y: Math.round(drag.initialTransform.y + screenDy * worldScaleY),
          }
        : computeGizmoDragDelta(drag.tool, drag.initialTransform, screenDx, screenDy, planeDelta);
    if (Object.keys(patch).length === 0) return;

    // Horizontal & Vertical Center Snapping (snaps to X=0 / Y=0 within 10 comp units unless Alt is held)
    const canSnapCenter =
      !e.altKey &&
      (drag.tool === 'select' || drag.tool === 'move' || drag.tool === 'animate') &&
      typeof patch.x === 'number' &&
      typeof patch.y === 'number';
    if (canSnapCenter) {
      const SNAP_THRESHOLD = 10;
      const snapV = Math.abs(patch.x!) <= SNAP_THRESHOLD;
      const snapH = Math.abs(patch.y!) <= SNAP_THRESHOLD;
      if (snapV) patch.x = 0;
      if (snapH) patch.y = 0;
      setSnapGuides(snapV || snapH ? { horizontal: snapH, vertical: snapV } : null);
    } else {
      setSnapGuides(null);
    }

    const compId = compRef.current.id;
    const layerId = drag.layerId;
    const multi = drag.multiInitialTransforms;
    const initBase = drag.initialTransform;
    useDocumentStore.getState().mutate('Gizmo transform', (draft) => {
      const c = draft.canvas.comps.find((item) => item.id === compId);
      const shot = c?.shots.find((s) => s.id === drag.shotId);
      if (!shot) return;
      if (multi && (patch.x !== undefined || patch.y !== undefined || patch.z !== undefined)) {
        const dx = (patch.x ?? initBase.x) - initBase.x;
        const dy = (patch.y ?? initBase.y) - initBase.y;
        const dz = (patch.z ?? initBase.z) - initBase.z;
        for (const [sid, initT] of Object.entries(multi)) {
          const target = findLayerById(shot.layers, sid);
          if (target) {
            target.transform.x = Math.round((initT.x + dx) * 10) / 10;
            target.transform.y = Math.round((initT.y + dy) * 10) / 10;
            target.transform.z = Math.round((initT.z + dz) * 10) / 10;
          }
        }
      } else {
        const target = findLayerById(shot.layers, layerId);
        if (target) {
          const parent = findParentLayerById(shot.layers, layerId);
          const isAutoLayoutFlowChild = Boolean(
            parent?.type === 'frame' &&
              parent.autoLayout?.enabled &&
              target.autoLayoutChild?.placement !== 'ignore' &&
              (drag.tool === 'select' || drag.tool === 'move') &&
              (typeof patch.x === 'number' || typeof patch.y === 'number'),
          );
          if (isAutoLayoutFlowChild && parent?.children && parent.children.length > 1) {
            const dragX = patch.x ?? target.transform.x;
            const dragY = patch.y ?? target.transform.y;
            const resolved = resolveAutoLayoutFrame(parent);
            const curIdx = parent.children.findIndex((ch) => ch.id === layerId);
            if (curIdx >= 0 && resolved.children.length > 1) {
              let bestId = layerId;
              let bestDist = Infinity;
              for (const rc of resolved.children) {
                const d =
                  parent.autoLayout?.direction === 'vertical'
                    ? Math.abs(dragY - rc.y)
                    : parent.autoLayout?.direction === 'horizontal'
                      ? Math.abs(dragX - rc.x)
                      : Math.hypot(dragX - rc.x, dragY - rc.y);
                if (d < bestDist) {
                  bestDist = d;
                  bestId = rc.layerId;
                }
              }
              const targetIdx = parent.children.findIndex((ch) => ch.id === bestId);
              if (targetIdx >= 0 && targetIdx !== curIdx) {
                const [moved] = parent.children.splice(curIdx, 1);
                parent.children.splice(targetIdx, 0, moved);
              }
            }
          } else {
            Object.assign(target.transform, patch);
          }
        }
      }
    });
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || !isDragPointer(drag.pointerId, e.pointerId)) return;
    dragRef.current = null;
    if (drag.mode === 'marquee') setMarqueeRect(null);
    setSnapGuides(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (drag.mode === 'gizmo' && drag.tool === 'animate' && drag.layerId && drag.initialTransform) {
      const compId = compRef.current.id;
      const layerId = drag.layerId;
      const startTime = drag.animateStartTime ?? 0;
      const initT = drag.initialTransform;
      useDocumentStore.getState().mutate('Record animate drag', (draft) => {
        const c = draft.canvas.comps.find((item) => item.id === compId);
        const shot = c?.shots.find((s) => s.id === drag.shotId);
        const target = shot ? findLayerById(shot.layers, layerId) : null;
        if (!target) return;
        const dx = target.transform.x - initT.x;
        const dy = target.transform.y - initT.y;
        if (dx === 0 && dy === 0) return;
        const block = createAnimationBlock('position', startTime, 1.5);
        block.values = { x: target.transform.x, y: target.transform.y };
        target.animations = [...(target.animations ?? []), block];
      });
    }
    if (drag.hasTransaction) {
      useDocumentStore.getState().commitTransaction();
    }
  };

  const handlePointerCancel = (e: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || !isDragPointer(drag.pointerId, e.pointerId)) return;
    cancelDrag();
  };

  const cursor =
    activeTool === 'orbit' || activeTool === 'hand'
      ? 'grab'
      : activeTool === 'move' || activeTool === 'animate'
        ? 'move'
        : activeTool === 'scale'
          ? 'nwse-resize'
          : activeTool === 'tilt'
            ? 'default'
            : activeTool === 'cut' || activeTool === 'split'
              ? 'crosshair'
              : 'default';

  return {
    cursor,
    marqueeRect,
    snapGuides,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  };
}
