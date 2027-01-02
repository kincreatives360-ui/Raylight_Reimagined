import * as THREE from 'three';
import { viewportToNdc } from '@/engine/webgl/camera-coordinates';
import { getLayerPlaneNormal } from '@/engine/webgl/TransformEngine';
import type { Transform3D } from '@/model/project-document';
import type { ActiveTool } from '@/stores/editor-ui-store';

/**
 * Converts client pointer coordinates to Normalized Device Coordinates (-1..1).
 */
export function clientToNdc(
  clientX: number,
  clientY: number,
  rect: DOMRect,
): THREE.Vector2 {
  return viewportToNdc(clientX - rect.left, clientY - rect.top, rect.width, rect.height);
}

/**
 * Intersects a camera ray with a tilted layer's 3D plane.
 * Powers Raylight's `Select (V)` ("drag along plane") without Z-drift!
 */
export function raycastOntoTiltedPlane(
  ndc: THREE.Vector2,
  camera: THREE.Camera,
  planeOrigin: THREE.Vector3,
  tiltXDeg: number,
  tiltYDeg: number,
): THREE.Vector3 | null {
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, camera);
  const normal = getLayerPlaneNormal(tiltXDeg, tiltYDeg);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, planeOrigin);
  const hit = new THREE.Vector3();
  return raycaster.ray.intersectPlane(plane, hit) ? hit : null;
}

/**
 * Computes incremental transform deltas for each Raylight 3D gizmo tool:
 * - `select` (V): drag strictly along tilted 3D plane
 * - `move` (G): drag in screen X/Y space
 * - `scale` (K): proportional scale
 * - `tilt` (Y): 3D Tilt X/Y degrees
 */
export function computeGizmoDragDelta(
  tool: ActiveTool,
  initial: Transform3D,
  screenDx: number,
  screenDy: number,
  planeDelta: THREE.Vector3 | null,
): Partial<Transform3D> {
  if (tool === 'select' && planeDelta) {
    return {
      x: Math.round((initial.x + planeDelta.x) * 10) / 10,
      y: Math.round((initial.y - planeDelta.y) * 10) / 10,
      z: Math.round((initial.z + planeDelta.z) * 10) / 10,
    };
  }
  if (tool === 'move') {
    return {
      x: Math.round(initial.x + screenDx * 2),
      y: Math.round(initial.y + screenDy * 2),
    };
  }
  if (tool === 'scale') {
    const nextScale = Math.max(5, Math.round(initial.scale + screenDx * 0.5));
    return { scale: nextScale };
  }
  if (tool === 'tilt') {
    const wrap180 = (deg: number) => {
      let a = Math.round(deg) % 360;
      if (a > 180) a -= 360;
      if (a <= -180) a += 360;
      return a;
    };
    return {
      tiltY: wrap180(initial.tiltY + screenDx * 0.35),
      tiltX: wrap180(initial.tiltX + screenDy * 0.35),
    };
  }
  return {};
}
