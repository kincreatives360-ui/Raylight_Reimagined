import * as THREE from 'three';
import { PostFXComposer, type DofRenderContext } from '@/engine/postfx/PostFXComposer';
import { createDofReticleGuide, resolveDofFocusPoint } from '@/engine/postfx/dof-math';
import { BackgroundHost } from '@/engine/shaders/backgrounds/BackgroundHost';
import {
  configureCompCamera,
  type OrbitOffset,
  type ViewportFrameSpec,
} from '@/engine/webgl/CameraController';
import { getCachedImageTexture } from '@/engine/media/VideoTexturePool';
import { disposeObjectTree } from '@/engine/webgl/SceneGraphBuilder';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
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

  const frame = resolveCameraFrame(comp, timeSec);
  const activeShot = frame.shot;
  const fxLayer = activeShot?.layers.find((l) => l.type === 'effects' && l.visible);
  const activeEffects = fxLayer?.adjustmentEffects?.filter((e) => e.visible && e.mix > 0) ?? [];

  // Stop motion effect quantizes scene/camera evaluation time to stepped frame rates
  const evalTimeSec = frame.evalTimeSec;

  const scene = resolveScene(evalTimeSec);
  if (!scene) return;

  const localTimeSec = frame.localTimeSec;
  configureCompCamera(camera, comp.width, comp.height, comp.lensMm, orbit, frame.camera, viewportFrame);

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

    // 3D Liquid Glass pre-pass & Surface Shader light direction sync
    const glassMeshes: THREE.Mesh[] = [];
    const surfaceShaderMeshes: THREE.Mesh[] = [];
    if (!scene.overrideMaterial) {
      scene.traverse((obj) => {
        if (!obj.visible || !(obj as THREE.Mesh).isMesh) return;
        if (obj.userData.isLiquidGlass) glassMeshes.push(obj as THREE.Mesh);
        if (obj.userData.isSurfaceShader || obj.userData.isLiquidMetal) surfaceShaderMeshes.push(obj as THREE.Mesh);
      });
    }

    if (glassMeshes.length > 0 || surfaceShaderMeshes.length > 0) {
      camera.updateMatrixWorld();
      const viewLightDir = new THREE.Vector3(0.45, 0.72, 0.65).normalize();
      let foundLight = false;
      scene.traverse((obj) => {
        if (foundLight || obj.userData.isNeutralFallback) return;
        if ((obj as THREE.Light).isLight && !(obj as THREE.AmbientLight).isAmbientLight && !(obj as THREE.HemisphereLight).isHemisphereLight) {
          const pos = new THREE.Vector3();
          obj.getWorldPosition(pos);
          if (pos.lengthSq() > 1e-4) {
            pos.transformDirection(camera.matrixWorldInverse).normalize();
            viewLightDir.copy(pos);
            foundLight = true;
          }
        }
      });

      for (const m of surfaceShaderMeshes) {
        const mat = m.material;
        if (mat instanceof THREE.ShaderMaterial && (mat.userData.isSurfaceShader || mat.userData.isLiquidMetal) && mat.uniforms.uLightDir) {
          mat.uniforms.uLightDir.value.copy(viewLightDir);
        }
      }

      if (glassMeshes.length > 0) {
        for (const m of glassMeshes) m.visible = false;
        const backdropTarget = postFX.getGlassBackdropTarget(width, height, renderer.getPixelRatio());
        renderer.setRenderTarget(backdropTarget);
        backgroundHost.render(renderer, effectiveBackground, backgroundTime, width, height, assets);
        renderer.autoClear = false;
        renderer.render(scene, camera);

        for (const m of glassMeshes) {
          m.visible = true;
          const mat = m.material;
          if (mat instanceof THREE.ShaderMaterial && mat.userData.isLiquidGlass) {
            if (mat.uniforms.uBackdropTex) mat.uniforms.uBackdropTex.value = backdropTarget.texture;
            if (mat.uniforms.uHasBackdrop) mat.uniforms.uHasBackdrop.value = 1.0;
            if (mat.uniforms.uResolution) mat.uniforms.uResolution.value.set(backdropTarget.width, backdropTarget.height);
            if (mat.uniforms.uLightDir) mat.uniforms.uLightDir.value.copy(viewLightDir);
          }
        }
      }
    }

    if (needsPostFX) {
      const fxIndex = activeShot && fxLayer ? activeShot.layers.findIndex((l) => l.id === fxLayer.id) : -1;
      const topLaneIds =
        activeShot && fxLayer && !fxLayer.coverLayersOnTopLanes && fxIndex > 0
          ? new Set(activeShot.layers.slice(0, fxIndex).map((l) => l.id))
          : null;

      const hiddenTopObjs: THREE.Object3D[] = [];
      const hiddenBelowObjs: THREE.Object3D[] = [];
      if (topLaneIds && topLaneIds.size > 0) {
        scene.traverse((obj) => {
          const lid = obj.userData.layerId as string | undefined;
          if (!lid || !obj.visible) return;
          if (topLaneIds.has(lid)) {
            obj.visible = false;
            hiddenTopObjs.push(obj);
          } else {
            hiddenBelowObjs.push(obj);
          }
        });
      }

      try {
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

        if (hiddenTopObjs.length > 0) {
          for (const obj of hiddenBelowObjs) obj.visible = false;
          for (const obj of hiddenTopObjs) obj.visible = true;
          renderer.setRenderTarget(null);
          renderer.clearDepth();
          renderer.autoClear = false;
          renderer.render(scene, camera);
        }
      } finally {
        for (const obj of hiddenBelowObjs) obj.visible = true;
        for (const obj of hiddenTopObjs) obj.visible = true;
      }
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
