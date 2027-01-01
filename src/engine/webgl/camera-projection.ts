import * as THREE from 'three';
import { lensMmToVerticalFov, type EvaluatedCamera, type OrbitOffset } from '@/engine/webgl/camera-evaluation';
import { transformToEuler } from '@/engine/webgl/TransformEngine';
import type { Transform3D } from '@/model/project-document';

export { documentToWorld, viewportToNdc } from '@/engine/webgl/camera-coordinates';
import { documentToWorld } from '@/engine/webgl/camera-coordinates';

/** Camera matrices must be current. Points outside the depth range are clipped. */
export function projectWorldToViewport(
  point: THREE.Vector3, camera: THREE.PerspectiveCamera, width: number, height: number,
): [number, number] | null {
  const view = point.clone().applyMatrix4(camera.matrixWorldInverse);
  if (-view.z < camera.near || -view.z > camera.far) return null;
  const ndc = view.applyMatrix4(camera.projectionMatrix);
  if (!Number.isFinite(ndc.x) || !Number.isFinite(ndc.y)) return null;
  return [(ndc.x + 1) * width / 2, (1 - ndc.y) * height / 2];
}

export function projectTransformBounds(
  t: Transform3D, camera: THREE.PerspectiveCamera, width: number, height: number,
  parentWorld?: THREE.Matrix4,
): CompMatteRect | null {
  if (width <= 0 || height <= 0) return null;
  const scale = (t.scale ?? 100) / 100;
  const half = [Math.max(16, t.width) * scale / 2, Math.max(16, t.height) * scale / 2, Math.max(0, t.depth) * scale / 2];
  const rotation = transformToEuler(t);
  const origin = documentToWorld(t.x, t.y, t.z);
  const corners: THREE.Vector3[] = [];
  for (const x of [-half[0], half[0]]) for (const y of [-half[1], half[1]]) for (const z of [-half[2], half[2]]) {
    const world = new THREE.Vector3(x, y, z).applyEuler(rotation).add(origin);
    if (parentWorld) world.applyMatrix4(parentWorld);
    corners.push(world);
  }
  const points: [number, number][] = [];
  const depths = corners.map((p) => -p.clone().applyMatrix4(camera.matrixWorldInverse).z);
  const add = (p: THREE.Vector3) => {
    const projected = projectWorldToViewport(p, camera, width, height);
    if (projected) points.push(projected);
  };
  corners.forEach((p, i) => {
    if (depths[i] >= camera.near && depths[i] <= camera.far) add(p);
    for (const bit of [1, 2, 4]) {
      const j = i ^ bit;
      if (j <= i || depths[i] === depths[j]) continue;
      for (const plane of [camera.near, camera.far]) {
        const t = (plane - depths[i]) / (depths[j] - depths[i]);
        if (t > 0 && t < 1) {
          // Move slightly inside the clip range to avoid floating-point rejection.
          const inset = plane === camera.near ? 1e-8 : -1e-8;
          add(p.clone().lerp(corners[j], t + inset * Math.sign(depths[j] - depths[i])));
        }
      }
    }
  });
  if (!points.length) return null;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { left, top, width: Math.max(16, Math.max(...xs) - left), height: Math.max(16, Math.max(...ys) - top) };
}

