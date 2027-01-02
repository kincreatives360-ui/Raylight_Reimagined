import * as THREE from 'three';
import { createDeviceFrameActor } from '@/engine/actors/DeviceFrameActor';
import { createMediaActor } from '@/engine/actors/MediaActor';
import { createModelActor } from '@/engine/actors/ModelActor';
import { createShapeActor } from '@/engine/actors/ShapeActor';
import { createStagingActor } from '@/engine/actors/StagingActor';
import { createTextActor } from '@/engine/actors/TextActor';
import { evaluateLayerAtTime } from '@/engine/animation/evaluator';
import { computeClonerInstances } from '@/engine/cloner/cloner-layout';
import { resolveLayerDesignSystem } from '@/engine/design-system/components';
import {
  computeDesignSystemRevision,
  type DesignSystemContext,
} from '@/engine/design-system/styles-and-variables';
import { hashImageCrop } from '@/engine/media/image-crop';
import { hashLayerPaints, resolveLayerFills, resolveLayerStrokes } from '@/engine/paint/paint-model';
import { resolveLayerVectorGeometry } from '@/engine/vector/normalize-vector-geometry';
import { hashVectorGeometry } from '@/engine/vector/vector-to-shape';
import { findLayerById, isArrangeActive } from '@/lib/layer-tree-ops';
import { createThreeLight, evaluateLightAtTime, updateThreeLightInPlace } from '@/engine/lighting/LightActor';
import {
  applyRoomEnvironment,
  evaluateRoomAtTime,
  updateRoomEnvironmentInPlace,
} from '@/engine/lighting/RoomEnvironment';
import { getCachedVideoTexture } from '@/engine/media/VideoTexturePool';
import { HEATMAP_DEFAULTS } from '@/engine/shaders/layer-effects/Heatmap';
import {
  resolveSurfaceShaderPresetIndex,
  resolveSurfaceShaderSpeed,
} from '@/engine/shaders/layer-effects/SurfaceShaders';
import { applyLayerTransform } from '@/engine/webgl/TransformEngine';
import { getMaterialSource } from '@/engine/webgl/native-material-source';
import type { CompNode, LayerNode, MediaAsset, ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useVideoGradeStore } from '@/stores/video-grade-store';

import { findActiveShot } from '@/engine/webgl/camera-frame';
export { findActiveShot } from '@/engine/webgl/camera-frame';

/**
 * Shared shot-targeting resolver: prefers drilled-in `activeShotId`, then `selectedShotId`,
 * then the shot under `currentTimeSec`, falling back to `comp.shots[0]`.
 */
export function resolveTargetShot(
  comp: CompNode | undefined | null,
  activeShotId: string | null,
  selectedShotId: string | null,
  currentTimeSec: number,
): ShotNode | null {
  if (!comp || comp.shots.length === 0) return null;
  if (activeShotId) {
    const active = comp.shots.find((s) => s.id === activeShotId);
    if (active) return active;
  }
  if (selectedShotId) {
    const selected = comp.shots.find((s) => s.id === selectedShotId);
    if (selected) return selected;
  }
  return findActiveShot(comp, currentTimeSec) ?? comp.shots[0] ?? null;
}

function hasTimeVaryingDeform(layer: LayerNode): boolean {
  return layer.layerEffects.some(
    (fx) =>
      fx.visible &&
      (fx.effectId === 'Fabric' || (fx.effectId === 'Warp' && String(fx.params.mode ?? 'Bulge') === 'Ripple')),
  );
}

