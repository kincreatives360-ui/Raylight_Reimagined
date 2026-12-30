import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { toast } from 'sonner';
import * as THREE from 'three';
import { SelectionOverlay } from '@/components/canvas/SelectionOverlay';
import { PostFXComposer, type DofRenderContext } from '@/engine/postfx/PostFXComposer';
import { createDofReticleGuide, resolveDofFocusPoint } from '@/engine/postfx/dof-math';
import { BackgroundHost } from '@/engine/shaders/backgrounds/BackgroundHost';
import {
  configureCompCamera,
  evaluateCameraAtTime,
  previewResolutionToScale,
  type OrbitOffset,
} from '@/engine/webgl/CameraController';
import {
  clientToNdc,
  computeGizmoDragDelta,
  raycastOntoTiltedPlane,
} from '@/engine/webgl/GizmoController';
import { buildShotScene, disposeScene, findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import { ungroupLayerInShot } from '@/lib/layer-tree-ops';
import { createAnimationBlock } from '@/model/factories';
import type { CompNode, LayerNode, Transform3D } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore, type ActiveTool } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { isGradeModified, useVideoGradeStore, type ColorGradeState } from '@/stores/video-grade-store';
import { useWebGLStore } from '@/stores/webgl-store';

export interface WebGLCanvasProps {
  comp: CompNode;
  className?: string;
  interactive?: boolean;
  /** Optional explicit grade override (used by Video ⌥4 workspace; null = bypassed). */
  gradeOverride?: ColorGradeState | null;
}

function findLayerInList(layers: LayerNode[], id: string): LayerNode | null {
  for (const l of layers) {
    if (l.id === id) return l;
    if (l.children) {
      const nested = findLayerInList(l.children, id);
      if (nested) return nested;
    }
  }
  return null;
}

function resolveHitLayerId(obj: THREE.Object3D | null): string | null {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (typeof cur.userData?.layerId === 'string') return cur.userData.layerId;
    cur = cur.parent;
  }
  return null;
}

interface GizmoDragState {
  mode: 'orbit' | 'hand' | 'gizmo';
  tool: ActiveTool;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  layerId?: string;
  initialTransform?: Transform3D;
  planeOrigin?: THREE.Vector3;
  planeStartHit?: THREE.Vector3 | null;
  animateStartTime?: number;
}

/**
 * Interactive 60fps Three.js WebGL2 viewport.
 * - Keeps a single persistent WebGLRenderer across document edits (0 context recreation).
 * - Re-evaluates scene graph declaratively when comp or playback time changes.
 * - Supports 3D raycast selection & tilted-plane gizmo dragging (V, G, K, Y, Orbit/Alt+Drag).
 */
