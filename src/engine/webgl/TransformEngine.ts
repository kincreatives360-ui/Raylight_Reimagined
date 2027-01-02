import * as THREE from 'three';
import type { LayerNode, Transform3D } from '@/model/project-document';
import { documentToWorld } from '@/engine/webgl/camera-coordinates';

/**
 * Computes a Three.js Euler rotation matching Raylight's Tilt X/Y (°) and 2D Z Rotation (°).
 */
export function transformToEuler(t: Transform3D): THREE.Euler {
  return new THREE.Euler(
    THREE.MathUtils.degToRad(t.tiltX),
    THREE.MathUtils.degToRad(t.tiltY),
    THREE.MathUtils.degToRad(-t.rotation),
    'YXZ',
  );
}

/**
 * Applies a LayerNode's 3D transform, tilt, scale, and Flat vs 3D stacking rules to a Three.js Object3D.
 */
export function applyLayerTransform(
  object: THREE.Object3D,
  layer: LayerNode,
  treeOrderIndex: number,
): void {
  const t = layer.transform;
  const s = (t.scale ?? 100) / 100;

  object.position.copy(documentToWorld(t.x, t.y, t.z));
  object.rotation.copy(transformToEuler(t));
  object.scale.set(s, s, s);
  object.visible = layer.visible;
  object.renderOrder = treeOrderIndex;

  // Stacking: '3d' uses hardware Z-buffer occlusion; 'flat' uses painter's tree order.
  // Preserve materials that explicitly disable depthWrite (e.g. Heatmap, LiquidMetal, soft-field glows)
  // so semi-transparent halos/edges never punch background-colored holes into layers behind them.
  const is3D = t.stacking === '3d';
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (mat.userData.initialDepthWrite === undefined) {
        mat.userData.initialDepthWrite = mat.depthWrite;
      }
      mat.depthTest = is3D;
      mat.depthWrite = is3D && layer.opacity >= 99.9 && mat.userData.initialDepthWrite !== false;
    }
  });
}

/**
 * Computes the unit normal vector of a tilted layer's local plane in world space.
 */
export function getLayerPlaneNormal(tiltXDeg: number, tiltYDeg: number): THREE.Vector3 {
  const euler = new THREE.Euler(
    THREE.MathUtils.degToRad(tiltXDeg),
    THREE.MathUtils.degToRad(tiltYDeg),
    0,
    'YXZ',
  );
  return new THREE.Vector3(0, 0, 1).applyEuler(euler).normalize();
}

/**
 * Aligns target layers onto the reference layer's tilted 3D plane (Raylight `Align to plane` / `⌥P`).
 */
export function projectPointOntoPlane(
  point: THREE.Vector3,
  planeOrigin: THREE.Vector3,
  planeNormal: THREE.Vector3,
): THREE.Vector3 {
  const diff = point.clone().sub(planeOrigin);
  const dist = diff.dot(planeNormal);
  return point.clone().sub(planeNormal.clone().multiplyScalar(dist));
}
