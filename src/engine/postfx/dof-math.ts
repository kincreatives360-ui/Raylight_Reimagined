import * as THREE from 'three';
import { evaluateLayerAtTime } from '@/engine/animation/evaluator';
import type { CompNode, LayerNode, PostEffectNode, ShotNode } from '@/model/project-document';

export interface ResolvedDofFocus {
  worldPos: THREE.Vector3;
  focusDistPx: number;
  depthMeters: number;
  sceneSizeCm: number;
  metersPerPx: number;
  targetLayer: LayerNode | null;
}

export function flattenFocusableLayers(layers: LayerNode[]): LayerNode[] {
  const out: LayerNode[] = [];
  for (const l of layers) {
    if (l.type !== 'effects' && l.type !== 'audio' && l.type !== 'group' && l.type !== 'cloner') {
      out.push(l);
    }
    if (l.children) {
      out.push(...flattenFocusableLayers(l.children));
    }
  }
  return out;
}

function findLayerRecursive(layers: LayerNode[], id: string): LayerNode | null {
  for (const l of layers) {
    if (l.id === id) return l;
    if (l.children) {
      const hit = findLayerRecursive(l.children, id);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * Resolves a Depth of Field effect's 3D focus point & focal distance in both:
 * - `A point` mode (`Position X/Y` + `Depth D` in meters)
 * - Object-aware `Focus on: <layerId>` mode (tracks the animated 3D layer center & distance from camera)
 */
export function resolveDofFocusPoint(
  fx: PostEffectNode,
  comp: CompNode,
  shot: ShotNode | null,
  camera: THREE.PerspectiveCamera,
  localTimeSec: number,
): ResolvedDofFocus {
  const sceneSizeCm = Math.max(10, Number(fx.params.sceneSizeCm ?? 423.04));
  const metersPerPx = (sceneSizeCm / 100) / Math.max(1, comp.height);
  const focusOn = String(fx.params.focusOn ?? 'A point');

  if (focusOn !== 'A point' && shot) {
    const rawLayer = findLayerRecursive(shot.layers, focusOn);
    if (rawLayer) {
      const evaluated = evaluateLayerAtTime(rawLayer, localTimeSec, shot.layers);
      const worldPos = new THREE.Vector3(
        evaluated.transform.x,
        -evaluated.transform.y,
        evaluated.transform.z,
      );
      const focusDistPx = Math.max(10, camera.position.distanceTo(worldPos));
      return {
        worldPos,
        focusDistPx,
        depthMeters: Math.round(focusDistPx * metersPerPx * 100) / 100,
        sceneSizeCm,
        metersPerPx,
        targetLayer: evaluated,
      };
    }
  }

  // `A point` mode: Depth D is in meters from camera along view ray, Position X/Y in scene units
  const posX = Number(fx.params.positionX ?? 0);
  const posY = Number(fx.params.positionY ?? 0);
  const depthMeters = Math.max(0.05, Number(fx.params.depth ?? 1.81));
  const focusDistPx = depthMeters / Math.max(1e-6, metersPerPx);

  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

  // Map Raylight Position X/Y units (~comp.height * 0.32 per unit) onto the focal plane
  const unitPx = comp.height * 0.32;
  const worldPos = camera.position
    .clone()
    .addScaledVector(forward, focusDistPx)
    .addScaledVector(right, posX * unitPx)
    .addScaledVector(up, posY * unitPx);

  return {
    worldPos,
    focusDistPx,
    depthMeters,
    sceneSizeCm,
    metersPerPx,
    targetLayer: null,
  };
}

/**
 * Computes exact `{ positionX, positionY, depth }` to snap `A point` focus onto a 3D layer.
 */
export function computeSnapToLayerParams(
  layer: LayerNode,
  comp: CompNode,
  camera: THREE.PerspectiveCamera,
  sceneSizeCm: number,
  localTimeSec: number,
): { positionX: number; positionY: number; depth: number } {
  const evaluated = evaluateLayerAtTime(layer, localTimeSec);
  const worldPos = new THREE.Vector3(
    evaluated.transform.x,
    -evaluated.transform.y,
    evaluated.transform.z,
  );
  const metersPerPx = (Math.max(10, sceneSizeCm) / 100) / Math.max(1, comp.height);
  const delta = worldPos.clone().sub(camera.position);
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize();

  const distPx = Math.max(10, delta.dot(forward));
  const unitPx = Math.max(1, comp.height * 0.32);

  return {
    positionX: Math.round((delta.dot(right) / unitPx) * 100) / 100,
    positionY: Math.round((delta.dot(up) / unitPx) * 100) / 100,
    depth: Math.round(distPx * metersPerPx * 100) / 100,
  };
}

/**
 * Creates Raylight's 3D Red Wireframe Focus Box (with diagonal X crosshairs) + solid Red Center Sphere.
 * Scaled by `Scene size H` and rendered with depthTest so it clips into intersected 3D objects.
 */
export function createDofReticleGuide(
  worldPos: THREE.Vector3,
  sceneSizeCm: number,
  compHeight: number,
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.copy(worldPos);
  grp.userData.isDofGuide = true;

  // Box scales proportionally with Scene size H (smaller scene size = smaller box, larger = wider box)
  const scaleFactor = Math.min(2.6, Math.max(0.28, sceneSizeCm / 423.04));
  const boxSize = compHeight * 0.14 * scaleFactor;
  const half = boxSize * 0.5;

  const wireMat = new THREE.LineBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.9,
    depthTest: true,
  });

  // Cube outer edges
  const boxGeom = new THREE.BoxGeometry(boxSize, boxSize, boxSize * 0.5);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeom), wireMat);
  boxGeom.dispose();
  grp.add(edges);

  // Diagonal X crosshairs on front & back faces
  const zf = boxSize * 0.25;
  const crossPositions = new Float32Array([
    -half, -half, zf, half, half, zf,
    -half, half, zf, half, -half, zf,
    -half, -half, -zf, half, half, -zf,
    -half, half, -zf, half, -half, -zf,
  ]);
  const crossGeom = new THREE.BufferGeometry();
  crossGeom.setAttribute('position', new THREE.BufferAttribute(crossPositions, 3));
  grp.add(new THREE.LineSegments(crossGeom, wireMat));

  // Solid red sphere at exact focus point
  const sphereGeom = new THREE.SphereGeometry(Math.max(8, boxSize * 0.12), 18, 14);
  const sphereMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    depthTest: true,
  });
  grp.add(new THREE.Mesh(sphereGeom, sphereMat));

  return grp;
}
