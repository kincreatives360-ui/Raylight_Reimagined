import assert from 'node:assert/strict';
import {
  selectedFrameAnchorDelta, selectedFrameOrbitDelta, selectedFrameRollFromDrag,
  selectedFrameTiltDelta, selectedFrameZoomFromDrag, selectedFrameZoomFromWheel,
} from '@/engine/webgl/camera-frame-gestures';

export function verifyCameraFrameGestures() {
  assert.deepEqual(selectedFrameOrbitDelta(80, 80), { orbitX: -28, orbitY: 28 },
    'selected-frame Orbit matches the measured 0.35 degrees per CSS pixel and signs');
  const anchor = selectedFrameAnchorDelta(40, 20, 1920, 1080, 487, 274);
  assert.ok(Math.abs(anchor.anchorX - -157) < 1.5 && Math.abs(anchor.anchorY - -79) < 1,
    'frame drag moves anchor opposite screen direction at comp-space scale');
  assert.deepEqual(selectedFrameTiltDelta(40, 20), { pan: -5.1, tilt: 2.5 },
    'selected-frame Tilt matches the measured pan and tilt response');

  const center = { x: 531, y: 172 };
  const start = { x: 775, y: 35 };
  assert.equal(selectedFrameZoomFromDrag(1, center, start, { x: 735, y: 35 }), 1.03,
    '40px inward horizontal corner drag matches measured zoom');
  assert.equal(selectedFrameZoomFromDrag(1, center, start, { x: 695, y: 35 }), 1.05,
    '80px inward horizontal corner drag matches measured zoom');
  assert.equal(selectedFrameZoomFromDrag(1, center, start, { x: 775, y: 75 }), 1.01,
    '40px inward vertical corner drag matches measured zoom');
  assert.equal(selectedFrameZoomFromDrag(1, center, start, { x: 735, y: 55 }), 1.03,
    'diagonal corner drag matches measured zoom');
  assert.equal(selectedFrameZoomFromDrag(1, center, start, { x: 1000, y: 172 }), 0.91,
    'outward corner drag reduces zoom');
  assert.equal(selectedFrameZoomFromWheel(1, -1, 2, 600), 2.42,
    'an upward page scroll matches the observed zoom without assuming a notch delta');
  assert.equal(selectedFrameZoomFromWheel(2.42, 1, 2, 600), 1, 'downward page scroll reverses the zoom');
  assert.equal(selectedFrameZoomFromWheel(1, -600, 0, 600), 2.42,
    'pixel-mode page scroll normalizes against the viewport height');

  assert.ok(Math.abs(selectedFrameRollFromDrag(0, { x: 531, y: 172 }, { x: 769, y: 26 }, { x: 749, y: 16 }) - 4) <= 0.2,
    'outside-corner roll matches the measured 4 degree gesture');
}
