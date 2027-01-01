import * as THREE from 'three/webgpu';
import {
  configureCompCamera,
  evaluateCameraAtTime,
  type OrbitOffset,
  type ViewportFrameSpec,
} from '@/engine/webgl/CameraController';
import { buildShotScene, disposeObjectTree, disposeScene, findActiveShot, updateShotScene } from '@/engine/webgl/SceneGraphBuilder';
import { TslBackgroundHost } from '@/engine/webgpu/tsl-backgrounds';
import { updateNativeMaterials } from '@/engine/webgpu/native-materials';
import { NativePostFX } from '@/engine/webgpu/native-postfx';
import { NativeRoomEnvironments } from '@/engine/webgpu/native-room';
import { createDofReticleGuide, resolveDofFocusPoint } from '@/engine/postfx/dof-math';
import type { CompNode, MediaAsset } from '@/model/project-document';
import { isGradeModified, useVideoGradeStore, type ColorGradeState } from '@/stores/video-grade-store';
import type { RenderMetrics } from '@/engine/webgl/render-diagnostics';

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
 * - Renders supported scene layers using native node materials.
 */
export class WebGPUEngineHost {
  readonly renderer: THREE.WebGPURenderer;
  readonly isWebGPUBackend: boolean;
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly bgHost = new TslBackgroundHost();
  private readonly postFX: NativePostFX;
  private readonly rooms: NativeRoomEnvironments;
  private scene: THREE.Scene | null = null;
  private disposed = false;

  private constructor(renderer: THREE.WebGPURenderer, isWebGPU: boolean) {
    this.renderer = renderer;
    this.isWebGPUBackend = isWebGPU;
    this.postFX = new NativePostFX(renderer);
    this.rooms = new NativeRoomEnvironments(renderer);
  }

