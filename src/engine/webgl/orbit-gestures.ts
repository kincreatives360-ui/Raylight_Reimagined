import type { CameraViewMode } from '@/stores/editor-ui-store';

export interface OrbitAngles {
  yawDeg: number;
  pitchDeg: number;
}

export const ORBIT_DEGREES_PER_PIXEL = 0.35;
export const ORBIT_PITCH_LIMIT = 75;

/** Reference menu order. Angles are local estimates until numeric reference values are available. */
export const ORBIT_PRESETS = [
  { label: 'Three-quarter right', yawDeg: 28, pitchDeg: 14 },
  { label: 'Three-quarter left', yawDeg: -28, pitchDeg: 14 },
  { label: 'Profile right', yawDeg: 72, pitchDeg: 0 },
  { label: 'Profile left', yawDeg: -72, pitchDeg: 0 },
  { label: 'Top down', yawDeg: 0, pitchDeg: 75 },
  { label: 'Low angle', yawDeg: 0, pitchDeg: -28 },
  { label: 'Front', yawDeg: 0, pitchDeg: 0 },
] as const;

/** CSS-pixel deltas stay constant across viewport sizes and device pixel ratios. */
export function evaluateFreeOrbit(
  initial: OrbitAngles, dx: number, dy: number, constrain: boolean,
): OrbitAngles {
  const x = constrain && Math.abs(dy) > Math.abs(dx) ? 0 : dx;
  const y = constrain && Math.abs(dx) >= Math.abs(dy) ? 0 : dy;
  return {
    yawDeg: initial.yawDeg - x * ORBIT_DEGREES_PER_PIXEL,
    pitchDeg: Math.max(-ORBIT_PITCH_LIMIT, Math.min(ORBIT_PITCH_LIMIT, initial.pitchDeg + y * ORBIT_DEGREES_PER_PIXEL)),
  };
}

export function startsOrbit(
  tool: string, modifiers: { altKey: boolean; ctrlKey: boolean; metaKey: boolean }, cameraHandleDragging = false,
): boolean {
  if (cameraHandleDragging) return false;
  return tool === 'orbit' || (modifiers.altKey && !modifiers.ctrlKey && !modifiers.metaKey);
}

export function isDragPointer(pointerId: number, eventPointerId: number): boolean {
  return pointerId === eventPointerId;
}
export interface FreeOrbitGesture {
  pointerId: number;
  startX: number;
  startY: number;
  initialOrbit: OrbitAngles & { preset: string | null; absoluteAngles?: boolean; relativeToYawDeg?: number; relativeToPitchDeg?: number };
  initialViewMode: CameraViewMode;
  lockedAxis?: 'x' | 'y';
  selectedMove?: { id: string; scope: 'both' | 'start' | 'end'; shotId?: string | null };
}

export function beginFreeOrbitGesture(
  pointerId: number, startX: number, startY: number,
  orbit: FreeOrbitGesture['initialOrbit'], mode: CameraViewMode,
  selectedMove?: FreeOrbitGesture['selectedMove'],
): FreeOrbitGesture {
  return { pointerId, startX, startY, initialOrbit: { ...orbit }, initialViewMode: mode, selectedMove };
}

export function updateFreeOrbitGesture(
  gesture: FreeOrbitGesture, pointerId: number, x: number, y: number, constrain: boolean,
): OrbitAngles | null {
  if (!isDragPointer(gesture.pointerId, pointerId)) return null;
  const dx = x - gesture.startX;
  const dy = y - gesture.startY;
  if (!constrain) gesture.lockedAxis = undefined;
  else if (!gesture.lockedAxis && Math.max(Math.abs(dx), Math.abs(dy)) >= 3) {
    gesture.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
  }
  if (constrain && !gesture.lockedAxis) return gesture.initialOrbit;
  return evaluateFreeOrbit(gesture.initialOrbit, gesture.lockedAxis === 'y' ? 0 : dx,
    gesture.lockedAxis === 'x' ? 0 : dy, false);
}

/** Pointer cancellation and capture loss restore the exact pre-drag inspection state. */
export function cancelFreeOrbitGesture(gesture: FreeOrbitGesture, pointerId: number) {
  if (!isDragPointer(gesture.pointerId, pointerId)) return null;
  return {
    freeOrbit: { ...gesture.initialOrbit }, cameraViewMode: gesture.initialViewMode,
    ...(gesture.selectedMove ? { selectedCameraMoveId: gesture.selectedMove.id,
      selectedCameraMoveShotId: gesture.selectedMove.shotId ?? null, cameraFrameScope: gesture.selectedMove.scope } : {}),
  };
}