function computeLayerStructuralKey(
  layer: LayerNode,
  localTimeSec: number,
  shotLayers?: LayerNode[],
): string {
  const t = layer.transform;
  const typoKey = layer.typography ? JSON.stringify(layer.typography) : '';
  let textPathKey = '';
  if (layer.type === 'text' && layer.typography?.textPath?.layerId && shotLayers) {
    const pathLayer = findLayerById(shotLayers, layer.typography.textPath.layerId);
    const pathVg = pathLayer ? resolveLayerVectorGeometry(pathLayer) : null;
    if (pathVg) textPathKey = `|tp:${hashVectorGeometry(pathVg)}`;
  }
  const deformTick = hasTimeVaryingDeform(layer) ? `|t:${Math.round(localTimeSec * 60)}` : '';
  let clonerKey = '';
  if (isArrangeActive(layer)) {
    const insts = layer.clonerInstances ?? [];
    let sig = 0;
    for (let i = 0; i < insts.length; i++) {
      const it = insts[i];
      sig += (it.x * 1.3 + it.y * 2.1 + it.z * 0.7 + it.scale * 17 + it.opacity * 11) * (i + 1);
    }
    clonerKey = `|cl:${insts.length}:${sig.toFixed(2)}:${layer.cloner?.membersFollowAnimation ? 1 : 0}:${layer.cloner?.pick ?? ''}:${layer.cloner?.arrange.faceCamera ? 1 : 0}:${JSON.stringify(layer.cloner?.arrange ?? {})}:${JSON.stringify(layer.cloner?.effectors ?? [])}`;
  }
  const frameKey =
    layer.type === 'frame'
      ? `|fr:${layer.clipContent ? 1 : 0}:${layer.autoLayout?.enabled ? JSON.stringify(layer.autoLayout) : 0}:${layer.layoutSizing ? JSON.stringify(layer.layoutSizing) : ''}`
      : layer.layoutSizing || layer.autoLayoutChild
        ? `|ls:${JSON.stringify(layer.layoutSizing ?? null)}:${JSON.stringify(layer.autoLayoutChild ?? null)}`
        : '';
  const cornerKey =
    layer.individualCorners && layer.cornerRadii
      ? `${layer.cornerRadii.tl},${layer.cornerRadii.tr},${layer.cornerRadii.br},${layer.cornerRadii.bl}`
      : layer.cornerRadius.toFixed(1);
  const vectorGeom = resolveLayerVectorGeometry(layer);
  const vectorKey = vectorGeom ? `|vg:${hashVectorGeometry(vectorGeom)}` : '';
  const paintKey = `|pt:${hashLayerPaints(layer)}`;
  const cropKey =
    layer.type === 'image' || layer.type === 'video'
      ? `|cr:${layer.assetId ?? ''}:${hashImageCrop(layer.imageCrop)}`
      : '';
  const polyKey = layer.type === 'polygon' ? `|ps:${layer.polygonSides ?? 3}` : '';
  return `${t.width.toFixed(1)}|${t.height.toFixed(1)}|${t.depth.toFixed(1)}|${cornerKey}${polyKey}|${typoKey}${textPathKey}|shimmer:${layer.textShimmer ? 1 : 0}${deformTick}${clonerKey}${frameKey}${vectorKey}${paintKey}${cropKey}`;
}

function snapshotInitialOpacity(root: THREE.Object3D, layerOpacityPct: number): void {
  const scale = Math.max(0.001, layerOpacityPct / 100);
  root.traverse((child) => {
    if (child.userData.isFrameHitPlane) return;
    const mesh = child as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of mats) {
      const mat = getMaterialSource(material);
      if (mat instanceof THREE.ShaderMaterial && mat.uniforms?.uOpacity) {
        if (mat.userData.baseOpacityAt100 === undefined) {
          mat.userData.baseOpacityAt100 = Number(mat.uniforms.uOpacity.value ?? 1) / scale;
        }
      } else if ('opacity' in mat && typeof mat.opacity === 'number') {
        if (mat.userData.baseOpacityAt100 === undefined) {
          mat.userData.baseOpacityAt100 = mat.opacity / scale;
        }
      }
    }
  });
}