  static async create(
    opts: WebGPUEngineHostOptions,
    isDisposed: () => boolean,
  ): Promise<WebGPUEngineHost | null> {
    // Area lights require the LTC lookup textures in the node renderer.
    const { RectAreaLightTexturesLib } = await import('three/addons/lights/RectAreaLightTexturesLib.js');
    THREE.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());
    if (isDisposed()) return null;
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
    // Accumulate all passes for one application frame, then reset explicitly.
    renderer.info.autoReset = false;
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
    _timeSec: number,
    _assets: Record<string, MediaAsset>,
    orbit: OrbitOffset,
    viewportFrame?: ViewportFrameSpec,
  ): Promise<void> {
    if (this.disposed) return;
    const scene = this.ensureScene(comp, _timeSec, _assets);
    this.rooms.apply(scene, findActiveShot(comp, _timeSec)?.room);
    configureCompCamera(this.camera, comp.width, comp.height, comp.lensMm, orbit, undefined, viewportFrame);
    try {
      await this.renderer.compileAsync(scene, this.camera);
    } catch {
      // Safe fallback if driver doesn't support async compilation
    }
  }

  private ensureScene(comp: CompNode, timeSec: number, assets: Record<string, MediaAsset>): THREE.Scene {
    if (!this.scene || !updateShotScene(this.scene, comp, timeSec, assets)) {
      if (this.scene) disposeScene(this.scene);
      this.scene = buildShotScene(comp, timeSec, assets);
    }
    if (!updateNativeMaterials(this.scene)) {
      throw new Error('The scene contains a material without a native TSL implementation.');
    }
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
    editingDofEffectId?: string | null,
  ): void {
    if (this.disposed || width <= 0 || height <= 0) return;

    const activeShot = findActiveShot(comp, timeSec);
    const fxLayer = activeShot?.layers.find((layer) => layer.type === 'effects' && layer.visible);
    const effects = fxLayer?.adjustmentEffects?.filter((effect) => effect.visible && effect.mix > 0) ?? [];
    const stop = effects.find((effect) => effect.effectId === 'Stop motion');
    let evalTime = timeSec;
    if (stop && (fxLayer?.adjustmentStrength ?? 100) > 0) {
      const rate = String(stop.params.rate ?? 'On 3s (10 fps)');
      const fps = rate.includes('15') ? 15 : rate.includes('7.5') ? 7.5 : 10;
      evalTime = Math.floor(timeSec * fps) / fps;
    }
    const scene = this.ensureScene(comp, evalTime, assets);
    this.rooms.apply(scene, findActiveShot(comp, evalTime)?.room);
    this.renderer.info.reset();
    const localTimeSec = activeShot ? Math.max(0, evalTime - activeShot.startTime) : 0;
    const evaluatedCam = evaluateCameraAtTime(activeShot?.camera, localTimeSec);
    configureCompCamera(this.camera, comp.width, comp.height, comp.lensMm, orbit, evaluatedCam, viewportFrame);

    const effectiveBg = activeShot?.background ?? comp.background;
    let grade = gradeOverride ?? null;
    if (gradeOverride === undefined && activeShot) {
      const store = useVideoGradeStore.getState();
      const candidate = store.gradesByKey[`shot:${activeShot.id}`];
      if (!store.bypassGrade && candidate && isGradeModified(candidate)) grade = candidate;
    }
    const strength = fxLayer?.adjustmentStrength ?? 100;
    if (grade || (strength > 0 && effects.some((effect) => effect.effectId !== 'Stop motion'))) {
      this.bgHost.applyToScene(scene, effectiveBg, timeSec, width, height, assets);
      this.renderer.autoClear = true;
      const dofFx = effects.find((effect) => effect.effectId === 'Depth of field');
      const focus = dofFx ? resolveDofFocusPoint(dofFx, comp, activeShot, this.camera, localTimeSec) : null;
      const dof = focus && dofFx ? {
        cameraNear: this.camera.near, cameraFar: this.camera.far, focusDistPx: focus.focusDistPx,
        lensMm: comp.lensMm, sceneSizeCm: focus.sceneSizeCm,
        highlightsAbove: Number(dofFx.params.highlightsAbove ?? 70),
        showGuide: Boolean(editingDofEffectId && editingDofEffectId === dofFx.id),
      } : null;
      const guide = focus && dof?.showGuide ? createDofReticleGuide(focus.worldPos, focus.sceneSizeCm, comp.height) : null;
      if (guide) scene.add(guide);
      try {
        this.postFX.render(scene, this.camera, strength > 0 ? effects : [], strength, grade, timeSec,
          activeShot?.layers ?? [], comp.width, comp.height, dof);
      } finally {
        if (guide) {
          scene.remove(guide);
          disposeObjectTree(guide);
        }
      }
      return;
    }
    this.postFX.reset();
    this.bgHost.applyToScene(scene, effectiveBg, timeSec, width, height, assets);
    this.renderer.autoClear = true;
    this.renderer.render(scene, this.camera);
  }

  getScene(): THREE.Scene | null {
    return this.scene;
  }

  getCamera(): THREE.PerspectiveCamera {
    return this.camera;
  }

  getMetrics(width: number, height: number, hardwareClass: string | null, gpuTier: string | null): RenderMetrics {
    const { info, domElement } = this.renderer;
    return {
      backend: this.isWebGPUBackend ? 'webgpu' : 'webgl2', hardwareClass, gpuTier,
      calls: info.render.drawCalls, triangles: info.render.triangles,
      geometries: info.memory.geometries, textures: info.memory.textures,
      width, height, drawingBufferWidth: domElement.width, drawingBufferHeight: domElement.height,
      dpr: this.renderer.getPixelRatio(),
    };
  }

  dispose(): void {
    this.disposed = true;
    if (this.scene) disposeScene(this.scene);
    this.scene = null;
    this.postFX.dispose();
    this.rooms.dispose();
    this.bgHost.dispose();
    this.renderer.dispose();
  }
}
