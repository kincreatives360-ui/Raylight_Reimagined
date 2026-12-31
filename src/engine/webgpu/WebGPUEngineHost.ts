import * as THREE from 'three/webgpu';
import {
  configureCompCamera,
  evaluateCameraAtTime,
  type OrbitOffset,
  type ViewportFrameSpec,
} from '@/engine/webgl/CameraController';
import { buildShotScene, disposeScene, findActiveShot, updateShotScene } from '@/engine/webgl/SceneGraphBuilder';
import { TslBackgroundHost } from '@/engine/webgpu/tsl-backgrounds';
import { TslPostFXPipeline } from '@/engine/webgpu/tsl-postfx';
import type { CompNode, MediaAsset } from '@/model/project-document';
import { isGradeModified, useVideoGradeStore, type ColorGradeState } from '@/stores/video-grade-store';

let warnedRoomPmremUnavailable = false;

export interface WebGPUEngineHostOptions {
  canvas: HTMLCanvasElement;
  forceWebGL?: boolean;
  onDeviceLost?: (reason: string) => void;
}

/**
 * True Three.js r188 `WebGPURenderer` + `three/tsl` Frame Execution Host (`rendererEngine === 'new-engine'`).
 * - Lazily imported ONLY when `New engine` is selected (0 KB initial WebGL2 bundle cost).
 * - Awaits `renderer.init()` with unmount-race guard (Rule F2).
 * - Automatically falls back to `{ forceWebGL: true }` if WebGPU hardware is unavailable (Rule F6).
 * - Renders all 18 TSL backgrounds + 3D scene + `THREE.PostProcessing` (8-Pass `BloomNode` + TSL PostFX/Grading).
 */
export class WebGPUEngineHost {
  readonly renderer: THREE.WebGPURenderer;
  readonly isWebGPUBackend: boolean;
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly bgHost = new TslBackgroundHost();
  private readonly postFX: TslPostFXPipeline;
  private scene: THREE.Scene | null = null;
  private disposed = false;

  private constructor(renderer: THREE.WebGPURenderer, isWebGPU: boolean) {
    this.renderer = renderer;
    this.isWebGPUBackend = isWebGPU;
    this.postFX = new TslPostFXPipeline(renderer);
  }

  static async create(
    opts: WebGPUEngineHostOptions,
    isDisposed: () => boolean,
  ): Promise<WebGPUEngineHost | null> {
    const tryInit = async (forceWebGL: boolean): Promise<THREE.WebGPURenderer | null> => {
      const r = new THREE.WebGPURenderer({
        canvas: opts.canvas,
        antialias: true,
        alpha: false,
        forceWebGL,
        powerPreference: 'high-performance',
      });
      try {
        await r.init();
        if (isDisposed()) {
          r.dispose();
          return null;
        }
        return r;
      } catch {
        r.dispose();
        return null;
      }
    };

    const preferWebGL = Boolean(opts.forceWebGL || typeof navigator === 'undefined' || !('gpu' in navigator));
    let renderer = await tryInit(preferWebGL);
    if (!renderer && !preferWebGL && !isDisposed()) {
      // Automatic WebGL2 parity fallback via WebGPURenderer({ forceWebGL: true }) (Rule F6)
      renderer = await tryInit(true);
    }
    if (!renderer) return null;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const backend = renderer.backend as unknown as {
      isWebGPUBackend?: boolean;
      device?: { lost?: Promise<{ message?: string }> };
    };
    const isWebGPU = Boolean(backend?.isWebGPUBackend);

    if (isWebGPU && backend.device?.lost && opts.onDeviceLost) {
      backend.device.lost.then((info) => {
        if (!isDisposed()) {
          opts.onDeviceLost?.(info?.message ?? 'WebGPU device lost');
        }
      });
    }

    return new WebGPUEngineHost(renderer, isWebGPU);
  }

  setSize(width: number, height: number, dpr: number): void {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
  }