function updateLayerVisualsInPlace(
  root: THREE.Object3D,
  evaluated: LayerNode,
  assets: Record<string, MediaAsset>,
  localTimeSec: number,
): void {
  const nextScale = Math.min(1, Math.max(0, evaluated.opacity / 100));
  const prevOpacity = root.userData.lastOpacityPct as number | undefined;
  const opacityChanged = prevOpacity === undefined || Math.abs(prevOpacity - evaluated.opacity) > 0.05;

  // Seek cached video texture in place without rebuilding geometry/material
  if (evaluated.type === 'video' && evaluated.assetId) {
    const asset = assets[evaluated.assetId];
    if (asset?.url) {
      getCachedVideoTexture(asset.url, localTimeSec);
    }
  }

  root.traverse((child) => {
    if (child.userData.isFrameHitPlane) return;
    const mesh = child as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

    for (const material of mats) {
      const mat = getMaterialSource(material);
      if (mat instanceof THREE.ShaderMaterial && mat.uniforms.uPhase && evaluated.textShimmer) {
        mat.uniforms.uPhase.value = evaluated.textShimmer.phase;
        mat.uniforms.uIntensity.value = evaluated.textShimmer.intensity;
      }
      if (opacityChanged) {
        if (mat instanceof THREE.ShaderMaterial && mat.uniforms?.uOpacity) {
          const base = Number(mat.userData.baseOpacityAt100 ?? 1);
          mat.uniforms.uOpacity.value = base * nextScale;
        } else if ('opacity' in mat && typeof mat.opacity === 'number') {
          const base = Number(mat.userData.baseOpacityAt100 ?? 1);
          mat.opacity = base * nextScale;
          if (mat.opacity < 0.999 && !mat.transparent) {
            mat.transparent = true;
            mat.needsUpdate = true;
          }
        }
      }

      // Update time-varying per-layer shader uniforms in place (Agent glow, Spectrum, Liquid metal, Heatmap, Surface shader)
      const fxAnim = child.userData.fxAnim as
        | { kind: 'agentGlow'; speed: number }
        | { kind: 'spectrum'; baseOffset: number; flow: number }
        | { kind: 'liquidMetal'; speed: number }
        | { kind: 'heatmap'; speed: number }
        | { kind: 'surfaceShader'; speed: number }
        | undefined;
      if (fxAnim && mat instanceof THREE.ShaderMaterial) {
        if (fxAnim.kind === 'agentGlow' && mat.uniforms.uSweepAngle) {
          mat.uniforms.uSweepAngle.value = localTimeSec * fxAnim.speed * 2.4;
        } else if (fxAnim.kind === 'spectrum' && mat.uniforms.uSpectrumOffset) {
          mat.uniforms.uSpectrumOffset.value = fxAnim.baseOffset + fxAnim.flow * localTimeSec;
        } else if (fxAnim.kind === 'liquidMetal') {
          const lmFx = evaluated.layerEffects.find((fx) => fx.effectId === 'Liquid metal' && fx.visible);
          const spd = lmFx ? Number(lmFx.params.speed ?? 1) : fxAnim.speed;
          if (mat.uniforms.uTime) mat.uniforms.uTime.value = localTimeSec * spd;
          if (lmFx) {
            if (mat.uniforms.uColorTint) {
              const hex = String(lmFx.params.colorTint ?? 'FFFFFF').replace(/^#/, '') || 'FFFFFF';
              (mat.uniforms.uColorTint.value as THREE.Color).set(`#${hex}`);
            }
            if (mat.uniforms.uRepetition) mat.uniforms.uRepetition.value = Number(lmFx.params.repetition ?? 2);
            if (mat.uniforms.uContour) mat.uniforms.uContour.value = Number(lmFx.params.contour ?? 0.4);
            if (mat.uniforms.uDistortion) mat.uniforms.uDistortion.value = Number(lmFx.params.distortion ?? 0.07);
            if (mat.uniforms.uSoftness) mat.uniforms.uSoftness.value = Number(lmFx.params.softness ?? 0.1);
            if (mat.uniforms.uAngle) mat.uniforms.uAngle.value = Number(lmFx.params.angle ?? 70);
            if (mat.uniforms.uShiftRed) mat.uniforms.uShiftRed.value = Number(lmFx.params.shiftRed ?? 0.3);
            if (mat.uniforms.uShiftBlue) mat.uniforms.uShiftBlue.value = Number(lmFx.params.shiftBlue ?? 0.3);
            if (mat.uniforms.uScale) mat.uniforms.uScale.value = Number(lmFx.params.scale ?? 1);
          }
        } else if (fxAnim.kind === 'heatmap') {
          const hmFx = evaluated.layerEffects.find((fx) => fx.effectId === 'Heatmap' && fx.visible);
          const spd = hmFx ? Number(hmFx.params.speed ?? HEATMAP_DEFAULTS.speed) : fxAnim.speed;
          if (mat.uniforms.uTime) mat.uniforms.uTime.value = localTimeSec * spd;
          if (hmFx) {
            if (mat.uniforms.uColorBack) {
              const backHex = String(hmFx.params.colorBack ?? HEATMAP_DEFAULTS.colorBack).replace(/^#/, '') || HEATMAP_DEFAULTS.colorBack;
              (mat.uniforms.uColorBack.value as THREE.Color).set(`#${backHex}`);
            }
            if (mat.uniforms.uColorCount) {
              mat.uniforms.uColorCount.value = Math.max(1, Math.min(10, Math.round(Number(hmFx.params.colorCount ?? HEATMAP_DEFAULTS.colorCount))));
            }
            if (mat.uniforms.uContour) mat.uniforms.uContour.value = Number(hmFx.params.contour ?? HEATMAP_DEFAULTS.contour);
            if (mat.uniforms.uAngle) mat.uniforms.uAngle.value = Number(hmFx.params.angle ?? HEATMAP_DEFAULTS.angle);
            if (mat.uniforms.uNoise) mat.uniforms.uNoise.value = Number(hmFx.params.noise ?? HEATMAP_DEFAULTS.noise);
            if (mat.uniforms.uInnerGlow) mat.uniforms.uInnerGlow.value = Number(hmFx.params.innerGlow ?? HEATMAP_DEFAULTS.innerGlow);
            if (mat.uniforms.uOuterGlow) mat.uniforms.uOuterGlow.value = Number(hmFx.params.outerGlow ?? HEATMAP_DEFAULTS.outerGlow);
            if (mat.uniforms.uScale) mat.uniforms.uScale.value = Number(hmFx.params.scale ?? HEATMAP_DEFAULTS.scale);
            if (mat.uniforms.uRotation) mat.uniforms.uRotation.value = Number(hmFx.params.rotation ?? HEATMAP_DEFAULTS.rotation);
            if (mat.uniforms.uOffset) {
              (mat.uniforms.uOffset.value as THREE.Vector2).set(
                Number(hmFx.params.offsetX ?? HEATMAP_DEFAULTS.offsetX),
                Number(hmFx.params.offsetY ?? HEATMAP_DEFAULTS.offsetY),
              );
            }
            const colors = mat.uniforms.uColors?.value as THREE.Color[] | undefined;
            if (colors && colors.length === 10) {
              const keys = ['color1', 'color2', 'color3', 'color4', 'color5', 'color6', 'color7', 'color8', 'color9', 'color10'] as const;
              const defs = [
                HEATMAP_DEFAULTS.color1,
                HEATMAP_DEFAULTS.color2,
                HEATMAP_DEFAULTS.color3,
                HEATMAP_DEFAULTS.color4,
                HEATMAP_DEFAULTS.color5,
                HEATMAP_DEFAULTS.color6,
                HEATMAP_DEFAULTS.color7,
                HEATMAP_DEFAULTS.color8,
                HEATMAP_DEFAULTS.color9,
                HEATMAP_DEFAULTS.color10,
              ];
              for (let i = 0; i < 10; i++) {
                const hex = String(hmFx.params[keys[i]] ?? defs[i]).replace(/^#/, '') || defs[i];
                colors[i].set(`#${hex}`);
              }
            }
          }
        } else if (fxAnim.kind === 'surfaceShader') {
          const ssFx = evaluated.layerEffects.find((fx) => fx.effectId === 'Surface shader' && fx.visible);
          const spd = ssFx ? resolveSurfaceShaderSpeed(String(ssFx.params.speed ?? '1×')) : fxAnim.speed;
          if (mat.uniforms.uTime) mat.uniforms.uTime.value = localTimeSec * spd;
          if (ssFx) {
            if (mat.uniforms.uPreset) mat.uniforms.uPreset.value = resolveSurfaceShaderPresetIndex(String(ssFx.params.preset ?? 'Liquid metal'));
            if (mat.uniforms.uRepetition) mat.uniforms.uRepetition.value = Number(ssFx.params.repetition ?? 200);
            if (mat.uniforms.uContour) mat.uniforms.uContour.value = Number(ssFx.params.contour ?? 71);
            if (mat.uniforms.uDistortion) mat.uniforms.uDistortion.value = Number(ssFx.params.distortion ?? 7);
            if (mat.uniforms.uIntensity) mat.uniforms.uIntensity.value = Number(ssFx.params.intensity ?? 20);
            if (mat.uniforms.uAngle) mat.uniforms.uAngle.value = Number(ssFx.params.angle ?? 70);
            if (mat.uniforms.uPolish) mat.uniforms.uPolish.value = Number(ssFx.params.polish ?? 90);
            if (mat.uniforms.uPhase) mat.uniforms.uPhase.value = Number(ssFx.params.phase ?? 256);
          }
        }
      }

      if (mat instanceof THREE.ShaderMaterial && mat.userData.isLiquidGlass) {
        const lgFx = evaluated.layerEffects.find((fx) => fx.effectId === 'Liquid glass' && fx.visible);
        if (lgFx) {
          if (mat.uniforms.uFrost) mat.uniforms.uFrost.value = Number(lgFx.params.frost ?? 8);
          if (mat.uniforms.uRefract) mat.uniforms.uRefract.value = Number(lgFx.params.refract ?? 50);
          if (mat.uniforms.uDisperse) mat.uniforms.uDisperse.value = Number(lgFx.params.disperse ?? 40);
          if (mat.uniforms.uShine) mat.uniforms.uShine.value = Number(lgFx.params.shine ?? 100);
          if (mat.uniforms.uSheenThickness) mat.uniforms.uSheenThickness.value = Number(lgFx.params.sheenThickness ?? 3.5);
          if (mat.uniforms.uSpecular) mat.uniforms.uSpecular.value = Number(lgFx.params.specular ?? 1.55);
          if (mat.uniforms.uLensDepth) mat.uniforms.uLensDepth.value = Number(lgFx.params.depth ?? 95);
          if (mat.uniforms.uCurvature) mat.uniforms.uCurvature.value = Number(lgFx.params.curvature ?? 50);
          if (mat.uniforms.uBend) mat.uniforms.uBend.value = Number(lgFx.params.bend ?? 40);
          if (mat.uniforms.uBendWidth) mat.uniforms.uBendWidth.value = Number(lgFx.params.bendWidth ?? 12);
          if (mat.uniforms.uSheenAngle) mat.uniforms.uSheenAngle.value = Number(lgFx.params.sheenAngle ?? -45);
          if (mat.uniforms.uGlow) mat.uniforms.uGlow.value = Number(lgFx.params.glow ?? 15);
          if (mat.uniforms.uVeil) mat.uniforms.uVeil.value = Number(lgFx.params.veil ?? 0);
        }
      }
    }
  });

  root.userData.lastOpacityPct = evaluated.opacity;
}

function buildLayerObject(
  layer: LayerNode,
  assets: Record<string, MediaAsset>,
  localTimeSec: number,
  useLitMaterials: boolean,
  shotLayers?: LayerNode[],
): THREE.Object3D {
  let obj: THREE.Object3D;

  if (layer.type === 'group') {
    const grp = new THREE.Group();
    grp.name = layer.id;
    grp.userData.layerId = layer.id;
    layer.children?.forEach((child, idx) => {
      const childObj = buildLayerObject(child, assets, localTimeSec, useLitMaterials, shotLayers);
      applyLayerTransform(childObj, child, idx);
      grp.add(childObj);
    });
    obj = grp;
  } else if (layer.type === 'frame' || layer.type === 'cloner') {
    const grp = new THREE.Group();
    grp.name = layer.id;
    grp.userData.layerId = layer.id;

    // Frame surface backdrop (fill / stroke / rounded corners) when enabled on Frame,
    // or an invisible raycast hit plane so empty/transparent Frames remain clickable on canvas
    if (layer.type === 'frame') {
      const hasAnyFill = resolveLayerFills(layer).some((f) => f.enabled && f.opacity > 0);
      const hasAnyStroke = resolveLayerStrokes(layer).some((s) => s.enabled && s.width > 0 && s.opacity > 0);
      if (hasAnyFill || hasAnyStroke || layer.layerEffects.length > 0) {
        const surfaceNode: LayerNode = {
          ...layer,
          type: 'rectangle',
          transform: { ...layer.transform, x: 0, y: 0, z: -0.5, rotation: 0, tiltX: 0, tiltY: 0, scale: 100 },
        };
        const surfaceObj = createShapeActor(surfaceNode, useLitMaterials, localTimeSec);
        surfaceObj.userData.isFrameBackdrop = true;
        surfaceObj.userData.layerId = layer.id;
        surfaceObj.position.set(0, 0, -0.5);
        grp.add(surfaceObj);
      } else {
        const hitGeo = new THREE.PlaneGeometry(Math.max(4, layer.transform.width), Math.max(4, layer.transform.height));
        const hitMat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
          colorWrite: false,
          side: THREE.DoubleSide,
        });
        const hitPlane = new THREE.Mesh(hitGeo, hitMat);
        hitPlane.position.set(0, 0, -0.5);
        hitPlane.userData.isFrameHitPlane = true;
        hitPlane.userData.isFrameBackdrop = true;
        hitPlane.userData.layerId = layer.id;
        grp.add(hitPlane);
      }
    }

    const children = layer.children ?? [];
    if (isArrangeActive(layer)) {
      const instances = layer.clonerInstances ?? computeClonerInstances(layer);
      const faceCamera = Boolean(layer.cloner?.arrange.faceCamera || layer.cloner?.arrange.facing === 'Face camera');
      if (children.length > 0) {
        instances.forEach((inst, idx) => {
          const template = children[inst.childIndex % children.length];
          if (!template || !template.visible) return;
          const counterTiltX = faceCamera ? -layer.transform.tiltX : 0;
          const counterTiltY = faceCamera ? -layer.transform.tiltY : 0;
          const instanceNode: LayerNode = {
            ...template,
            transform: {
              ...template.transform,
              x: inst.x,
              y: inst.y,
              z: template.transform.z + inst.z,
              rotation: template.transform.rotation + inst.rotation,
              tiltX: template.transform.tiltX + inst.tiltX + counterTiltX,
              tiltY: template.transform.tiltY + inst.tiltY + counterTiltY,
              scale: template.transform.scale * inst.scale,
            },
            opacity: template.opacity * inst.opacity,
          };
          const childObj = buildLayerObject(instanceNode, assets, localTimeSec, useLitMaterials, shotLayers);
          applyLayerTransform(childObj, instanceNode, idx);
          grp.add(childObj);
        });
      }
    } else {
      children.forEach((child, idx) => {
        const childObj = buildLayerObject(child, assets, localTimeSec, useLitMaterials, shotLayers);
        applyLayerTransform(childObj, child, idx);
        grp.add(childObj);
      });
    }
    obj = grp;
  } else if (layer.type === 'effects' || layer.type === 'audio') {
    const empty = new THREE.Group();
    empty.name = layer.id;
    obj = empty;
  } else if (layer.type === 'text') {
    const pathSourceLayer =
      layer.typography?.textPath?.layerId && shotLayers
        ? findLayerById(shotLayers, layer.typography.textPath.layerId)
        : null;
    obj = createTextActor(layer, useLitMaterials, localTimeSec, pathSourceLayer);
  } else if (layer.type === 'model') {
    obj = createModelActor(layer, assets);
  } else if (layer.type === 'image' || layer.type === 'video') {
    const actor = layer.deviceFrame?.enabled
      ? createDeviceFrameActor(layer, assets, localTimeSec)
      : createMediaActor(layer, assets, localTimeSec, useLitMaterials);
    if (layer.staging) {
      actor.add(createStagingActor(layer.staging));
    }
    obj = actor;
  } else {
    obj = createShapeActor(layer, useLitMaterials, localTimeSec);
  }

  obj.userData.layerId = layer.id;
  obj.userData.structuralKey = computeLayerStructuralKey(layer, localTimeSec, shotLayers);
  obj.userData.lastOpacityPct = layer.opacity;
  snapshotInitialOpacity(obj, layer.opacity);
  return obj;
}

/**
 * Adds a hidden neutral studio lighting rig when no user lights or room lighting are active,
 * preventing PBR meshes from rendering pitch black while remaining invisible to the UI.
 */
function applyNeutralFallbackLighting(scene: THREE.Scene): void {
  const ambient = new THREE.AmbientLight(0xffffff, 0.85);
  ambient.userData.isNeutralFallback = true;
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x9ca3af, 0.55);
  hemi.userData.isNeutralFallback = true;
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, 0.5);
  key.position.set(600, 900, 1200);
  key.userData.isNeutralFallback = true;
  scene.add(key);
}

