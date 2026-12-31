import { useEffect, useRef, type Dispatch, type PointerEvent, type RefObject, type SetStateAction } from 'react';
import { toast } from 'sonner';
import * as THREE from 'three';
import { configureCompCamera, type OrbitOffset } from '@/engine/webgl/CameraController';
import {
  clientToNdc,
  computeGizmoDragDelta,
  raycastOntoTiltedPlane,
} from '@/engine/webgl/GizmoController';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { findLayerById, ungroupLayerInShot } from '@/lib/layer-tree-ops';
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

interface ViewportDragState {
  mode: 'orbit' | 'hand' | 'gizmo';
  tool: ActiveTool;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  hasTransaction?: boolean;
  layerId?: string;
  initialTransform?: Transform3D;
  planeOrigin?: THREE.Vector3;
  planeStartHit?: THREE.Vector3 | null;
  animateStartTime?: number;
}

export interface UseViewportPointerInteractionOptions {
  activeTool: ActiveTool;
  compRef: RefObject<CompNode>;
  cameraRef: RefObject<THREE.PerspectiveCamera | null>;
  sceneRef: RefObject<THREE.Scene | null>;
  orbitRef: RefObject<OrbitOffset>;
  fullBleedMatteRef: RefObject<boolean>;
  setPan: Dispatch<SetStateAction<{ panX: number; panY: number }>>;
}

export interface ViewportPointerHandlers {
  cursor: string;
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
  const setFreeOrbit = useEditorUIStore((s) => s.setFreeOrbit);

  const getTargetShot = (comp: CompNode | undefined | null) => {
    const ui = useEditorUIStore.getState();
    return resolveTargetShot(comp, ui.activeShotId, ui.selectedShotId, usePlaybackStore.getState().currentTime);
  };

