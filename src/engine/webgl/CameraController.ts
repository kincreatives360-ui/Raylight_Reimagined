import * as THREE from 'three';
import { type EvaluatedCamera, type OrbitOffset } from '@/engine/webgl/camera-evaluation';
import { evaluateCameraProjection, type ViewportFrameSpec } from '@/engine/webgl/camera-projection';
import type { PreviewResolution } from '@/stores/webgl-store';

export * from '@/engine/webgl/camera-evaluation';
export * from '@/engine/webgl/camera-projection';

export function previewResolutionToScale(res: Exclude<PreviewResolution, 'auto'>): number {
  return res === 'half' ? 0.5 : res === 'quarter' ? 0.25 : 1;
}

/** Apply the pure projection result to the renderer's reusable camera. */
export function configureCompCamera(
  camera: THREE.PerspectiveCamera, compWidth: number, compHeight: number, lensMm: number,
  orbit: OrbitOffset = { yawDeg: 0, pitchDeg: 0 }, evaluated?: EvaluatedCamera, viewport?: ViewportFrameSpec,
): THREE.Vector3 {
  const projection = evaluateCameraProjection(compWidth, compHeight, lensMm, orbit, evaluated, viewport);
  camera.position.fromArray(projection.position);
  camera.quaternion.fromArray(projection.quaternion);
  camera.up.set(0, 1, 0);
  camera.fov = projection.fov;
  camera.aspect = projection.aspect;
  camera.near = projection.near;
  camera.far = projection.far;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return new THREE.Vector3(...projection.target);
}