function applyGroupClipPlanes(obj: THREE.Object3D, layer: LayerNode): void {
  if (layer.type !== 'group' && layer.type !== 'frame') return;
  const clipByFrame = layer.type === 'frame' && Boolean(layer.clipContent);
  const hasGroupMask = Boolean(layer.mask.enabled && layer.mask.visible);
  if (!clipByFrame && !hasGroupMask) {
    obj.traverse((node) => {
      const m = (node as THREE.Mesh).material;
      if (!m) return;
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) mat.clippingPlanes = null;
    });
    return;
  }
  const grow = hasGroupMask ? layer.mask.grow : 0;
  const halfW = Math.max(8, layer.transform.width / 2 + grow);
  const halfH = Math.max(8, layer.transform.height / 2 + grow);
  obj.updateMatrixWorld(true);
  const planes = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), halfW).applyMatrix4(obj.matrixWorld),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), halfW).applyMatrix4(obj.matrixWorld),
    new THREE.Plane(new THREE.Vector3(0, 1, 0), halfH).applyMatrix4(obj.matrixWorld),
    new THREE.Plane(new THREE.Vector3(0, -1, 0), halfH).applyMatrix4(obj.matrixWorld),
  ];
  for (const childObj of obj.children) {
    if (childObj.userData.isFrameBackdrop) continue;
    childObj.traverse((node) => {
      const m = (node as THREE.Mesh).material;
      if (!m) return;
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) {
        mat.clippingPlanes = planes;
        mat.clipShadows = true;
      }
    });
  }
}

