import { useEffect, useRef, type RefObject, type Dispatch, type SetStateAction } from 'react';
import { toast } from 'sonner';
import * as THREE from 'three';
import { disposeRoomEnvironments } from '@/engine/lighting/RoomEnvironment';
import { subscribeMediaTextureReady } from '@/engine/media/VideoTexturePool';
import {
  sampleCanvas2DAtClientPoint,
  sampleWebGLRendererAtClientPoint,
  type EyedropperSampleSize,
} from '@/engine/paint/sample-color';
import { PostFXComposer } from '@/engine/postfx/PostFXComposer';
import { BackgroundHost } from '@/engine/shaders/backgrounds/BackgroundHost';
import { configureCompCamera, type OrbitOffset } from '@/engine/webgl/CameraController';
import { shouldRenderContinuously, viewportRenderTimes } from '@/engine/webgl/viewport-render-policy';
import { previewDpr } from '@/engine/webgl/preview-quality';
import { publishRenderDiagnostics } from '@/engine/webgl/render-diagnostics';
import { buildShotScene, disposeScene, updateShotScene } from '@/engine/webgl/SceneGraphBuilder';
import { detectGpuTier } from '@/engine/webgl/gpu-tier';
import { createPassController, type RenderPassName } from '@/engine/webgl/pass-controller';
import { renderCompFrame } from '@/engine/webgl/render-comp-frame';
import { probeWebGLHardware } from '@/engine/webgl/webgl-probe';
import type { WebGPUEngineHost } from '@/engine/webgpu/WebGPUEngineHost';
import type { CompNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { useVideoGradeStore, type ColorGradeState } from '@/stores/video-grade-store';
import { useWebGLStore, type PreviewResolution, type RendererEngine } from '@/stores/webgl-store';
import type { GpuDeviceClass, GpuTierName } from '@/engine/webgl/gpu-tier';
import type { WebGLHardwareClass } from '@/engine/webgl/webgl-probe';

interface WebGLCanvasLifecycleOptions {
  hostRef: RefObject<HTMLDivElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  compRef: { current: CompNode };
  gradeOverrideRef: { current: ColorGradeState | null | undefined };
  cameraRef: { current: THREE.PerspectiveCamera | null };
  sceneRef: { current: THREE.Scene | null };
  hostSizeRef: { current: { width: number; height: number } };
  orbitRef: { current: OrbitOffset };
  interactiveRef: { current: boolean };
  diagnostics: boolean;
  fullBleedMatteRef: { current: boolean };
  previewResRef: { current: PreviewResolution };
  rendererEngine: RendererEngine;
  onNativeFailure: (failed: boolean) => void;
  preserveDrawingBuffer: boolean;
  previewResolution: PreviewResolution;
  comp: CompNode;
  gradeOverride: ColorGradeState | null | undefined;
  freeOrbit: OrbitOffset;
  pan: { panX: number; panY: number };
  setPreparing: Dispatch<SetStateAction<boolean>>;
  setViewportSize: Dispatch<SetStateAction<{ width: number; height: number }>>;
  setWebGLAvailable: (available: boolean) => void;
  setContextLost: (lost: boolean) => void;
  setActiveBackend: (backend: 'webgl2' | 'webgpu') => void;
  setWebGLHardwareClass: (hardwareClass: WebGLHardwareClass) => void;
  setGpuProfile: (tier: GpuTierName, deviceClass: GpuDeviceClass) => void;
  sampleColorAtClientRef?: {
    current: ((clientX: number, clientY: number, sampleSize: EyedropperSampleSize) => string | null) | null;
  };
}

export function useWebGLCanvasLifecycle({
  hostRef, canvasRef, compRef, gradeOverrideRef, cameraRef, sceneRef, hostSizeRef, orbitRef,
  interactiveRef, diagnostics, fullBleedMatteRef, previewResRef, rendererEngine, onNativeFailure, preserveDrawingBuffer,
  previewResolution, comp, gradeOverride, freeOrbit, pan, setPreparing, setViewportSize,
  setWebGLAvailable, setContextLost, setActiveBackend, setWebGLHardwareClass, setGpuProfile,
  sampleColorAtClientRef,
}: WebGLCanvasLifecycleOptions): void {
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const webgpuHostRef = useRef<WebGPUEngineHost | null>(null);
  const scheduleRenderRef = useRef<(() => void) | null>(null);
  const gpuTier = useWebGLStore((s) => s.gpuTier);
  const getDpr = () => previewDpr(previewResRef.current, useWebGLStore.getState().gpuTier, window.devicePixelRatio);

  // Update renderer pixel ratio dynamically without recreating the graphics context
  useEffect(() => {
    const { width, height } = hostSizeRef.current;
    if (width <= 0 || height <= 0) return;
    const dpr = getDpr();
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
  }, [previewResolution, gpuTier]);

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
      let unpublishDiagnostics: (() => void) | undefined;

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
        const dpr = getDpr();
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

      const draw = (timeSec: number, bgTimeSec = timeSec) => {
        if (disposed || !wgpuHost) return;
        const { width, height } = hostSizeRef.current;
        if (width <= 0 || height <= 0) return;
        const c = compRef.current;
        const assets = useDocumentStore.getState().document.assets;
        try {
          wgpuHost.renderFrame(
            c,
            timeSec,
            width,
            height,
            assets,
            orbitRef.current,
            gradeOverrideRef.current,
            fullBleedMatteRef.current ? { width, height, paddingPx: 12 } : undefined,
            useEditorUIStore.getState().editingDofEffectId,
            bgTimeSec,
          );
        } catch (error) {
          console.error('Native rendering failed', error);
          kinoPaused = true;
          onNativeFailure(true);
          return;
        }
        sceneRef.current = wgpuHost.getScene() as unknown as THREE.Scene | null;
        cameraRef.current = wgpuHost.getCamera() as unknown as THREE.PerspectiveCamera | null;
      };

      const needsContinuousLoop = (): boolean => {
        if (document.hidden || kinoPaused || !wgpuHost) return false;
        const pb = usePlaybackStore.getState();
        const c = compRef.current;
        return shouldRenderContinuously(pb.isPlaying, c.background.type === 'shader', pb.hoverTime);
      };

      const tick = () => {
        animFrame = 0;
        if (disposed || document.hidden || kinoPaused || !wgpuHost) return;
        const pb = usePlaybackStore.getState();
        const c = compRef.current;
        const previewTime = pb.getPreviewTime();
        const times = viewportRenderTimes(previewTime, pb.isPlaying, c.background.type === 'shader', pb.hoverTime, performance.now());
        draw(times.sceneTime, times.backgroundTime);
        if (needsContinuousLoop()) {
          animFrame = requestAnimationFrame(tick);
        }
      };

      scheduleRender = () => {
        if (disposed || document.hidden || kinoPaused || !wgpuHost || animFrame !== 0) return;
        animFrame = requestAnimationFrame(tick);
      };
      scheduleRenderRef.current = scheduleRender;
      if (sampleColorAtClientRef) {
        sampleColorAtClientRef.current = (cx, cy, sz) => {
          if (disposed || !wgpuHost) return null;
          draw(usePlaybackStore.getState().getPreviewTime());
          return sampleCanvas2DAtClientPoint(canvas, cx, cy, sz);
        };
      }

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
                onNativeFailure(true);
                toast.info('WebGPU device lost. Switched to WebGL.');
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
            onNativeFailure(true);
            toast.error('WebGPU/TSL initialization failed. Switched to WebGL.');
            return;
          }
          wgpuHost = created;
          webgpuHostRef.current = created;
          if (!created.isWebGPUBackend) setWebGLHardwareClass(probeWebGLHardware().hardwareClass);
          if (diagnostics) {
            const requireBeauty = (pass?: RenderPassName) => {
              if (pass && pass !== 'beauty') throw new Error('Diagnostic passes are available in the Current renderer.');
            };
            unpublishDiagnostics = publishRenderDiagnostics({
              seek: (time, pass) => { requireBeauty(pass); stopLoop(); draw(time); },
              setPass: (pass) => { requireBeauty(pass); draw(usePlaybackStore.getState().getPreviewTime()); return 'beauty'; },
              getPass: () => 'beauty',
              getMetrics: () => {
                const state = useWebGLStore.getState();
                const { width, height } = hostSizeRef.current;
                return created.getMetrics(width, height, created.isWebGPUBackend ? null : state.webglHardwareClass, state.gpuTier);
              },
            });
          }
          setActiveBackend(created.isWebGPUBackend ? 'webgpu' : 'webgl2');
          setWebGLAvailable(true);
          const { width, height } = hostSizeRef.current;
          const dpr = getDpr();
          created.setSize(width, height, dpr);
          await created.warmup(
            compRef.current,
            usePlaybackStore.getState().getPreviewTime(),
            useDocumentStore.getState().document.assets,
            orbitRef.current,
            fullBleedMatteRef.current ? { width, height, paddingPx: 12 } : undefined,
          );
        } catch {
          if (!disposed) {
            setActiveBackend('webgl2');
            onNativeFailure(true);
          }
        } finally {
          if (!disposed) {
            setPreparing(false);
            scheduleRender();
          }
        }
      })();

      const unsubTime = usePlaybackStore.getState().subscribePreviewTime(() => scheduleRender());
      const unsubPlayback = usePlaybackStore.subscribe((state, prev) => {
        if (state.isPlaying !== prev.isPlaying || state.hoverTime !== prev.hoverTime) {
          scheduleRender();
        }
      });
      const unsubGrade = useVideoGradeStore.subscribe(() => scheduleRender());
      const unsubUi = useEditorUIStore.subscribe((state, prev) => {
        if (state.activeShotId !== prev.activeShotId || state.editingDofEffectId !== prev.editingDofEffectId) {
          scheduleRender();
        }
      });
      const unsubDesignSystem = useDocumentStore.subscribe((state, prev) => {
        const d = state.document;
        const p = prev.document;
        if (
          d.components !== p.components ||
          d.componentSets !== p.componentSets ||
          d.paintStyles !== p.paintStyles ||
          d.textStyles !== p.textStyles ||
          d.variableCollections !== p.variableCollections ||
          d.variables !== p.variables
        ) {
          scheduleRender();
        }
      });
      const unsubMedia = subscribeMediaTextureReady(() => scheduleRender());

      return () => {
        disposed = true;
        scheduleRenderRef.current = null;
        if (sampleColorAtClientRef) sampleColorAtClientRef.current = null;
        stopLoop();
        unsubTime();
        unsubPlayback();
        unsubGrade();
        unsubUi();
        unsubDesignSystem();
        unsubMedia();
        unpublishDiagnostics?.();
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
      renderer.info.autoReset = false;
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
      const dpr = getDpr();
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
      renderer.info.reset();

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
      return shouldRenderContinuously(pb.isPlaying, c.background.type === 'shader', pb.hoverTime);
    };

    const tick = () => {
      animFrame = 0;
      if (disposed || document.hidden || isContextLost || kinoPaused) return;
      const pb = usePlaybackStore.getState();
      const c = compRef.current;
      const previewTime = pb.getPreviewTime();
      const times = viewportRenderTimes(previewTime, pb.isPlaying, c.background.type === 'shader', pb.hoverTime, performance.now());
      draw(times.sceneTime, undefined, times.backgroundTime);
      if (needsContinuousLoop()) {
        animFrame = requestAnimationFrame(tick);
      }
    };

    scheduleRender = () => {
      if (disposed || document.hidden || isContextLost || kinoPaused || animFrame !== 0) return;
      animFrame = requestAnimationFrame(tick);
    };
    scheduleRenderRef.current = scheduleRender;
    if (sampleColorAtClientRef) {
      sampleColorAtClientRef.current = (cx, cy, sz) => {
        if (disposed || isContextLost) return null;
        return sampleWebGLRendererAtClientPoint(renderer, canvas, cx, cy, sz, () => {
          const pb = usePlaybackStore.getState();
          const c = compRef.current;
          const times = viewportRenderTimes(
            pb.getPreviewTime(),
            pb.isPlaying,
            c.background.type === 'shader',
            pb.hoverTime,
            performance.now(),
          );
          draw(times.sceneTime, undefined, times.backgroundTime);
        });
      };
    }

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

    const unpublishDiagnostics = diagnostics ? publishRenderDiagnostics({
      seek: (timeSec, pass) => { stopLoop(); draw(timeSec, pass); },
      setPass: (pass) => {
        activePass = pass;
        draw(usePlaybackStore.getState().getPreviewTime(), pass);
        return activePass;
      },
      getPass: () => activePass,
      getMetrics: () => {
        const gl = useWebGLStore.getState();
        return {
          backend: 'webgl2',
          hardwareClass: gl.webglHardwareClass,
          gpuTier: gl.gpuTier,
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          width: hostSizeRef.current.width,
          height: hostSizeRef.current.height,
          drawingBufferWidth: canvas.width,
          drawingBufferHeight: canvas.height,
          dpr: renderer.getPixelRatio(),
        };
      },
    }) : undefined;

    const unsubTime = usePlaybackStore.getState().subscribePreviewTime(() => scheduleRender());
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
    const unsubDesignSystem = useDocumentStore.subscribe((state, prev) => {
      const d = state.document;
      const p = prev.document;
      if (
        d.components !== p.components ||
        d.componentSets !== p.componentSets ||
        d.paintStyles !== p.paintStyles ||
        d.textStyles !== p.textStyles ||
        d.variableCollections !== p.variableCollections ||
        d.variables !== p.variables
      ) {
        scheduleRender();
      }
    });
    const unsubMedia = subscribeMediaTextureReady(() => scheduleRender());

    return () => {
      disposed = true;
      scheduleRenderRef.current = null;
      if (sampleColorAtClientRef) sampleColorAtClientRef.current = null;
      unpublishDiagnostics?.();
      stopLoop();
      unsubTime();
      unsubPlayback();
      unsubGrade();
      unsubUi();
      unsubDesignSystem();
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
  }, [rendererEngine, diagnostics, preserveDrawingBuffer, onNativeFailure, setWebGLAvailable, setContextLost, setActiveBackend, setWebGLHardwareClass]);

}

