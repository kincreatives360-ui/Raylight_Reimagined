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
): THREE.Object3D {
  if (layer.type === 'group') {
    const grp = new THREE.Group();
    grp.name = layer.id;
    grp.userData.layerId = layer.id;
    layer.children?.forEach((child, idx) => {
      const childObj = buildLayerObject(child, assets, localTimeSec);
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
    return createTextActor(layer);
  }

  if (layer.type === 'model') {
    return createModelActor(layer, assets);
  }

  if (layer.type === 'image' || layer.type === 'video') {
    const actor = layer.deviceFrame?.enabled
      ? createDeviceFrameActor(layer, assets)
      : createMediaActor(layer, assets, localTimeSec);
    if (layer.staging) {
      actor.add(createStagingActor(layer.staging));
    }
    return actor;
  }

  return createShapeActor(layer);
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

  // Room HDRI environment rig (6 environments)
  applyRoomEnvironment(scene, shot.room);

  // Shot 3D lights (Spot, Point, Area, Sun) — zero hardcoded fallback lights; fully user-controlled
  for (const lightActor of shot.lights) {
    const obj = createThreeLight(lightActor);
    if (obj) scene.add(obj);
  }

  // Layer hierarchy (evaluated declaratively at shot-local time)
  const localTimeSec = Math.max(0, timeSec - shot.startTime);
  shot.layers.forEach((layer, idx) => {
    const evaluated = evaluateLayerAtTime(layer, localTimeSec);
    const obj = buildLayerObject(evaluated, assets, localTimeSec);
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