/**
 * Builds a deterministic Three.js Scene for the active Shot at timeSec using all
 * Stage S04 actors (Shapes, Text, Media, 8 Device Frames, Staging, Room 6 HDRIs, 4 Lights, 3D Models).
 */
export function buildShotScene(
  comp: CompNode,
  timeSec: number,
  assets: Record<string, MediaAsset> = {},
  renderer?: THREE.WebGLRenderer,
  designSystem?: DesignSystemContext | null,
): THREE.Scene {
  const scene = new THREE.Scene();
  const shot = findActiveShot(comp, timeSec);
  if (!shot) return scene;

  const dsCtx = designSystem === undefined ? useDocumentStore.getState().document : designSystem;
  const dsRev = computeDesignSystemRevision(dsCtx);

  const localTimeSec = Math.max(0, timeSec - shot.startTime);
  const hasActiveRoom = Boolean(
    shot.room.enabled && (shot.room.ambience > 0 || (shot.room.animations?.length ?? 0) > 0),
  );
  const activeUserLights = shot.lights.filter(
    (l) => l.visible && (l.intensity > 0 || (l.animations?.length ?? 0) > 0),
  );
  const hasCustomLighting = hasActiveRoom || activeUserLights.length > 0;

  scene.userData.compRef = comp;
  scene.userData.shotId = shot.id;
  scene.userData.assetsRef = assets;
  scene.userData.designSystemRev = dsRev;
  scene.userData.useLitMaterials = hasCustomLighting;
  scene.userData.bypassGrade = useVideoGradeStore.getState().bypassGrade;
  scene.userData.lastTimeSec = timeSec;

  if (hasCustomLighting) {
    // User-controlled Room HDRI environment rig (6 environments + PMREM IBL)
    if (hasActiveRoom) {
      applyRoomEnvironment(scene, evaluateRoomAtTime(shot.room, localTimeSec), renderer);
    }

    // User-controlled 3D lights (Spot, Point, Area, Sun)
    for (const lightActor of activeUserLights) {
      const obj = createThreeLight(evaluateLightAtTime(lightActor, localTimeSec));
      if (obj) scene.add(obj);
    }
  } else {
    // Hidden neutral default studio lighting when no custom lights/room are active
    applyNeutralFallbackLighting(scene);
  }

  // Layer hierarchy (resolve components/styles/variables, then evaluate declaratively at shot-local time)
  const resolvedShotLayers = shot.layers.map((layer) => resolveLayerDesignSystem(layer, dsCtx));
  resolvedShotLayers.forEach((layer, idx) => {
    const evaluated = evaluateLayerAtTime(layer, localTimeSec, resolvedShotLayers);
    const obj = buildLayerObject(evaluated, assets, localTimeSec, hasCustomLighting, resolvedShotLayers);
    applyLayerTransform(obj, evaluated, idx);
    scene.add(obj);
    applyGroupClipPlanes(obj, evaluated);
  });

  return scene;
}

