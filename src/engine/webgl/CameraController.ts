import * as THREE from 'three';
import { evaluateEasing } from '@/engine/animation/easing';
import type { CameraActor, CameraMoveMode } from '@/model/project-document';
import type { PreviewResolution } from '@/stores/webgl-store';

/** Full-frame 35mm sensor height in mm (standard film/cinema lens math). */
const SENSOR_HEIGHT_MM = 24;

/** Default rest Z distance stored in CameraActor.position.z */
const DEFAULT_CAMERA_Z = 1800;

export function lensMmToVerticalFov(lensMm: number): number {
  const safeMm = Math.min(200, Math.max(12, lensMm));
  const fovRad = 2 * Math.atan(SENSOR_HEIGHT_MM / (2 * safeMm));
  return THREE.MathUtils.radToDeg(fovRad);
}

export function previewResolutionToScale(res: Exclude<PreviewResolution, 'auto'>): number {
  if (res === 'half') return 0.5;
  if (res === 'quarter') return 0.25;
  return 1.0;
}

export interface OrbitOffset {
  yawDeg: number;
  pitchDeg: number;
  panX?: number;
  panY?: number;
}

export interface EvaluatedCamera {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  yawDeg: number;
  pitchDeg: number;
  panDeg: number;
  tiltDeg: number;
  rollDeg: number;
  dollyScale: number;
  zoomScale: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Evaluates Shot `camera.position`, `camera.target`, `camera.moves` (Start -> End with Dolly/Zoom/Warp + Shake),
 * and `camera.animations` declaratively at `localTimeSec`.
 */
export function evaluateCameraAtTime(
  cam: CameraActor | undefined,
  localTimeSec: number,
): EvaluatedCamera {
  const result: EvaluatedCamera = {
    offsetX: cam?.position.x ?? 0,
    offsetY: cam?.position.y ?? 0,
    offsetZ: (cam?.position.z ?? DEFAULT_CAMERA_Z) - DEFAULT_CAMERA_Z,
    targetX: cam?.target.x ?? 0,
    targetY: cam?.target.y ?? 0,
    targetZ: cam?.target.z ?? 0,
    yawDeg: 0,
    pitchDeg: 0,
    panDeg: 0,
    tiltDeg: 0,
    rollDeg: 0,
    dollyScale: 1,
    zoomScale: 1,
  };
  if (!cam) return result;

  // 1. Evaluate Raylight CameraMoveBlock[] (`camera.moves`)
  const moves = cam.moves ?? [];
  if (moves.length > 0) {
    const sorted = [...moves].sort((a, b) => a.startTime - b.startTime);
    // Find active move, or hold last completed move, or hold first upcoming move's start
    const active =
      sorted.find((m) => localTimeSec >= m.startTime && localTimeSec <= m.startTime + m.duration) ??
      [...sorted].reverse().find((m) => localTimeSec > m.startTime + m.duration) ??
      sorted[0];

    if (active) {
      const dur = Math.max(0.001, active.duration);
      const raw =
        localTimeSec <= active.startTime
          ? 0
          : localTimeSec >= active.startTime + dur
            ? 1
            : (localTimeSec - active.startTime) / dur;
      const t = evaluateEasing(active.easing, raw, dur);

      const ax = lerp(active.start.anchorX, active.end.anchorX, t);
      const ay = lerp(active.start.anchorY, active.end.anchorY, t);
      const zoom = Math.max(0.1, lerp(active.start.zoom, active.end.zoom, t));
      const roll = lerp(active.start.roll, active.end.roll, t);
      const orbitX = lerp(active.start.orbitX, active.end.orbitX, t);
      const orbitY = lerp(active.start.orbitY, active.end.orbitY, t);
      const pan = lerp(active.start.pan, active.end.pan, t);
      const tilt = lerp(active.start.tilt, active.end.tilt, t);

      result.offsetX += ax;
      result.offsetY -= ay;
      result.targetX += ax;
      result.targetY -= ay;
      result.yawDeg += orbitX;
      result.pitchDeg += orbitY;
      result.panDeg += pan;
      result.tiltDeg += tilt;
      result.rollDeg += roll;

      const mode: CameraMoveMode = active.moveMode;
      if (mode === 'Zoom') {
        result.zoomScale *= zoom;
      } else if (mode === 'Warp') {
        result.dollyScale *= zoom;
        result.zoomScale *= 1 + (zoom - 1) * 0.45;
      } else {
        result.dollyScale *= zoom;
      }

      const shakePct = lerp(active.shakeFrom, active.shakeTo, t);
      if (shakePct > 0.01) {
        const amp = shakePct * 0.8;
        result.offsetX += Math.sin(localTimeSec * 11.3) * amp + Math.cos(localTimeSec * 23.1) * amp * 0.4;
        result.offsetY += Math.cos(localTimeSec * 9.7) * amp + Math.sin(localTimeSec * 19.4) * amp * 0.4;
        result.rollDeg += Math.sin(localTimeSec * 7.1) * (shakePct * 0.04);
      }
    }
  }

  // 2. Evaluate legacy Camera AnimationBlock[] (`camera.animations`)
  for (const block of cam.animations) {
    const end = block.startTime + Math.max(0.001, block.duration);
    let rawProgress: number;
    if (localTimeSec <= block.startTime) rawProgress = 0;
    else if (localTimeSec >= end) rawProgress = 1;
    else rawProgress = (localTimeSec - block.startTime) / Math.max(0.001, block.duration);

    const eased = evaluateEasing(block.easing, rawProgress, block.duration);
    const factor = block.direction === 'settle-into-rest' ? 1 - eased : eased;
    const v = block.values;

    if (block.property === 'position') {
      if (typeof v.x === 'number') result.offsetX += v.x * factor;
      if (typeof v.y === 'number') result.offsetY += v.y * factor;
      if (typeof v.z === 'number') result.offsetZ += v.z * factor;
      if (typeof v.targetX === 'number') result.targetX += v.targetX * factor;
      if (typeof v.targetY === 'number') result.targetY += v.targetY * factor;
      if (typeof v.targetZ === 'number') result.targetZ += v.targetZ * factor;
    } else if (block.property === 'tilt') {
      if (typeof v.tiltX === 'number') result.pitchDeg += v.tiltX * factor;
      if (typeof v.tiltY === 'number') result.yawDeg += v.tiltY * factor;
    } else if (block.property === 'rotation') {
      if (typeof v.rotation === 'number') result.rollDeg += v.rotation * factor;
    } else if (block.property === 'scale') {
      const targetScale = typeof v.scale === 'number' ? Math.max(0.2, v.scale) : 1;
      result.dollyScale *= 1 + (targetScale - 1) * factor;
    } else if (block.property === 'wiggle') {
      const amp = typeof v.amount === 'number' ? v.amount : 18;
      const freq = typeof v.speed === 'number' ? v.speed : 2.5;
      const env = Math.sin(Math.min(1, Math.max(0, rawProgress)) * Math.PI);
      result.offsetX += Math.sin(localTimeSec * freq * 2.1) * amp * env;
      result.offsetY += Math.cos(localTimeSec * freq * 1.7) * amp * 0.7 * env;
    }
  }

  return result;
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
export function configureCompCamera(
  camera: THREE.PerspectiveCamera,
  compWidth: number,
  compHeight: number,
  lensMm: number,
  orbit: OrbitOffset = { yawDeg: 0, pitchDeg: 0 },
  evaluated?: EvaluatedCamera,
  viewport?: ViewportFrameSpec,
): void {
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

  const totalYaw = orbit.yawDeg + (evaluated?.yawDeg ?? 0);
  const totalPitch = Math.max(-80, Math.min(80, orbit.pitchDeg + (evaluated?.pitchDeg ?? 0)));
  const yaw = THREE.MathUtils.degToRad(totalYaw);
  const pitch = THREE.MathUtils.degToRad(totalPitch);
  const cosPitch = Math.cos(pitch);

  const tx = (evaluated?.targetX ?? 0) + (orbit.panX ?? 0);
  const ty = (evaluated?.targetY ?? 0) + (orbit.panY ?? 0);
  const tz = evaluated?.targetZ ?? 0;

  camera.position.set(
    tx + Math.sin(yaw) * cosPitch * dist,
    ty + Math.sin(pitch) * dist,
    tz + Math.cos(yaw) * cosPitch * dist,
  );
  camera.up.set(0, 1, 0);
  camera.lookAt(tx, ty, tz);

  if (evaluated) {
    if (Math.abs(evaluated.panDeg) > 1e-4) camera.rotateY(THREE.MathUtils.degToRad(evaluated.panDeg));
    if (Math.abs(evaluated.tiltDeg) > 1e-4) camera.rotateX(THREE.MathUtils.degToRad(evaluated.tiltDeg));
    if (Math.abs(evaluated.rollDeg) > 1e-4) camera.rotateZ(THREE.MathUtils.degToRad(evaluated.rollDeg));
  }

  camera.updateProjectionMatrix();
}
