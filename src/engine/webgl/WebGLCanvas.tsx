import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { toast } from 'sonner';
import * as THREE from 'three';
import { SelectionOverlay } from '@/components/canvas/SelectionOverlay';
import { disposeRoomEnvironments } from '@/engine/lighting/RoomEnvironment';
import { subscribeMediaTextureReady } from '@/engine/media/VideoTexturePool';
import { PostFXComposer } from '@/engine/postfx/PostFXComposer';
import { BackgroundHost } from '@/engine/shaders/backgrounds/BackgroundHost';
import {
  configureCompCamera,
  previewResolutionToScale,
  type OrbitOffset,
} from '@/engine/webgl/CameraController';
import {
  clientToNdc,
  computeGizmoDragDelta,
  raycastOntoTiltedPlane,
} from '@/engine/webgl/GizmoController';
import {
  buildShotScene,
  disposeScene,
  findActiveShot,
  updateShotScene,
} from '@/engine/webgl/SceneGraphBuilder';
import { detectGpuTier } from '@/engine/webgl/gpu-tier';
import { createPassController, type RenderPassName } from '@/engine/webgl/pass-controller';
import { renderCompFrame } from '@/engine/webgl/render-comp-frame';
import { probeWebGPUBackend } from '@/engine/webgl/webgpu-adapter';
import { ungroupLayerInShot } from '@/lib/layer-tree-ops';
import { createAnimationBlock } from '@/model/factories';
import type { CompNode, LayerNode, Transform3D } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore, type ActiveTool } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { useVideoGradeStore, type ColorGradeState } from '@/stores/video-grade-store';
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
  const scheduleRenderRef = useRef<(() => void) | null>(null);
  const hostSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;

  const previewResolution = useWebGLStore((s) => s.previewResolution);
  const previewResRef = useRef(previewResolution);
  previewResRef.current = previewResolution;
  const rendererEngine = useWebGLStore((s) => s.rendererEngine);
  const setWebGLAvailable = useWebGLStore((s) => s.setWebGLAvailable);
  const setContextLost = useWebGLStore((s) => s.setContextLost);
  const setActiveBackend = useWebGLStore((s) => s.setActiveBackend);
  const setGpuProfile = useWebGLStore((s) => s.setGpuProfile);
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
    const { width, height } = hostSizeRef.current;
    if (!renderer || width <= 0 || height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * previewResolutionToScale(previewResolution);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    scheduleRenderRef.current?.();
  }, [previewResolution]);

  // Trigger a single-frame redraw whenever reactive inputs change while paused
  useEffect(() => {
    scheduleRenderRef.current?.();
  }, [comp, gradeOverride, freeOrbit, pan]);

  // Detect GPU tier once and wire 'new-engine' lazy WebGPU probe with WebGL2 fallback
  useEffect(() => {
    let cancelled = false;
    detectGpuTier().then((info) => {
      if (!cancelled) setGpuProfile(info.tier, info.deviceClass);
    });
    if (rendererEngine === 'new-engine') {
      probeWebGPUBackend(
        () => cancelled,
        () => {
          setActiveBackend('webgl2');
          toast.info('WebGPU device lost — fell back to WebGL2.');
        },
      ).then((res) => {
        if (cancelled) return;
        setActiveBackend(res.supported ? 'webgpu' : 'webgl2');
      });
    } else {
      setActiveBackend('webgl2');
    }
    return () => {
      cancelled = true;
    };
  }, [rendererEngine, setActiveBackend, setGpuProfile]);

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
    const passController = createPassController(10, 6000);

    let animFrame = 0;
    let disposed = false;
    let isContextLost = false;
    let kinoPaused = false;
    let activePass: RenderPassName = 'beauty';

    const ensureScene = (c: CompNode, timeSec: number): THREE.Scene => {
      const assets = useDocumentStore.getState().document.assets;
      if (sceneRef.current && updateShotScene(sceneRef.current, c, timeSec, assets)) {
        return sceneRef.current;
      }
      if (sceneRef.current) disposeScene(sceneRef.current);
      sceneRef.current = buildShotScene(c, timeSec, assets, renderer);
      return sceneRef.current;
    };

    const stopLoop = () => {
      if (animFrame !== 0) {
        cancelAnimationFrame(animFrame);
        animFrame = 0;
      }
    };

    let scheduleRender = () => {};

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      stopLoop();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      isContextLost = false;
      setContextLost(false);
      if (sceneRef.current) {
        disposeScene(sceneRef.current);
        sceneRef.current = null;
      }
      scheduleRender();
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (!kinoPaused) {
        scheduleRender();
      }
    };
    const handleKinoPause = () => {
      kinoPaused = true;
      stopLoop();
    };
    const handleKinoResume = () => {
      kinoPaused = false;
      scheduleRender();
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('kino:pause', handleKinoPause);
    window.addEventListener('kino:resume', handleKinoResume);

    const resize = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      hostSizeRef.current = { width: rect.width, height: rect.height };
      setViewportSize({ width: rect.width, height: rect.height });
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * previewResolutionToScale(previewResRef.current);
      renderer.setPixelRatio(dpr);
      renderer.setSize(rect.width, rect.height, false);
      scheduleRender();
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const draw = (timeSec: number, passOverride?: RenderPassName, bgTimeSec?: number) => {
      if (disposed || isContextLost) return;
      const { width, height } = hostSizeRef.current;
      if (width <= 0 || height <= 0) return;

      const c = compRef.current;
      const targetPass = passOverride ?? activePass;

      renderCompFrame({
        renderer,
        camera,
        backgroundHost: bgHost,
        postFX,
        comp: c,
        timeSec,
        bgTimeSec,
        width,
        height,
        resolveScene: (evalTimeSec) => {
          const scene = ensureScene(c, evalTimeSec);
          if (targetPass !== 'beauty') {
            passController.applyPass(scene, renderer, targetPass);
          } else if (scene.overrideMaterial) {
            passController.restoreBeauty(scene, renderer);
          }
          return scene;
        },
        orbit: orbitRef.current,
        gradeOverride: targetPass === 'beauty' ? gradeOverrideRef.current : null,
        editingDofEffectId: targetPass === 'beauty' ? useEditorUIStore.getState().editingDofEffectId : null,
        interactive: interactiveRef.current,
      });
    };

    const needsContinuousLoop = (): boolean => {
      if (document.hidden || isContextLost || kinoPaused) return false;
      const pb = usePlaybackStore.getState();
      const c = compRef.current;
      return pb.isPlaying || (c.background.type === 'shader' && pb.hoverTime === null);
    };

    const tick = () => {
      animFrame = 0;
      if (disposed || document.hidden || isContextLost || kinoPaused) return;
      const pb = usePlaybackStore.getState();
      const c = compRef.current;
      const previewTime = pb.getPreviewTime();
      const bgTime =
        c.background.type === 'shader' && !pb.isPlaying && pb.hoverTime === null
          ? performance.now() / 1000
          : previewTime;
      draw(previewTime, undefined, bgTime);
      if (needsContinuousLoop()) {
        animFrame = requestAnimationFrame(tick);
      }
    };

    scheduleRender = () => {
      if (disposed || document.hidden || isContextLost || kinoPaused || animFrame !== 0) return;
      animFrame = requestAnimationFrame(tick);
    };
    scheduleRenderRef.current = scheduleRender;
    scheduleRender();

    // Deterministic Dual-Cinema capture & diagnostics hook (window.__KINO_RENDER__)
    const win = window as unknown as {
      __KINO_RENDER__?: {
        seek: (timeSec: number, pass?: RenderPassName) => void;
        setPass: (pass: RenderPassName) => RenderPassName;
        getPass: () => RenderPassName;
        getMetrics: () => {
          backend: string;
          gpuTier: string | null;
          calls: number;
          triangles: number;
          geometries: number;
          textures: number;
          width: number;
          height: number;
          dpr: number;
        };
      };
    };
    const kinoApi = {
      seek: (timeSec: number, pass?: RenderPassName) => {
        stopLoop();
        draw(timeSec, pass);
      },
      setPass: (pass: RenderPassName) => {
        activePass = pass;
        draw(usePlaybackStore.getState().getPreviewTime(), pass);
        return activePass;
      },
      getPass: () => activePass,
      getMetrics: () => {
        const gl = useWebGLStore.getState();
        return {
          backend: gl.activeBackend,
          gpuTier: gl.gpuTier,
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          width: hostSizeRef.current.width,
          height: hostSizeRef.current.height,
          dpr: renderer.getPixelRatio(),
        };
      },
    };
    if (interactiveRef.current) {
      win.__KINO_RENDER__ = kinoApi;
    }

    const unsubTime = usePlaybackStore.getState().subscribePreviewTime((t: number) => {
      if (!disposed && !document.hidden && !isContextLost && !kinoPaused) draw(t);
    });
    const unsubPlayback = usePlaybackStore.subscribe((state, prev) => {
      if (state.isPlaying !== prev.isPlaying || state.hoverTime !== prev.hoverTime) {
        scheduleRender();
      }
    });
    const unsubGrade = useVideoGradeStore.subscribe(() => scheduleRender());
    const unsubUi = useEditorUIStore.subscribe((state, prev) => {
      if (state.editingDofEffectId !== prev.editingDofEffectId) {
        scheduleRender();
      }
    });
    const unsubMedia = subscribeMediaTextureReady(() => scheduleRender());

    return () => {
      disposed = true;
      scheduleRenderRef.current = null;
      if (win.__KINO_RENDER__ === kinoApi) {
        delete win.__KINO_RENDER__;
      }
      stopLoop();
      unsubTime();
      unsubPlayback();
      unsubGrade();
      unsubUi();
      unsubMedia();
      ro.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('kino:pause', handleKinoPause);
      window.removeEventListener('kino:resume', handleKinoResume);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      if (sceneRef.current) {
        disposeScene(sceneRef.current);
        sceneRef.current = null;
      }
      passController.dispose();
      disposeRoomEnvironments(renderer);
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