  // Esc mid-drag aborts any active undo transaction cleanly (capture phase so global Esc doesn't also clear selection)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragRef.current?.hasTransaction) {
        e.stopPropagation();
        dragRef.current = null;
        useDocumentStore.getState().abortTransaction();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (dragRef.current?.hasTransaction) {
        dragRef.current = null;
        useDocumentStore.getState().abortTransaction();
      }
    };
  }, []);

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;

    // Hand pan mode
    if (activeTool === 'hand') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        mode: 'hand',
        tool: 'hand',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
      };
      return;
    }

    // Orbit mode (Orbit tool or Alt+Drag)
    if (activeTool === 'orbit' || e.altKey) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const hasCameraMove = Boolean(useEditorUIStore.getState().selectedCameraMoveId);
      if (hasCameraMove) {
        useDocumentStore.getState().beginTransaction('Orbit camera move');
      }
      dragRef.current = {
        mode: 'orbit',
        tool: 'orbit',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        hasTransaction: hasCameraMove,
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
    configureCompCamera(
      camera,
      compRef.current.width,
      compRef.current.height,
      compRef.current.lensMm,
      orbitRef.current,
      undefined,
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
    if (targetLayerId) {
      ui.selectLayer(targetLayerId, { additive: e.metaKey || e.ctrlKey });
    } else if (activeTool === 'select') {
      ui.clearSelection();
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
      if (layer.type === 'group' && activeShot) {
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

    const initialTransform: Transform3D = { ...layer.transform };
    const planeOrigin = new THREE.Vector3(initialTransform.x, -initialTransform.y, initialTransform.z);
    const planeStartHit =
      activeTool === 'select' || activeTool === 'animate'
        ? raycastOntoTiltedPlane(ndc, camera, planeOrigin, initialTransform.tiltX, initialTransform.tiltY)
        : null;

    e.currentTarget.setPointerCapture(e.pointerId);
    useDocumentStore.getState().beginTransaction(`Transform ${layer.name}`);
    dragRef.current = {
      mode: 'gizmo',
      tool: activeTool,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      hasTransaction: true,
      layerId: targetLayerId,
      initialTransform,
      planeOrigin,
      planeStartHit,
      animateStartTime:
        activeTool === 'animate' && activeShot
          ? Math.max(0, usePlaybackStore.getState().currentTime - activeShot.startTime)
          : undefined,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;

    if (drag.mode === 'hand') {
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      const rect = e.currentTarget.getBoundingClientRect();
      const worldScaleX = compRef.current.width / Math.max(1, rect.width);
      const worldScaleY = compRef.current.height / Math.max(1, rect.height);
      setPan((prev) => ({
        panX: prev.panX - dx * worldScaleX,
        panY: prev.panY + dy * worldScaleY,
      }));
      return;
    }

    if (drag.mode === 'orbit') {
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      const ui = useEditorUIStore.getState();

      if (ui.selectedCameraMoveId) {
        const compId = compRef.current.id;
        const shot = getTargetShot(compRef.current);
        const endKey = ui.cameraFrameScope === 'start' ? 'start' : 'end';
        useDocumentStore.getState().mutate('Orbit camera move', (draft) => {
          const target = draft.canvas.comps
            .find((c) => c.id === compId)
            ?.shots.find((s) => s.id === shot?.id)
            ?.camera.moves?.find((m) => m.id === ui.selectedCameraMoveId);
          if (!target) return;
          target[endKey].orbitX = Math.round((target[endKey].orbitX - dx * 0.35) * 10) / 10;
          target[endKey].orbitY = Math.round(Math.max(-75, Math.min(75, target[endKey].orbitY + dy * 0.35)) * 10) / 10;
        });
      } else {
        setFreeOrbit({
          yawDeg: ui.freeOrbit.yawDeg - dx * 0.35,
          pitchDeg: Math.max(-75, Math.min(75, ui.freeOrbit.pitchDeg + dy * 0.35)),
          active: true,
          preset: null,
        });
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

    if (drag.tool === 'select' && drag.planeOrigin && drag.planeStartHit && cameraRef.current) {
      const ndc = clientToNdc(e.clientX, e.clientY, rect);
      const curHit = raycastOntoTiltedPlane(
        ndc,
        cameraRef.current,
        drag.planeOrigin,
        drag.initialTransform.tiltX,
        drag.initialTransform.tiltY,
      );
      if (curHit) {
        planeDelta = curHit.clone().sub(drag.planeStartHit);
      }
    }

    const patch =
      drag.tool === 'move' || drag.tool === 'animate'
        ? {
            x: Math.round(drag.initialTransform.x + screenDx * worldScaleX),
            y: Math.round(drag.initialTransform.y + screenDy * worldScaleY),
          }
        : computeGizmoDragDelta(drag.tool, drag.initialTransform, screenDx, screenDy, planeDelta);
    if (Object.keys(patch).length === 0) return;

    const compId = compRef.current.id;
    const layerId = drag.layerId;
    useDocumentStore.getState().mutate('Gizmo transform', (draft) => {
      const c = draft.canvas.comps.find((item) => item.id === compId);
      const shot = getTargetShot(c);
      const target = shot ? findLayerById(shot.layers, layerId) : null;
      if (target) {
        Object.assign(target.transform, patch);
      }
    });
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    if (drag.mode === 'gizmo' && drag.tool === 'animate' && drag.layerId && drag.initialTransform) {
      const compId = compRef.current.id;
      const layerId = drag.layerId;
      const startTime = drag.animateStartTime ?? 0;
      const initT = drag.initialTransform;
      useDocumentStore.getState().mutate('Record animate drag', (draft) => {
        const c = draft.canvas.comps.find((item) => item.id === compId);
        const shot = getTargetShot(c);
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
    if (!drag) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    if (drag.hasTransaction) {
      useDocumentStore.getState().abortTransaction();
    }
  };

  const cursor =
    activeTool === 'orbit' || activeTool === 'hand'
      ? 'grab'
      : activeTool === 'move' || activeTool === 'animate'
        ? 'move'
        : activeTool === 'scale'
          ? 'nwse-resize'
          : activeTool === 'tilt'
            ? 'grab'
            : activeTool === 'cut' || activeTool === 'split'
              ? 'crosshair'
              : 'default';

  return {
    cursor,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  };
}
