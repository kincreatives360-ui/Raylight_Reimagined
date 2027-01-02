import * as THREE from 'three';
import { createDeviceFrameActor } from '@/engine/actors/DeviceFrameActor';
import { createMediaActor } from '@/engine/actors/MediaActor';
import { createModelActor } from '@/engine/actors/ModelActor';
import { createShapeActor } from '@/engine/actors/ShapeActor';
import { createStagingActor } from '@/engine/actors/StagingActor';
import { createTextActor } from '@/engine/actors/TextActor';
import { evaluateLayerAtTime } from '@/engine/animation/evaluator';
import { createThreeLight, evaluateLightAtTime, updateThreeLightInPlace } from '@/engine/lighting/LightActor';
import {
  applyRoomEnvironment,
  evaluateRoomAtTime,
  updateRoomEnvironmentInPlace,
} from '@/engine/lighting/RoomEnvironment';
import { getCachedVideoTexture } from '@/engine/media/VideoTexturePool';
import { applyLayerTransform } from '@/engine/webgl/TransformEngine';
import { getMaterialSource } from '@/engine/webgl/native-material-source';
import type { CompNode, LayerNode, MediaAsset, ShotNode } from '@/model/project-document';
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

function computeLayerStructuralKey(layer: LayerNode, localTimeSec: number): string {
  const t = layer.transform;
  const text = layer.typography?.text ?? '';
  const deformTick = hasTimeVaryingDeform(layer) ? `|t:${Math.round(localTimeSec * 60)}` : '';
  return `${t.width.toFixed(1)}|${t.height.toFixed(1)}|${t.depth.toFixed(1)}|${layer.cornerRadius.toFixed(1)}|${text}|shimmer:${layer.textShimmer ? 1 : 0}${deformTick}`;
}

function snapshotInitialOpacity(root: THREE.Object3D, layerOpacityPct: number): void {
  const scale = Math.max(0.001, layerOpacityPct / 100);
  root.traverse((child) => {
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

      // Update time-varying per-layer shader uniforms in place (Agent glow, Spectrum)
      const fxAnim = child.userData.fxAnim as
        | { kind: 'agentGlow'; speed: number }
        | { kind: 'spectrum'; baseOffset: number; flow: number }
        | undefined;
      if (fxAnim && mat instanceof THREE.ShaderMaterial) {
        if (fxAnim.kind === 'agentGlow' && mat.uniforms.uSweepAngle) {
          mat.uniforms.uSweepAngle.value = localTimeSec * fxAnim.speed * 2.4;
        } else if (fxAnim.kind === 'spectrum' && mat.uniforms.uSpectrumOffset) {
          mat.uniforms.uSpectrumOffset.value = fxAnim.baseOffset + fxAnim.flow * localTimeSec;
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
): THREE.Object3D {
  let obj: THREE.Object3D;

  if (layer.type === 'group') {
    const grp = new THREE.Group();
    grp.name = layer.id;
    grp.userData.layerId = layer.id;
    layer.children?.forEach((child, idx) => {
      const childObj = buildLayerObject(child, assets, localTimeSec, useLitMaterials);
      applyLayerTransform(childObj, child, idx);
      grp.add(childObj);
    });
    obj = grp;
  } else if (layer.type === 'effects' || layer.type === 'audio') {
    const empty = new THREE.Group();
    empty.name = layer.id;
    obj = empty;
  } else if (layer.type === 'text') {
    obj = createTextActor(layer, useLitMaterials, localTimeSec);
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
  obj.userData.structuralKey = computeLayerStructuralKey(layer, localTimeSec);
  obj.userData.lastOpacityPct = layer.opacity;
  snapshotInitialOpacity(obj, layer.opacity);
  return obj;
}

/**
 * Adds a hidden neutral studio lighting rig when no user lights or room lighting are active,
 * preventing PBR meshes from rendering pitch black while remaining invisible to the UI.
 */
function applyNeutralFallbackLighting(scene: THREE.Scene): void {
  const ambient = new THREE.AmbientLight(0xffffff, 1.15);
  ambient.userData.isNeutralFallback = true;
  scene.add(ambient);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xe4e4e7, 0.35);
  hemi.userData.isNeutralFallback = true;
  scene.add(hemi);
}

function applyGroupClipPlanes(obj: THREE.Object3D, layer: LayerNode): void {
  if (layer.type !== 'group') return;
  const hasGroupMask = Boolean(layer.mask.enabled && layer.mask.visible);
  if (!hasGroupMask) {
    obj.traverse((node) => {
      const m = (node as THREE.Mesh).material;
      if (!m) return;
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) mat.clippingPlanes = null;
    });
    return;
  }
  const halfW = Math.max(8, layer.transform.width / 2 + layer.mask.grow);
  const halfH = Math.max(8, layer.transform.height / 2 + layer.mask.grow);
  obj.updateMatrixWorld(true);
  const planes = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), halfW).applyMatrix4(obj.matrixWorld),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), halfW).applyMatrix4(obj.matrixWorld),
    new THREE.Plane(new THREE.Vector3(0, 1, 0), halfH).applyMatrix4(obj.matrixWorld),
    new THREE.Plane(new THREE.Vector3(0, -1, 0), halfH).applyMatrix4(obj.matrixWorld),
  ];
  for (const childObj of obj.children) {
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
): THREE.Scene {
  const scene = new THREE.Scene();
  const shot = findActiveShot(comp, timeSec);
  if (!shot) return scene;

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

  // Layer hierarchy (evaluated declaratively at shot-local time)
  shot.layers.forEach((layer, idx) => {
    const evaluated = evaluateLayerAtTime(layer, localTimeSec);
    const obj = buildLayerObject(evaluated, assets, localTimeSec, hasCustomLighting);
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

    const evaluated = evaluateLayerAtTime(layer, localTimeSec);

    if (evaluated.type === 'group') {
      applyLayerTransform(existing, evaluated, idx);
      applyGroupClipPlanes(existing, evaluated);
      if (evaluated.children && !updateLayerListInPlace(existing, evaluated.children, assets, localTimeSec, useLitMaterials)) {
        return false;
      }
      continue;
    }

    const nextKey = computeLayerStructuralKey(evaluated, localTimeSec);
    if (existing.userData.structuralKey !== nextKey) {
      // Only rebuild this individual layer when geometry/text actually changed (e.g. Typewriter/Size/Fabric)
      const replacement = buildLayerObject(evaluated, assets, localTimeSec, useLitMaterials);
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
): boolean {
  const shot = findActiveShot(comp, timeSec);
  if (!shot) return false;

  if (
    scene.userData.compRef !== comp ||
    scene.userData.shotId !== shot.id ||
    scene.userData.assetsRef !== assets ||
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
  const updated = updateLayerListInPlace(scene, shot.layers, assets, localTimeSec, useLitMaterials);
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