function updateLayerListInPlace(
  parent: THREE.Object3D,
  layers: LayerNode[],
  assets: Record<string, MediaAsset>,
  localTimeSec: number,
  useLitMaterials: boolean,
  shotLayers: LayerNode[],
  alreadyEvaluated = false,
): boolean {
  const byId = new Map<string, THREE.Object3D>();
  for (const child of parent.children) {
    if (typeof child.userData.layerId === 'string') {
      byId.set(child.userData.layerId, child);
    }
  }

  for (let idx = 0; idx < layers.length; idx++) {
    const layer = layers[idx];
    const existing = byId.get(layer.id);
    if (!existing) return false;

    const evaluated = alreadyEvaluated ? layer : evaluateLayerAtTime(layer, localTimeSec, shotLayers);

    if (evaluated.type === 'group' || (evaluated.type === 'frame' && !isArrangeActive(evaluated))) {
      const nextKey = computeLayerStructuralKey(evaluated, localTimeSec, shotLayers);
      if (evaluated.type === 'frame' && existing.userData.structuralKey !== nextKey) {
        const replacement = buildLayerObject(evaluated, assets, localTimeSec, useLitMaterials, shotLayers);
        applyLayerTransform(replacement, evaluated, idx);
        parent.remove(existing);
        disposeObjectTree(existing);
        parent.add(replacement);
        applyGroupClipPlanes(replacement, evaluated);
        continue;
      }
      applyLayerTransform(existing, evaluated, idx);
      applyGroupClipPlanes(existing, evaluated);
      if (evaluated.children && !updateLayerListInPlace(existing, evaluated.children, assets, localTimeSec, useLitMaterials, shotLayers, true)) {
        return false;
      }
      continue;
    }

    const nextKey = computeLayerStructuralKey(evaluated, localTimeSec, shotLayers);
    if (existing.userData.structuralKey !== nextKey) {
      // Only rebuild this individual layer when geometry/text actually changed (e.g. Typewriter/Size/Fabric)
      const replacement = buildLayerObject(evaluated, assets, localTimeSec, useLitMaterials, shotLayers);
      applyLayerTransform(replacement, evaluated, idx);
      parent.remove(existing);
      disposeObjectTree(existing);
      parent.add(replacement);
    } else {
      applyLayerTransform(existing, evaluated, idx);
      updateLayerVisualsInPlace(existing, evaluated, assets, localTimeSec);
    }
  }

  return true;
}

