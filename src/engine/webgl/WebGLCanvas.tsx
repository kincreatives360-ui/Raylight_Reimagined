import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import * as THREE from 'three';
import { SelectionOverlay } from '@/components/canvas/SelectionOverlay';
import { disposeRoomEnvironments } from '@/engine/lighting/RoomEnvironment';
import { subscribeMediaTextureReady } from '@/engine/media/VideoTexturePool';
import { PostFXComposer } from '@/engine/postfx/PostFXComposer';
import { BackgroundHost } from '@/engine/shaders/backgrounds/BackgroundHost';
import {
  computeCompMatteRect,
  configureCompCamera,
  previewResolutionToScale,
  type OrbitOffset,
} from '@/engine/webgl/CameraController';
import {
  buildShotScene,
  disposeScene,
  updateShotScene,
} from '@/engine/webgl/SceneGraphBuilder';
import { detectGpuTier } from '@/engine/webgl/gpu-tier';
import { createPassController, type RenderPassName } from '@/engine/webgl/pass-controller';
import { renderCompFrame } from '@/engine/webgl/render-comp-frame';
import { useViewportPointerInteraction } from '@/engine/webgl/useViewportPointerInteraction';
import { probeWebGLHardware } from '@/engine/webgl/webgl-probe';
import type { WebGPUEngineHost } from '@/engine/webgpu/WebGPUEngineHost';
import type { CompNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { useVideoGradeStore, type ColorGradeState } from '@/stores/video-grade-store';
import { useWebGLStore } from '@/stores/webgl-store';

export interface WebGLCanvasProps {
  comp: CompNode;
  className?: string;
  interactive?: boolean;
  /** Render full-bleed across the viewport with a centered CSS aspect-ratio matte cutout (matches raylight.app). */
  fullBleedMatte?: boolean;
  /** Keep false on live interactive viewports for zero backbuffer-copy overhead; enable only when reading pixels (Video ⌥4 Scopes). */
  preserveDrawingBuffer?: boolean;
  /** Optional explicit grade override (used by Video ⌥4 workspace; null = bypassed). */
  gradeOverride?: ColorGradeState | null;
}

/**
 * Interactive 60fps Three.js WebGL2 viewport.
 * - Keeps a single persistent WebGLRenderer across document edits (0 context recreation).
 * - Re-evaluates scene graph declaratively when comp or playback time changes.
 * - Supports 3D raycast selection & tilted-plane gizmo dragging (V, G, K, Y, Orbit/Alt+Drag).
 */
export function WebGLCanvas({
  comp,
  className,
  interactive = true,
  fullBleedMatte = false,
  preserveDrawingBuffer = false,
  gradeOverride,
}: WebGLCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const compRef = useRef(comp);
  compRef.current = comp;
  const gradeOverrideRef = useRef(gradeOverride);
  gradeOverrideRef.current = gradeOverride;

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const webgpuHostRef = useRef<WebGPUEngineHost | null>(null);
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
  const setWebGLHardwareClass = useWebGLStore((s) => s.setWebGLHardwareClass);
  const setGpuProfile = useWebGLStore((s) => s.setGpuProfile);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const canvasMode = useEditorUIStore((s) => s.canvasMode);
  const [preparing, setPreparing] = useState(true);
  const fullBleedMatteRef = useRef(fullBleedMatte);
  fullBleedMatteRef.current = fullBleedMatte;

  const freeOrbit = useEditorUIStore((s) => s.freeOrbit);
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

  const {
    cursor,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
  } = useViewportPointerInteraction({
    activeTool,
    compRef,
    cameraRef,
    sceneRef,
    orbitRef,
    fullBleedMatteRef,
    setPan,
  });

  // Update renderer pixel ratio dynamically without recreating the graphics context
  useEffect(() => {
    const { width, height } = hostSizeRef.current;
    if (width <= 0 || height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * previewResolutionToScale(previewResolution);
    const renderer = rendererRef.current;
    if (renderer) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
    }
    const wgpu = webgpuHostRef.current;
    if (wgpu) {
      wgpu.setSize(width, height, dpr);
    }
    scheduleRenderRef.current?.();
  }, [previewResolution]);

  // Trigger a single-frame redraw whenever reactive inputs change while paused
  useEffect(() => {
    scheduleRenderRef.current?.();
  }, [comp, gradeOverride, freeOrbit, pan]);

  // Detect GPU hardware tier once at boot
  useEffect(() => {
    let cancelled = false;
    detectGpuTier().then((info) => {
      if (!cancelled) setGpuProfile(info.tier, info.deviceClass);
    });
    return () => {
      cancelled = true;
    };
  }, [setGpuProfile]);

  // Persistent WebGL2 OR WebGPU/TSL ('new-engine') lifecycle — switches cleanly on rendererEngine change
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;

    setPreparing(true);

    // Branch B: True WebGPU / TSL Frame Execution ('new-engine') with { forceWebGL: true } parity
    if (rendererEngine === 'new-engine') {
      let animFrame = 0;
      let disposed = false;
      let kinoPaused = false;
      let wgpuHost: WebGPUEngineHost | null = null;

      const stopLoop = () => {
        if (animFrame !== 0) {
          cancelAnimationFrame(animFrame);
          animFrame = 0;
        }
      };

      let scheduleRender = () => {};

      const resize = () => {
        const rect = host.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        hostSizeRef.current = { width: rect.width, height: rect.height };
        setViewportSize({ width: rect.width, height: rect.height });
        const dpr = Math.min(window.devicePixelRatio || 1, 2) * previewResolutionToScale(previewResRef.current);
        wgpuHost?.setSize(rect.width, rect.height, dpr);
        scheduleRender();
      };
      resize();

      const ro = new ResizeObserver(resize);
      ro.observe(host);

      const handleVisibilityChange = () => {
        if (document.hidden) stopLoop();
        else if (!kinoPaused) scheduleRender();
      };
      const handleKinoPause = () => {
        kinoPaused = true;
        stopLoop();
      };
      const handleKinoResume = () => {
        kinoPaused = false;
        scheduleRender();
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('kino:pause', handleKinoPause);
      window.addEventListener('kino:resume', handleKinoResume);

      const draw = (timeSec: number) => {
        if (disposed || !wgpuHost) return;
        const { width, height } = hostSizeRef.current;
        if (width <= 0 || height <= 0) return;
        const c = compRef.current;
        const assets = useDocumentStore.getState().document.assets;
        wgpuHost.renderFrame(
          c,
          timeSec,
          width,
          height,
          assets,
          orbitRef.current,
          gradeOverrideRef.current,
          fullBleedMatteRef.current ? { width, height, paddingPx: 12 } : undefined,
        );
        sceneRef.current = wgpuHost.getScene() as unknown as THREE.Scene | null;
        cameraRef.current = wgpuHost.getCamera() as unknown as THREE.PerspectiveCamera | null;
      };

      const needsContinuousLoop = (): boolean => {
        if (document.hidden || kinoPaused || !wgpuHost) return false;
        const pb = usePlaybackStore.getState();
        const c = compRef.current;
        return pb.isPlaying || (c.background.type === 'shader' && pb.hoverTime === null);
      };

      const tick = () => {
        animFrame = 0;
        if (disposed || document.hidden || kinoPaused || !wgpuHost) return;
        const pb = usePlaybackStore.getState();
        const c = compRef.current;
        const previewTime = pb.getPreviewTime();
        const renderTime =
          c.background.type === 'shader' && !pb.isPlaying && pb.hoverTime === null
            ? performance.now() / 1000
            : previewTime;
        draw(renderTime);
        if (needsContinuousLoop()) {
          animFrame = requestAnimationFrame(tick);
        }
      };

      scheduleRender = () => {
        if (disposed || document.hidden || kinoPaused || !wgpuHost || animFrame !== 0) return;
        animFrame = requestAnimationFrame(tick);
      };
      scheduleRenderRef.current = scheduleRender;

      // Lazy-load WebGPURenderer + three/tsl (0 KB in initial WebGL2 bundle)
      void (async () => {
        try {
          const { WebGPUEngineHost: HostCtor } = await import('@/engine/webgpu/WebGPUEngineHost');
          if (disposed) return;
          const created = await HostCtor.create(
            {
              canvas,
              onDeviceLost: () => {
                setActiveBackend('webgl2');
                toast.info('WebGPU device lost — switch to Current engine or reload.');
              },
            },
            () => disposed,
          );
          if (disposed) {
            created?.dispose();
            return;
          }
          if (!created) {
            setActiveBackend('webgl2');
            setPreparing(false);
            toast.error('WebGPU/TSL engine failed to initialize; switch back to Current engine.');
            return;
          }
          wgpuHost = created;
          webgpuHostRef.current = created;
          setActiveBackend(created.isWebGPUBackend ? 'webgpu' : 'webgl2');
          setWebGLAvailable(true);
          const { width, height } = hostSizeRef.current;
          const dpr = Math.min(window.devicePixelRatio || 1, 2) * previewResolutionToScale(previewResRef.current);
          created.setSize(width, height, dpr);
          await created.warmup(
            compRef.current,
            usePlaybackStore.getState().getPreviewTime(),
            useDocumentStore.getState().document.assets,
            orbitRef.current,
            fullBleedMatteRef.current ? { width, height, paddingPx: 12 } : undefined,
          );
        } catch {
          if (!disposed) setActiveBackend('webgl2');
        } finally {
          if (!disposed) {
            setPreparing(false);
            scheduleRender();
          }
        }
      })();

      const unsubTime = usePlaybackStore.getState().subscribePreviewTime((t: number) => {
        if (!disposed && !document.hidden && !kinoPaused) draw(t);
      });
      const unsubPlayback = usePlaybackStore.subscribe((state, prev) => {
        if (state.isPlaying !== prev.isPlaying || state.hoverTime !== prev.hoverTime) {
          scheduleRender();
        }
      });
      const unsubGrade = useVideoGradeStore.subscribe(() => scheduleRender());
      const unsubUi = useEditorUIStore.subscribe((state, prev) => {
        if (state.activeShotId !== prev.activeShotId) {
          scheduleRender();
        }
      });
      const unsubMedia = subscribeMediaTextureReady(() => scheduleRender());

      return () => {
        disposed = true;
        scheduleRenderRef.current = null;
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
        wgpuHost?.dispose();
        webgpuHostRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
      };
    }

    // Branch A: Current Production WebGL2 Engine
    setActiveBackend('webgl2');

    const hwProbe = probeWebGLHardware();
    setWebGLHardwareClass(hwProbe.hardwareClass);
    if (hwProbe.hardwareClass === 'none') {
      setWebGLAvailable(false);
      setPreparing(false);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.localClippingEnabled = true;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      rendererRef.current = renderer;
      setWebGLAvailable(true);
    } catch {
      setWebGLAvailable(false);
      setPreparing(false);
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
        viewportFrame: fullBleedMatteRef.current ? { width, height, paddingPx: 12 } : undefined,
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

    // Async shader/scene pre-compilation ("Preparing playback") to eliminate initial black flash & compile hitches
    void (async () => {
      try {
        const initComp = compRef.current;
        const initTime = usePlaybackStore.getState().getPreviewTime();
        const initScene = ensureScene(initComp, initTime);
        configureCompCamera(camera, initComp.width, initComp.height, initComp.lensMm, orbitRef.current);
        if (typeof renderer.compileAsync === 'function') {
          await renderer.compileAsync(initScene, camera);
        } else {
          renderer.compile(initScene, camera);
        }
      } catch {
        // Fallback cleanly on drivers without KHR_parallel_shader_compile
      } finally {
        if (!disposed) {
          setPreparing(false);
          scheduleRender();
        }
      }
    })();

    // Deterministic Dual-Cinema capture & diagnostics hook (window.__KINO_RENDER__)
    const win = window as unknown as {
      __KINO_RENDER__?: {
        seek: (timeSec: number, pass?: RenderPassName) => void;
        setPass: (pass: RenderPassName) => RenderPassName;
        getPass: () => RenderPassName;
        getMetrics: () => {
          backend: string;
          hardwareClass: string | null;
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
          hardwareClass: gl.webglHardwareClass,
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
      if (state.editingDofEffectId !== prev.editingDofEffectId || state.activeShotId !== prev.activeShotId) {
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
  }, [rendererEngine, preserveDrawingBuffer, setWebGLAvailable, setContextLost, setActiveBackend, setWebGLHardwareClass]);

  return (
    <div ref={hostRef} className={className ?? 'relative h-full w-full overflow-hidden'}>
      <canvas
        key={rendererEngine}
        ref={canvasRef}
        data-ui="canvas.webgl"
        data-engine={rendererEngine === 'new-engine' ? 'webgpu-tsl' : 'webgl2'}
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
      {preparing ? (
        <div
          data-ui="canvas.preparing-playback"
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-sidebar/90 px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-lg backdrop-blur-md"
        >
          <span className="size-1.5 animate-pulse rounded-full bg-primary" />
          <span>Preparing playback</span>
        </div>
      ) : null}
      {fullBleedMatte && viewportSize.width > 0 && viewportSize.height > 0 ? (() => {
        const matte = computeCompMatteRect(viewportSize.width, viewportSize.height, comp.width, comp.height, 12);
        const matteAlpha = canvasMode === 'design' ? '50%' : '82%';
        return (
          <div
            data-ui="canvas.matte-cutout"
            className="pointer-events-none absolute z-10 rounded-xs border border-white/10"
            style={{
              left: matte.left,
              top: matte.top,
              width: matte.width,
              height: matte.height,
              boxShadow: `0 0 0 100000px color-mix(in srgb, var(--canvas) ${matteAlpha}, transparent)`,
            }}
          />
        );
      })() : null}
      {interactive ? (
        <SelectionOverlay
          comp={comp}
          orbit={{ yawDeg: freeOrbit.yawDeg, pitchDeg: freeOrbit.pitchDeg, panX: pan.panX, panY: pan.panY }}
          viewportWidth={viewportSize.width}
          viewportHeight={viewportSize.height}
          fullBleedMatte={fullBleedMatte}
        />
      ) : null}
    </div>
  );
}