  async warmup(
    comp: CompNode,
    timeSec: number,
    assets: Record<string, MediaAsset>,
    orbit: OrbitOffset,
    viewportFrame?: ViewportFrameSpec,
  ): Promise<void> {
    if (this.disposed) return;
    const scene = this.ensureScene(comp, timeSec, assets);
    configureCompCamera(this.camera, comp.width, comp.height, comp.lensMm, orbit, undefined, viewportFrame);
    try {
      await this.renderer.compileAsync(scene, this.camera);
    } catch {
      // Safe fallback if driver doesn't support async compilation
    }
  }

  private ensureScene(
    comp: CompNode,
    timeSec: number,
    assets: Record<string, MediaAsset>,
  ): THREE.Scene {
    if (this.scene && updateShotScene(this.scene, comp, timeSec, assets)) {
      return this.scene;
    }
    if (this.scene) disposeScene(this.scene);
    this.scene = buildShotScene(comp, timeSec, assets);
    return this.scene;
  }

  renderFrame(
    comp: CompNode,
    timeSec: number,
    width: number,
    height: number,
    assets: Record<string, MediaAsset>,
    orbit: OrbitOffset,
    gradeOverride?: ColorGradeState | null,
    viewportFrame?: ViewportFrameSpec,
  ): void {
    if (this.disposed || width <= 0 || height <= 0) return;

    const activeShot = findActiveShot(comp, timeSec);
    const fxLayer = activeShot?.layers.find((l) => l.type === 'effects' && l.visible);
    const activeEffects = fxLayer?.adjustmentEffects?.filter((e) => e.visible && e.mix > 0) ?? [];

    let evalTimeSec = timeSec;
    const stopMotionFx = activeEffects.find((e) => e.effectId === 'Stop motion');
    if (stopMotionFx && (fxLayer?.adjustmentStrength ?? 100) > 0) {
      const rateStr = String(stopMotionFx.params.rate ?? 'On 3s (10 fps)');
      const targetFps = rateStr.includes('15') ? 15 : rateStr.includes('7.5') ? 7.5 : 10;
      evalTimeSec = Math.floor(timeSec * targetFps) / targetFps;
    }

    const scene = this.ensureScene(comp, evalTimeSec, assets);
    if (activeShot?.room.enabled && !warnedRoomPmremUnavailable) {
      warnedRoomPmremUnavailable = true;
      console.warn('WebGPU/TSL renderer does not build the WebGL PMREM room environment; Room lighting is omitted.');
    }
    const localTimeSec = activeShot ? Math.max(0, evalTimeSec - activeShot.startTime) : 0;
    const evaluatedCam = evaluateCameraAtTime(activeShot?.camera, localTimeSec);
    configureCompCamera(this.camera, comp.width, comp.height, comp.lensMm, orbit, evaluatedCam, viewportFrame);

    let resolvedGrade: ColorGradeState | null = null;
    if (gradeOverride !== undefined) {
      resolvedGrade = gradeOverride;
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

    const effectiveBg = activeShot?.background ?? comp.background;
    if (needsPostFX) {
      this.bgHost.applyToScene(scene, effectiveBg, timeSec, width, height, assets);
      this.postFX.render(
        scene,
        this.camera,
        activeEffects,
        fxLayer?.adjustmentStrength ?? 100,
        timeSec,
        resolvedGrade,
      );
    } else {
      scene.background = null;
      (scene as THREE.Scene & { backgroundNode?: unknown }).backgroundNode = null;
      this.bgHost.render(this.renderer, effectiveBg, timeSec, width, height, assets);
      this.renderer.autoClear = false;
      this.renderer.render(scene, this.camera);
    }
  }

  getScene(): THREE.Scene | null {
    return this.scene;
  }

  getCamera(): THREE.PerspectiveCamera {
    return this.camera;
  }

  dispose(): void {
    this.disposed = true;
    if (this.scene) {
      disposeScene(this.scene);
      this.scene = null;
    }
    this.postFX.dispose();
    this.bgHost.dispose();
    this.renderer.dispose();
  }
}