/** Project a camera's image plane into another camera's viewport. */
export function projectCameraImagePlane(
  endpoint: THREE.PerspectiveCamera, view: THREE.PerspectiveCamera,
  distance: number, width: number, height: number, targetPoint?: THREE.Vector3,
): { center: [number, number]; corners: [number, number][]; outline: [number, number][]; cornerVisible: boolean[]; apex: [number, number]; apexVisible: boolean; target: [number, number] | null; targetVisible: boolean } | null {
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(endpoint.quaternion);
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
    forward, endpoint.position.clone().addScaledVector(forward, distance),
  );
  const ray = new THREE.Ray();
  const vertices: THREE.Vector3[] = [];
  for (const [x, y] of [[-1, 1], [1, 1], [1, -1], [-1, -1], [0, 0]]) {
    const direction = new THREE.Vector3(x, y, 0).unproject(endpoint).sub(endpoint.position).normalize();
    ray.set(endpoint.position, direction);
    const hit = ray.intersectPlane(plane, new THREE.Vector3());
    if (!hit) return null;
    vertices.push(hit);
  }
  const toView = (p: THREE.Vector3) => p.clone().applyMatrix4(view.matrixWorldInverse);
  const toScreen = (p: THREE.Vector3): [number, number] => {
    const ndc = p.clone().applyMatrix4(view.projectionMatrix);
    return [(ndc.x + 1) * width / 2, (1 - ndc.y) * height / 2];
  };
  const clip = (polygon: THREE.Vector3[], depth: number, keepFarther: boolean) => {
    const result: THREE.Vector3[] = [];
    const inside = (p: THREE.Vector3) => keepFarther ? -p.z >= depth : -p.z <= depth;
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length];
      if (inside(a)) result.push(a);
      if (inside(a) !== inside(b)) result.push(a.clone().lerp(b, (-depth - a.z) / (b.z - a.z)));
    }
    return result;
  };
  const cornersView = vertices.slice(0, 4).map(toView);
  const clipped = clip(clip(cornersView, view.near, true), view.far, false);
  if (clipped.length < 3) return null;
  const outline = clipped.map(toScreen);
  const centerFallback: [number, number] = [
    outline.reduce((sum, p) => sum + p[0], 0) / outline.length,
    outline.reduce((sum, p) => sum + p[1], 0) / outline.length,
  ];
  const projected = vertices.map((p) => projectWorldToViewport(p, view, width, height));
  const apex = projectWorldToViewport(endpoint.position, view, width, height);
  const target = targetPoint ? projectWorldToViewport(targetPoint, view, width, height) : projected[4];
  return {
    corners: projected.slice(0, 4).map((p) => p ?? centerFallback),
    cornerVisible: projected.slice(0, 4).map(Boolean),
    outline, center: projected[4] ?? centerFallback,
    apex: apex ?? centerFallback, apexVisible: apex !== null,
    target: target ?? centerFallback, targetVisible: target !== null,
  };
}

export interface CameraProjection {
  position: [number, number, number];
  target: [number, number, number];
  quaternion: [number, number, number, number];
  fov: number;
  aspect: number;
  near: number;
  far: number;
}

export interface CameraRigParameterDelta {
  position: [number, number, number];
  target: [number, number, number];
}

/** Invert the existing camera evaluator's position basis for a world-space two-node drag. */
export function cameraRigParameterDelta(
  worldDelta: THREE.Vector3, camera: EvaluatedCamera, handle: 'origin' | 'target',
): CameraRigParameterDelta | null {
  const yaw = THREE.MathUtils.degToRad(camera.yawDeg);
  const pitch = THREE.MathUtils.degToRad(camera.pitchDeg);
  const cosPitch = Math.cos(pitch);
  const dolly = Math.max(0.2, camera.dollyScale);
  const radial = new THREE.Vector3(Math.sin(yaw) * cosPitch, Math.sin(pitch), Math.cos(yaw) * cosPitch);
  const zGain = radial.z / dolly;
  if (Math.abs(zGain) < 1e-4) return null;
  const positionZ = handle === 'origin' ? worldDelta.z / zGain : -worldDelta.z / zGain;
  const positionX = handle === 'origin'
    ? worldDelta.x - radial.x / dolly * positionZ
    : -radial.x / dolly * positionZ;
  const positionY = handle === 'origin'
    ? worldDelta.y - radial.y / dolly * positionZ
    : -radial.y / dolly * positionZ;
  return {
    position: [positionX, positionY, positionZ],
    target: handle === 'target' ? [worldDelta.x, worldDelta.y, worldDelta.z] : [0, 0, 0],
  };
}

export interface ViewportFrameSpec {
  width: number;
  height: number;
  paddingPx?: number;
}

