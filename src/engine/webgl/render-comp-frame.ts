import * as THREE from 'three';
import { PostFXComposer, type DofRenderContext } from '@/engine/postfx/PostFXComposer';
import { createDofReticleGuide, resolveDofFocusPoint } from '@/engine/postfx/dof-math';
import { BackgroundHost } from '@/engine/shaders/backgrounds/BackgroundHost';
import {
  configureCompCamera,
  evaluateCameraAtTime,
  type OrbitOffset,
  type ViewportFrameSpec,
} from '@/engine/webgl/CameraController';
import { getCachedImageTexture } from '@/engine/media/VideoTexturePool';
import { disposeObjectTree, findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import type { CompNode, MediaAsset } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { isGradeModified, useVideoGradeStore, type ColorGradeState } from '@/stores/video-grade-store';

export interface RenderCompFrameOptions {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  backgroundHost: BackgroundHost;
  postFX: PostFXComposer;
  comp: CompNode;
  timeSec: number;
  /** Optional wall-clock time for live procedural shader backgrounds while paused. */
  bgTimeSec?: number;
  width: number;
  height: number;
  resolveScene: (evalTimeSec: number) => THREE.Scene | null;
  orbit?: OrbitOffset;
  gradeOverride?: ColorGradeState | null;
  editingDofEffectId?: string | null;
  interactive?: boolean;
  viewportFrame?: ViewportFrameSpec;
  assets?: Record<string, MediaAsset>;
}

/**
 * Unified deterministic Comp frame renderer shared by live `WebGLCanvas` and
 * headless `OffscreenRenderHost` (Thumbnail, Image Export, and Video Export).
 * Guarantees 100% parity for Stop Motion quantization, Depth of Field, 34 Post-FX, and Color Grading.
 */
export function renderCompFrame(opts: RenderCompFrameOptions): void {
  const {
    renderer,
    camera,
    backgroundHost,
    postFX,
    comp,
    timeSec,
    bgTimeSec,
    width,
    height,
    resolveScene,
    orbit = { yawDeg: 0, pitchDeg: 0 },
    gradeOverride,
    editingDofEffectId = null,
    interactive = false,
    viewportFrame,
  } = opts;

  if (width <= 0 || height <= 0) return;

  const activeShot = findActiveShot(comp, timeSec);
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

  const scene = resolveScene(evalTimeSec);
  if (!scene) return;

  const localTimeSec = activeShot ? Math.max(0, evalTimeSec - activeShot.startTime) : 0;
  const evaluatedCam = evaluateCameraAtTime(activeShot?.camera, localTimeSec);
  configureCompCamera(camera, comp.width, comp.height, comp.lensMm, orbit, evaluatedCam, viewportFrame);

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

  // Resolve Depth-Aware & Object-Aware Depth of Field context (+ optional interactive 3D reticle)
  const dofFx = activeEffects.find((e) => e.effectId === 'Depth of field') ?? null;
  let dofContext: DofRenderContext | null = null;
  let tempDofGuide: THREE.Group | null = null;
  if (dofFx) {
    const resolved = resolveDofFocusPoint(dofFx, comp, activeShot, camera, localTimeSec);
    const showGuide = Boolean(interactive && editingDofEffectId && editingDofEffectId === dofFx.id);
    dofContext = {
      cameraNear: camera.near,
      cameraFar: camera.far,
      focusDistPx: resolved.focusDistPx,
      lensMm: comp.lensMm,
      sceneSizeCm: resolved.sceneSizeCm,
      highlightsAbove: Number(dofFx.params.highlightsAbove ?? 70),
      showGuide,
    };
    if (showGuide) {
      tempDofGuide = createDofReticleGuide(resolved.worldPos, resolved.sceneSizeCm, comp.height);
      scene.add(tempDofGuide);
    }
  }

  try {
    const backgroundTime = bgTimeSec ?? timeSec;
    const effectiveBackground = activeShot?.background ?? comp.background;
    const assets = opts.assets ?? useDocumentStore.getState().document.assets;

    // Trigger preload of image background texture so subscribeMediaTextureReady fires when decoded
    if (effectiveBackground.type === 'image' && effectiveBackground.assetId) {
      const url = assets[effectiveBackground.assetId]?.url;
      if (url) getCachedImageTexture(url);
    }

    if (needsPostFX) {
      const inputTarget = postFX.getInputTarget(width, height, renderer.getPixelRatio());
      renderer.setRenderTarget(inputTarget);
      backgroundHost.render(renderer, effectiveBackground, backgroundTime, width, height, assets);
      renderer.autoClear = false;
      renderer.render(scene, camera);
      postFX.composeToScreen(
        renderer,
        activeEffects,
        fxLayer?.adjustmentStrength ?? 100,
        timeSec,
        width,
        height,
        resolvedGrade,
        activeShot?.layers ?? [],
        dofContext,
      );
    } else {
      renderer.setRenderTarget(null);
      backgroundHost.render(renderer, effectiveBackground, backgroundTime, width, height, assets);
      renderer.autoClear = false;
      renderer.render(scene, camera);
    }
  } finally {
    if (tempDofGuide) {
      scene.remove(tempDofGuide);
      disposeObjectTree(tempDofGuide);
    }
  }
}