/**
 * Updates an existing Three.js Scene in place for `timeSec` without tearing down geometries,
 * materials, lights, or shadow maps. Returns `false` if a full structural rebuild is required.
 */
export function updateShotScene(
  scene: THREE.Scene,
  comp: CompNode,
  timeSec: number,
  assets: Record<string, MediaAsset> = {},
  designSystem?: DesignSystemContext | null,
): boolean {
  const shot = findActiveShot(comp, timeSec);
  if (!shot) return false;

  const dsCtx = designSystem === undefined ? useDocumentStore.getState().document : designSystem;
  const dsRev = computeDesignSystemRevision(dsCtx);

  if (
    scene.userData.compRef !== comp ||
    scene.userData.shotId !== shot.id ||
    scene.userData.assetsRef !== assets ||
    scene.userData.designSystemRev !== dsRev ||
    scene.userData.bypassGrade !== useVideoGradeStore.getState().bypassGrade
  ) {
    return false;
  }

  // O(1) fast-path when time hasn't changed (e.g. camera orbit or PostFX tweaks while paused)
  if (typeof scene.userData.lastTimeSec === 'number' && Math.abs(scene.userData.lastTimeSec - timeSec) < 1e-5) {
    return true;
  }

  const localTimeSec = Math.max(0, timeSec - shot.startTime);
  const useLitMaterials = Boolean(scene.userData.useLitMaterials);
  const resolvedShotLayers = shot.layers.map((layer) => resolveLayerDesignSystem(layer, dsCtx));
  const updated = updateLayerListInPlace(scene, resolvedShotLayers, assets, localTimeSec, useLitMaterials, resolvedShotLayers);
  if (!updated) return false;

  if (useLitMaterials) {
    if (shot.room.enabled) {
      updateRoomEnvironmentInPlace(scene, evaluateRoomAtTime(shot.room, localTimeSec));
    }

    const lightById = new Map<string, THREE.Object3D>();
    for (const child of scene.children) {
      if (typeof child.userData.lightId === 'string') {
        lightById.set(child.userData.lightId, child);
      }
    }

    for (const lightActor of shot.lights) {
      if (!lightActor.visible || (lightActor.intensity <= 0 && !(lightActor.animations?.length ?? 0))) {
        continue;
      }
      const obj = lightById.get(lightActor.id);
      if (!obj) return false;
      updateThreeLightInPlace(obj, evaluateLightAtTime(lightActor, localTimeSec));
    }
  }

  scene.userData.lastTimeSec = timeSec;
  return true;
}

