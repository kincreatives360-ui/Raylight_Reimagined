import * as THREE from 'three';
import { PostFXComposer } from '@/engine/postfx/PostFXComposer';
import { BackgroundHost } from '@/engine/shaders/backgrounds/BackgroundHost';
import { configureCompCamera, evaluateCameraAtTime } from '@/engine/webgl/CameraController';
import { buildShotScene, disposeScene, findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import type { CompNode, MediaAsset } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { isGradeModified, useVideoGradeStore } from '@/stores/video-grade-store';

/**
 * Headless deterministic Three.js WebGL2 renderer shared by
 * ThumbnailCaptureDriver, ImageExportCapture, and offline Video Export.
 * Matches live WebGLCanvas output including all 18 background shaders and 34 Post-FX shaders.
 */
export class OffscreenRenderHost {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly backgroundHost = new BackgroundHost();
  private readonly postFX = new PostFXComposer();

  constructor(width = 1920, height = 1080) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  renderFrame(
    comp: CompNode,
    timeSec: number,
    width = comp.width,
    height = comp.height,
    assets: Record<string, MediaAsset> = useDocumentStore.getState().document.assets,
  ): HTMLCanvasElement {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.renderer.setSize(width, height, false);
    }
    const activeShot = findActiveShot(comp, timeSec);
    const localTimeSec = activeShot ? Math.max(0, timeSec - activeShot.startTime) : 0;
    const evaluatedCam = evaluateCameraAtTime(activeShot?.camera, localTimeSec);
    configureCompCamera(this.camera, comp.width, comp.height, comp.lensMm, { yawDeg: 0, pitchDeg: 0 }, evaluatedCam);

    const scene = buildShotScene(comp, timeSec, assets);
    try {
      const fxLayer = activeShot?.layers.find((l) => l.type === 'effects' && l.visible);
      const activeEffects = fxLayer?.adjustmentEffects?.filter((e) => e.visible && e.mix > 0) ?? [];
      const gradeStore = useVideoGradeStore.getState();
      const shotGrade = activeShot ? gradeStore.gradesByKey[`shot:${activeShot.id}`] : undefined;
      const resolvedGrade =
        !gradeStore.bypassGrade && shotGrade && isGradeModified(shotGrade) ? shotGrade : null;

      const needsPostFX =
        (activeEffects.length > 0 && (fxLayer?.adjustmentStrength ?? 100) > 0) ||
        resolvedGrade !== null;

      if (needsPostFX) {
        const inputTarget = this.postFX.getInputTarget(width, height);
        this.renderer.setRenderTarget(inputTarget);
        this.backgroundHost.render(this.renderer, comp.background, timeSec, width, height);
        this.renderer.autoClear = false;
        this.renderer.render(scene, this.camera);
        this.postFX.composeToScreen(
          this.renderer,
          activeEffects,
          fxLayer?.adjustmentStrength ?? 100,
          timeSec,
          width,
          height,
          resolvedGrade,
          activeShot?.layers ?? [],
        );
      } else {
        this.renderer.setRenderTarget(null);
        this.backgroundHost.render(this.renderer, comp.background, timeSec, width, height);
        this.renderer.autoClear = false;
        this.renderer.render(scene, this.camera);
      }
    } finally {
      disposeScene(scene);
    }
    return this.canvas;
  }

  captureDataUrl(
    comp: CompNode,
    timeSec: number,
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/png',
    scale = 1,
  ): string {
    const w = Math.round(comp.width * scale);
    const h = Math.round(comp.height * scale);
    this.renderFrame(comp, timeSec, w, h);
    return this.canvas.toDataURL(mimeType, 0.94);
  }

  dispose(): void {
    this.postFX.dispose();
    this.backgroundHost.dispose();
    this.renderer.dispose();
  }
}