export function WebGLCanvas({ comp, className, interactive = true, gradeOverride }: WebGLCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const compRef = useRef(comp);
  compRef.current = comp;
  const gradeOverrideRef = useRef(gradeOverride);
  gradeOverrideRef.current = gradeOverride;

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);

  const previewResolution = useWebGLStore((s) => s.previewResolution);
  const previewResRef = useRef(previewResolution);
  previewResRef.current = previewResolution;
  const setWebGLAvailable = useWebGLStore((s) => s.setWebGLAvailable);
  const setContextLost = useWebGLStore((s) => s.setContextLost);
  const activeTool = useEditorUIStore((s) => s.activeTool);

  const freeOrbit = useEditorUIStore((s) => s.freeOrbit);
  const setFreeOrbit = useEditorUIStore((s) => s.setFreeOrbit);
  const resetFreeOrbit = useEditorUIStore((s) => s.resetFreeOrbit);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [pan, setPan] = useState<{ panX: number; panY: number }>({ panX: 0, panY: 0 });
  const orbitRef = useRef<OrbitOffset>({
    yawDeg: freeOrbit.yawDeg,
    pitchDeg: freeOrbit.pitchDeg,
    panX: pan.panX,
    panY: pan.panY,
  });
  orbitRef.current = {
    yawDeg: freeOrbit.yawDeg,
    pitchDeg: freeOrbit.pitchDeg,
    panX: pan.panX,
    panY: pan.panY,
  };
  const dragRef = useRef<GizmoDragState | null>(null);

  // Update renderer pixel ratio dynamically without recreating the WebGL2 context
  useEffect(() => {
    const renderer = rendererRef.current;
    const host = hostRef.current;
    if (!renderer || !host) return;
    const rect = host.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * previewResolutionToScale(previewResolution);
    renderer.setPixelRatio(dpr);
    renderer.setSize(rect.width, rect.height, false);
  }, [previewResolution]);

  // Persistent WebGL2 lifecycle — mounted once, zero context recreation on document edits
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      rendererRef.current = renderer;
      setWebGLAvailable(true);
    } catch {
      setWebGLAvailable(false);
      return;
    }

    const camera = new THREE.PerspectiveCamera();
    cameraRef.current = camera;
    const bgHost = new BackgroundHost();
    const postFX = new PostFXComposer();

    let lastComp: CompNode | null = null;
    let lastSceneTime = -1;
    let animFrame = 0;

    const hasAnimatedLayers = (layers: LayerNode[]): boolean =>
      layers.some(
        (l) =>
          l.animations.length > 0 ||
          l.entrance !== null ||
          l.exit !== null ||
          l.type === 'video' ||
          (l.children ? hasAnimatedLayers(l.children) : false),
      );

    const ensureScene = (c: CompNode, timeSec: number) => {
      const quantizedTime = Math.round(timeSec * 60) / 60;
      const needsRebuild =
        !sceneRef.current ||
        lastComp !== c ||
        (Math.abs(quantizedTime - lastSceneTime) > 1e-4 &&
          (c.shots.length > 1 || c.shots.some((sh) => hasAnimatedLayers(sh.layers))));
      if (!needsRebuild) return;
      if (sceneRef.current) disposeScene(sceneRef.current);
      sceneRef.current = buildShotScene(c, timeSec, useDocumentStore.getState().document.assets);
      lastComp = c;
      lastSceneTime = quantizedTime;
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
      lastComp = null;
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const resize = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      setViewportSize({ width: rect.width, height: rect.height });
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * previewResolutionToScale(previewResRef.current);
      renderer.setPixelRatio(dpr);
      renderer.setSize(rect.width, rect.height, false);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const draw = (timeSec: number) => {
      const c = compRef.current;
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const activeShot = findActiveShot(c, timeSec);
      const fxLayer = activeShot?.layers.find((l) => l.type === 'effects' && l.visible);
      const activeEffects = fxLayer?.adjustmentEffects?.filter((e) => e.visible && e.mix > 0) ?? [];

      // Stop motion effect quantizes scene/camera evaluation time to stepped frame rates
      let evalTimeSec = timeSec;
      const stopMotionFx = activeEffects.find((e) => e.effectId === 'Stop motion');
      if (stopMotionFx && (fxLayer?.adjustmentStrength ?? 100) > 0) {
        const rateStr = String(stopMotionFx.params.rate ?? 'On 3s (10 fps)');
        const targetFps = rateStr.includes('15') ? 15 : rateStr.includes('7.5') ? 7.5 : 10;
        evalTimeSec = Math.floor(timeSec * targetFps) / targetFps;
      }

      ensureScene(c, evalTimeSec);
      const scene = sceneRef.current;
      if (!scene) return;

      const localTimeSec = activeShot ? Math.max(0, evalTimeSec - activeShot.startTime) : 0;
      const evaluatedCam = evaluateCameraAtTime(activeShot?.camera, localTimeSec);
      configureCompCamera(camera, c.width, c.height, c.lensMm, orbitRef.current, evaluatedCam);

      let resolvedGrade: ColorGradeState | null = null;
      if (gradeOverrideRef.current !== undefined) {
        resolvedGrade = gradeOverrideRef.current;
      } else if (activeShot) {
        const gradeStore = useVideoGradeStore.getState();
        if (!gradeStore.bypassGrade) {
          const shotGrade = gradeStore.gradesByKey[`shot:${activeShot.id}`];
          if (shotGrade && isGradeModified(shotGrade)) {
            resolvedGrade = shotGrade;
          }
        }
      }

      const needsPostFX =
        (activeEffects.length > 0 && (fxLayer?.adjustmentStrength ?? 100) > 0) ||
        resolvedGrade !== null;

      // Resolve Depth-Aware & Object-Aware Depth of Field context + 3D red reticle visualizer
      const dofFx = activeEffects.find((e) => e.effectId === 'Depth of field') ?? null;
      const editingDofId = useEditorUIStore.getState().editingDofEffectId;
      let dofContext: DofRenderContext | null = null;
      let tempDofGuide: THREE.Group | null = null;
      if (dofFx) {
        const resolved = resolveDofFocusPoint(dofFx, c, activeShot, camera, localTimeSec);
        const showGuide = Boolean(interactive && editingDofId && editingDofId === dofFx.id);
        dofContext = {
          cameraNear: camera.near,
          cameraFar: camera.far,
          focusDistPx: resolved.focusDistPx,
          lensMm: c.lensMm,
          sceneSizeCm: resolved.sceneSizeCm,
          highlightsAbove: Number(dofFx.params.highlightsAbove ?? 70),
          showGuide,
        };
        if (showGuide) {
          tempDofGuide = createDofReticleGuide(resolved.worldPos, resolved.sceneSizeCm, c.height);
          scene.add(tempDofGuide);
        }
      }

      if (needsPostFX) {
        const inputTarget = postFX.getInputTarget(rect.width, rect.height, renderer.getPixelRatio());
        renderer.setRenderTarget(inputTarget);
        bgHost.render(renderer, c.background, timeSec, rect.width, rect.height);
        renderer.autoClear = false;
        renderer.render(scene, camera);
        postFX.composeToScreen(
          renderer,
          activeEffects,
          fxLayer?.adjustmentStrength ?? 100,
          timeSec,
          rect.width,
          rect.height,
          resolvedGrade,
          activeShot?.layers ?? [],
          dofContext,
        );
      } else {
        renderer.setRenderTarget(null);
        bgHost.render(renderer, c.background, timeSec, rect.width, rect.height);
        renderer.autoClear = false;
        renderer.render(scene, camera);
      }

      if (tempDofGuide) {
        scene.remove(tempDofGuide);
        tempDofGuide.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of mats) mat.dispose();
          }
        });
      }
    };

    const loop = () => {
      const pb = usePlaybackStore.getState();
      const c = compRef.current;
      const previewTime = pb.getPreviewTime();
      const renderTime =
        c.background.type === 'shader' && !pb.isPlaying && pb.hoverTime === null
          ? performance.now() / 1000
          : previewTime;
      draw(renderTime);
      animFrame = requestAnimationFrame(loop);
    };
    animFrame = requestAnimationFrame(loop);

    const unsubTime = usePlaybackStore.getState().subscribePreviewTime((t: number) => draw(t));

    return () => {
      cancelAnimationFrame(animFrame);
      unsubTime();
      ro.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      if (sceneRef.current) {
        disposeScene(sceneRef.current);
        sceneRef.current = null;
      }
      postFX.dispose();
      bgHost.dispose();
      renderer.dispose();
      rendererRef.current = null;
      cameraRef.current = null;
    };
  }, [setWebGLAvailable, setContextLost]);

  // Esc mid-gizmo-drag aborts the transaction cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragRef.current?.mode === 'gizmo') {
        dragRef.current = null;
        useDocumentStore.getState().abortTransaction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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
      dragRef.current = {
        mode: 'orbit',
        tool: 'orbit',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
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
    configureCompCamera(camera, compRef.current.width, compRef.current.height, compRef.current.lensMm, orbitRef.current);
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
    const activeShot = findActiveShot(compRef.current, usePlaybackStore.getState().currentTime);
    const layer = activeShot ? findLayerInList(activeShot.layers, targetLayerId) : null;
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
      layerId: targetLayerId,
      initialTransform,
      planeOrigin,
      planeStartHit,
      animateStartTime: activeTool === 'animate' && activeShot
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
        const shot = findActiveShot(compRef.current, usePlaybackStore.getState().currentTime);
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
      const shot = c ? findActiveShot(c, usePlaybackStore.getState().currentTime) : null;
      const target = shot ? findLayerInList(shot.layers, layerId) : null;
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
    if (drag.mode === 'gizmo') {
      if (drag.tool === 'animate' && drag.layerId && drag.initialTransform) {
        const compId = compRef.current.id;
        const layerId = drag.layerId;
        const startTime = drag.animateStartTime ?? 0;
        const initT = drag.initialTransform;
        useDocumentStore.getState().mutate('Record animate drag', (draft) => {
          const c = draft.canvas.comps.find((item) => item.id === compId);
          const shot = c ? findActiveShot(c, usePlaybackStore.getState().currentTime) : null;
          const target = shot ? findLayerInList(shot.layers, layerId) : null;
          if (!target) return;
          const dx = target.transform.x - initT.x;
          const dy = target.transform.y - initT.y;
          if (dx === 0 && dy === 0) return;
          const block = createAnimationBlock('position', startTime, 1.5);
          block.values = { x: target.transform.x, y: target.transform.y };
          target.animations = [...(target.animations ?? []), block];
        });
      }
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
    if (drag.mode === 'gizmo') {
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

  return (
    <div ref={hostRef} className={className ?? 'relative h-full w-full overflow-hidden'}>
      <canvas
        ref={canvasRef}
        data-ui="canvas.webgl"
        onPointerDown={interactive ? handlePointerDown : undefined}
        onPointerMove={interactive ? handlePointerMove : undefined}
        onPointerUp={interactive ? handlePointerUp : undefined}
        onPointerCancel={interactive ? handlePointerCancel : undefined}
        onDoubleClick={
          interactive
            ? () => {
                resetFreeOrbit();
                setPan({ panX: 0, panY: 0 });
              }
            : undefined
        }
        className="block h-full w-full"
        style={{ cursor: interactive ? cursor : 'default' }}
      />
      {interactive ? (
        <SelectionOverlay
          comp={comp}
          orbit={{ yawDeg: freeOrbit.yawDeg, pitchDeg: freeOrbit.pitchDeg, panX: pan.panX, panY: pan.panY }}
          viewportWidth={viewportSize.width}
          viewportHeight={viewportSize.height}
        />
      ) : null}
    </div>
  );
}