export interface CompMatteRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Computes the centered aspect-correct Comp matte cutout inside a full-bleed viewport
 * (matches raylight.app's full-bleed WebGL canvas + CSS 16:9 matte cutout).
 */
export function computeCompMatteRect(
  viewportW: number,
  viewportH: number,
  compW: number,
  compH: number,
  paddingPx = 12,
): CompMatteRect {
  const availW = Math.max(1, viewportW - paddingPx * 2);
  const availH = Math.max(1, viewportH - paddingPx * 2);
  const compAspect = compW / Math.max(1, compH);
  const availAspect = availW / availH;

  let width: number;
  let height: number;
  if (availAspect > compAspect) {
    height = availH;
    width = height * compAspect;
  } else {
    width = availW;
    height = width / compAspect;
  }

  return {
    left: (viewportW - width) * 0.5,
    top: (viewportH - height) * 0.5,
    width,
    height,
  };
}

/**
 * Configures a Three.js PerspectiveCamera to match Comp dimensions, Lens (F mm),
 * evaluated Shot CameraActor moves/animations, interactive free Orbit offset,
 * and optional full-bleed viewport matte framing.
 */
export function evaluateCameraProjection(
  compWidth: number,
  compHeight: number,
  lensMm: number,
  orbit: OrbitOffset = { yawDeg: 0, pitchDeg: 0 },
  evaluated?: EvaluatedCamera,
  viewport?: ViewportFrameSpec,
): CameraProjection {
  const camera = new THREE.PerspectiveCamera();
  evaluated = orbit.pinnedCamera ?? evaluated;
  const baseFov = lensMmToVerticalFov(lensMm);
  const zoomScale = Math.max(0.1, evaluated?.zoomScale ?? 1);
  const fov = Math.min(120, Math.max(5, baseFov / zoomScale));

  let aspect = compWidth / Math.max(1, compHeight);
  let visibleHeightScale = 1;
  if (viewport && viewport.width > 0 && viewport.height > 0) {
    aspect = viewport.width / viewport.height;
    const matte = computeCompMatteRect(
      viewport.width,
      viewport.height,
      compWidth,
      compHeight,
      viewport.paddingPx ?? 12,
    );
    visibleHeightScale = viewport.height / Math.max(1, matte.height);
  }

  camera.fov = fov;
  camera.aspect = aspect;
  camera.near = 1;
  camera.far = 25000;

  const halfHeight = (compHeight * visibleHeightScale) / 2;
  const baseDist = halfHeight / Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
  const dist = Math.max(120, (baseDist + (evaluated?.offsetZ ?? 0)) / Math.max(0.2, evaluated?.dollyScale ?? 1));

  const animationYaw = (evaluated?.yawDeg ?? 0) - (orbit.relativeToYawDeg ?? 0);
  const animationPitch = (evaluated?.pitchDeg ?? 0) - (orbit.relativeToPitchDeg ?? 0);
  const totalYaw = orbit.yawDeg + (orbit.absoluteAngles ? animationYaw : evaluated?.yawDeg ?? 0);
  const totalPitch = Math.max(-80, Math.min(80,
    orbit.pitchDeg + (orbit.absoluteAngles ? animationPitch : evaluated?.pitchDeg ?? 0)));
  const yaw = THREE.MathUtils.degToRad(totalYaw);
  const pitch = THREE.MathUtils.degToRad(totalPitch);
  const cosPitch = Math.cos(pitch);

  const tx = (evaluated?.targetX ?? 0) + (orbit.panX ?? 0);
  const ty = (evaluated?.targetY ?? 0) + (orbit.panY ?? 0);
  const tz = evaluated?.targetZ ?? 0;

  camera.position.set(
    tx + ((evaluated?.offsetX ?? 0) - (evaluated?.targetX ?? 0)) + Math.sin(yaw) * cosPitch * dist,
    ty + ((evaluated?.offsetY ?? 0) - (evaluated?.targetY ?? 0)) + Math.sin(pitch) * dist,
    tz + Math.cos(yaw) * cosPitch * dist,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(tx, ty, tz);

  if (evaluated) {
    if (Math.abs(evaluated.panDeg) > 1e-4) camera.rotateY(THREE.MathUtils.degToRad(evaluated.panDeg));
    if (Math.abs(evaluated.tiltDeg) > 1e-4) camera.rotateX(THREE.MathUtils.degToRad(evaluated.tiltDeg));
    if (Math.abs(evaluated.rollDeg) > 1e-4) camera.rotateZ(THREE.MathUtils.degToRad(evaluated.rollDeg));
  }

  return {
    position: camera.position.toArray(), target: [tx, ty, tz], quaternion: camera.quaternion.toArray(),
    fov: camera.fov, aspect: camera.aspect, near: camera.near, far: camera.far,
  };
}
