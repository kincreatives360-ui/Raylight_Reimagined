import * as THREE from 'three';
import { createDeviceFrameActor } from '@/engine/actors/DeviceFrameActor';
import { createMediaActor } from '@/engine/actors/MediaActor';
import { createModelActor } from '@/engine/actors/ModelActor';
import { createShapeActor } from '@/engine/actors/ShapeActor';
import { createStagingActor } from '@/engine/actors/StagingActor';
import { createTextActor } from '@/engine/actors/TextActor';
import { evaluateLayerAtTime } from '@/engine/animation/evaluator';
import { createThreeLight } from '@/engine/lighting/LightActor';
import { applyRoomEnvironment } from '@/engine/lighting/RoomEnvironment';
import { getCachedImageTexture } from '@/engine/media/VideoTexturePool';
import { applyLayerTransform } from '@/engine/webgl/TransformEngine';
import type { CompNode, LayerNode, MediaAsset, ShotNode } from '@/model/project-document';

export function findActiveShot(comp: CompNode, timeSec: number): ShotNode | null {
  if (comp.shots.length === 0) return null;
  for (const shot of comp.shots) {
    if (timeSec >= shot.startTime && timeSec < shot.startTime + shot.duration) {
      return shot;
    }
  }
  return comp.shots[comp.shots.length - 1];
}

function buildLayerObject(
  layer: LayerNode,
  assets: Record<string, MediaAsset>,
  localTimeSec: number,
  useLitMaterials: boolean,
): THREE.Object3D {
  if (layer.type === 'group') {
    const grp = new THREE.Group();
    grp.name = layer.id;
    grp.userData.layerId = layer.id;
    layer.children?.forEach((child, idx) => {
      const childObj = buildLayerObject(child, assets, localTimeSec, useLitMaterials);
      applyLayerTransform(childObj, child, idx);
      grp.add(childObj);
    });
    return grp;
  }

  if (layer.type === 'effects' || layer.type === 'audio') {
    const empty = new THREE.Group();
    empty.name = layer.id;
    return empty;
  }

  if (layer.type === 'text') {
    return createTextActor(layer, useLitMaterials, localTimeSec);
  }

  if (layer.type === 'model') {
    return createModelActor(layer, assets);
  }

  if (layer.type === 'image' || layer.type === 'video') {
    const actor = layer.deviceFrame?.enabled
      ? createDeviceFrameActor(layer, assets)
      : createMediaActor(layer, assets, localTimeSec, useLitMaterials);
    if (layer.staging) {
      actor.add(createStagingActor(layer.staging));
    }
    return actor;
  }

  return createShapeActor(layer, useLitMaterials, localTimeSec);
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

/**
 * Builds a deterministic Three.js Scene for the active Shot at timeSec using all
 * Stage S04 actors (Shapes, Text, Media, 8 Device Frames, Staging, Room 6 HDRIs, 4 Lights, 3D Models).
 */
export function buildShotScene(
  comp: CompNode,
  timeSec: number,
  assets: Record<string, MediaAsset> = {},
): THREE.Scene {
  const scene = new THREE.Scene();
  const shot = findActiveShot(comp, timeSec);
  if (!shot) return scene;

  const hasActiveRoom = Boolean(shot.room.enabled && shot.room.ambience > 0);
  const activeUserLights = shot.lights.filter((l) => l.visible && l.intensity > 0);
  const hasCustomLighting = hasActiveRoom || activeUserLights.length > 0;

  if (hasCustomLighting) {
    // User-controlled Room HDRI environment rig (6 environments)
    if (hasActiveRoom) {
      applyRoomEnvironment(scene, shot.room);
    }

    // User-controlled 3D lights (Spot, Point, Area, Sun)
    for (const lightActor of activeUserLights) {
      const obj = createThreeLight(lightActor);
      if (obj) scene.add(obj);
    }
  } else {
    // Hidden neutral default studio lighting when no custom lights/room are active
    applyNeutralFallbackLighting(scene);
  }

  // Lit 3D background backdrop plane so Spot / Point / Area / Sun / Room lights illuminate
  // and cast shadows onto solid color and image backgrounds when custom lighting is active.
  if (comp.background.type === 'color' && hasCustomLighting) {
    const cleanHex = (comp.background.hex ?? '000102').replace(/^#/, '');
    const backdropGeom = new THREE.PlaneGeometry(comp.width * 6, comp.height * 6);
    const backdropMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(`#${cleanHex}`),
      roughness: 0.55,
      metalness: 0.05,
    });
    const backdrop = new THREE.Mesh(backdropGeom, backdropMat);
    backdrop.position.set(0, 0, -240);
    backdrop.receiveShadow = true;
    backdrop.userData.isBackgroundBackdrop = true;
    scene.add(backdrop);
  } else if (comp.background.type === 'image') {
    const asset = assets[comp.background.assetId];
    const tex = asset?.url ? getCachedImageTexture(asset.url) : undefined;
    if (tex) {
      const backdropGeom = new THREE.PlaneGeometry(comp.width * 2, comp.height * 2);
      const backdropMat = hasCustomLighting
        ? new THREE.MeshStandardMaterial({
            map: tex,
            color: new THREE.Color('#ffffff'),
            roughness: 0.65,
            metalness: 0.05,
          })
        : new THREE.MeshBasicMaterial({
            map: tex,
            color: new THREE.Color('#ffffff'),
          });
      const backdrop = new THREE.Mesh(backdropGeom, backdropMat);
      backdrop.position.set(0, 0, -240);
      backdrop.receiveShadow = true;
      backdrop.userData.isBackgroundBackdrop = true;
      scene.add(backdrop);
    }
  }

  // Layer hierarchy (evaluated declaratively at shot-local time)
  const localTimeSec = Math.max(0, timeSec - shot.startTime);
  shot.layers.forEach((layer, idx) => {
    const evaluated = evaluateLayerAtTime(layer, localTimeSec);
    const obj = buildLayerObject(evaluated, assets, localTimeSec, hasCustomLighting);
    applyLayerTransform(obj, evaluated, idx);
    scene.add(obj);
  });

  return scene;
}

export function disposeScene(scene: THREE.Scene): void {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) m.dispose();
    }
  });
  scene.clear();
}