/**
 * Disposes all GPU resources owned by an Object3D subtree (geometries, materials,
 * scene-owned CanvasTextures, and light shadow maps) while protecting shared cached assets.
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  const disposedGeoms = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTexs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    obj.userData.disposed = true;

    const light = obj as THREE.Light & { shadow?: THREE.LightShadow };
    if (light.isLight && light.shadow?.map) {
      light.shadow.map.dispose();
      light.shadow.map = null;
    }

    if (obj.userData.sharedAsset) return;

    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeoms.has(mesh.geometry)) {
      disposedGeoms.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of mats) {
        const m = getMaterialSource(material);
        if (material !== m && !disposedMats.has(material)) {
          disposedMats.add(material);
          material.dispose();
        }
        if (disposedMats.has(m)) continue;
        disposedMats.add(m);
        for (const val of Object.values(m)) {
          if (
            val &&
            typeof val === 'object' &&
            'isTexture' in val &&
            (val as THREE.Texture).userData?.ownedByScene &&
            !disposedTexs.has(val as THREE.Texture)
          ) {
            disposedTexs.add(val as THREE.Texture);
            (val as THREE.Texture).dispose();
          }
        }
        if (m instanceof THREE.ShaderMaterial && m.uniforms) {
          for (const u of Object.values(m.uniforms)) {
            const val = u?.value;
            if (
              val &&
              typeof val === 'object' &&
              'isTexture' in val &&
              (val as THREE.Texture).userData?.ownedByScene &&
              !disposedTexs.has(val as THREE.Texture)
            ) {
              disposedTexs.add(val as THREE.Texture);
              (val as THREE.Texture).dispose();
            }
          }
        }
        m.dispose();
      }
    }
  });

  if ((root as THREE.Scene).isScene) {
    const env = (root as THREE.Scene).environment;
    if (env && env.userData?.ownedByScene && !disposedTexs.has(env)) {
      env.dispose();
      (root as THREE.Scene).environment = null;
    }
  }
}

export function disposeScene(scene: THREE.Scene): void {
  disposeObjectTree(scene);
  scene.clear();
}
