import * as THREE from 'three';
import { disposeRoomEnvironments } from '@/engine/lighting/RoomEnvironment';
import { PostFXComposer } from '@/engine/postfx/PostFXComposer';
import { BackgroundHost } from '@/engine/shaders/backgrounds/BackgroundHost';
import { buildShotScene, disposeScene, updateShotScene } from '@/engine/webgl/SceneGraphBuilder';
import { renderCompFrame } from '@/engine/webgl/render-comp-frame';
import type { CompNode, MediaAsset } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';

/**
 * Headless deterministic Three.js WebGL2 renderer shared by
 * ThumbnailCaptureDriver, ImageExportCapture, and offline Video Export.
 * Uses the same unified `renderCompFrame` pipeline as live `WebGLCanvas`
 * (including Stop Motion, Depth of Field, PMREM IBL, 18 background shaders, 34 Post-FX, and Color Grading)
 * and reuses its scene graph across frames via `updateShotScene`.
 */
export class OffscreenRenderHost {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly backgroundHost = new BackgroundHost();
  private readonly postFX = new PostFXComposer();
  private scene: THREE.Scene | null = null;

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
    this.renderer.localClippingEnabled = true;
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

    renderCompFrame({
      renderer: this.renderer,
      camera: this.camera,
      backgroundHost: this.backgroundHost,
      postFX: this.postFX,
      comp,
      timeSec,
      width,
      height,
      resolveScene: (evalTimeSec) => {
        if (this.scene && updateShotScene(this.scene, comp, evalTimeSec, assets)) {
          return this.scene;
        }
        if (this.scene) disposeScene(this.scene);
        this.scene = buildShotScene(comp, evalTimeSec, assets, this.renderer);
        return this.scene;
      },
    });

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
    if (this.scene) {
      disposeScene(this.scene);
      this.scene = null;
    }
    disposeRoomEnvironments(this.renderer);
    this.postFX.dispose();
    this.backgroundHost.dispose();
    this.renderer.dispose();
  }
}
