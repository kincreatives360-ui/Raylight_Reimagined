const SELECTED_FRAME_ORBIT_DEGREES_PER_PIXEL = 0.35;
const FRAME_ZOOM_RADIAL_EXPONENT = 0.191;
const WHEEL_ZOOM_PER_PAGE = 2.42;

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface FrameGestureDelta {
  orbitX: number;
  orbitY: number;
  pan: number;
  tilt: number;
}

/** Selected-frame Orbit mapping measured in CSS pixels from the reference editor. */
export function selectedFrameOrbitDelta(dxPx: number, dyPx: number): Pick<FrameGestureDelta, 'orbitX' | 'orbitY'> {
  return {
    orbitX: -dxPx * SELECTED_FRAME_ORBIT_DEGREES_PER_PIXEL,
    orbitY: dyPx * SELECTED_FRAME_ORBIT_DEGREES_PER_PIXEL,
  };
}

/** Convert screen-space frame dragging to the camera endpoint's comp-space anchor. */
export function selectedFrameAnchorDelta(
  dxPx: number, dyPx: number, compWidth: number, compHeight: number, matteWidth: number, matteHeight: number,
): { anchorX: number; anchorY: number } {
  return {
    anchorX: -dxPx * compWidth / Math.max(1, matteWidth),
    anchorY: -dyPx * compHeight / Math.max(1, matteHeight),
  };
}

/** Selected-frame Tilt values use the measured 0.125°/px response and signs. */
export function selectedFrameTiltDelta(dxPx: number, dyPx: number): Pick<FrameGestureDelta, 'pan' | 'tilt'> {
  return { pan: -dxPx * 0.1275, tilt: dyPx * 0.125 };
}

function distance(a: ScreenPoint, b: ScreenPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Zoom follows the corner's radial distance from frame center. The 0.191 exponent fits
 * the measured 40px/80px inward drags without making zoom linear in screen pixels.
 */
export function selectedFrameZoomFromDrag(
  initialZoom: number, center: ScreenPoint, start: ScreenPoint, current: ScreenPoint,
): number {
  const startRadius = distance(start, center);
  const currentRadius = distance(current, center);
  if (startRadius < 1 || currentRadius < 1) return initialZoom;
  const zoom = initialZoom * (startRadius / currentRadius) ** FRAME_ZOOM_RADIAL_EXPONENT;
  return Math.round(Math.min(8, Math.max(0.2, zoom)) * 100) / 100;
}

/** Wheel zoom is multiplicative and symmetric; a viewport-page scroll matches the observed 2.42×. */
export function selectedFrameZoomFromWheel(
  initialZoom: number, deltaY: number, deltaMode: number, viewportHeight: number,
): number {
  const pageDelta = deltaMode === 2
    ? deltaY
    : deltaMode === 1
      ? deltaY * 16 / Math.max(1, viewportHeight)
      : deltaY / Math.max(1, viewportHeight);
  const zoom = initialZoom * WHEEL_ZOOM_PER_PAGE ** -pageDelta;
  return Math.round(Math.min(8, Math.max(0.2, zoom)) * 100) / 100;
}

/** Outside-corner roll is the inverse change in the pointer's angle around frame center. */
export function selectedFrameRollFromDrag(
  initialRoll: number, center: ScreenPoint, start: ScreenPoint, current: ScreenPoint,
): number {
  const startAngle = Math.atan2(start.y - center.y, start.x - center.x);
  const currentAngle = Math.atan2(current.y - center.y, current.x - center.x);
  let delta = startAngle - currentAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return Math.round((initialRoll + delta * 180 / Math.PI) * 10) / 10;
}
