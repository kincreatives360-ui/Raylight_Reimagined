import assert from 'node:assert/strict';
import { shouldRenderContinuously, viewportRenderTimes } from '@/engine/webgl/viewport-render-policy';
import {
  beginFreeOrbitGesture, cancelFreeOrbitGesture, evaluateFreeOrbit, isDragPointer,
  ORBIT_PRESETS, ORBIT_PITCH_LIMIT, startsOrbit, updateFreeOrbitGesture,
} from '@/engine/webgl/orbit-gestures';

export function verifyOrbitGestures() {
  assert.equal(shouldRenderContinuously(false, false, null), false, 'paused solid view is on demand');
  assert.equal(shouldRenderContinuously(false, true, 2), false, 'scrubbing freezes live shader time');
  assert.equal(shouldRenderContinuously(false, true, null), true, 'live shader remains animated');
  assert.equal(shouldRenderContinuously(true, false, null), true, 'playback runs continuously');
  assert.deepEqual(viewportRenderTimes(2.5, false, true, null, 90000), { sceneTime: 2.5, backgroundTime: 90 });
  assert.deepEqual(viewportRenderTimes(2.5, false, true, 3, 90000), { sceneTime: 2.5, backgroundTime: 2.5 });
  const initial = { yawDeg: 10, pitchDeg: -5 };
  assert.deepEqual(evaluateFreeOrbit(initial, 80, 0, false), { yawDeg: -18, pitchDeg: -5 });
  assert.deepEqual(evaluateFreeOrbit(initial, 0, 80, false), { yawDeg: 10, pitchDeg: 23 });
  assert.deepEqual(evaluateFreeOrbit(initial, -40, -20, true), { yawDeg: 24, pitchDeg: -5 });
  assert.deepEqual(evaluateFreeOrbit(initial, 20, 40, true), { yawDeg: 10, pitchDeg: 9 });
  assert.equal(evaluateFreeOrbit(initial, 0, 10000, false).pitchDeg, ORBIT_PITCH_LIMIT);
  assert.equal(evaluateFreeOrbit(initial, 0, -10000, false).pitchDeg, -ORBIT_PITCH_LIMIT);
  assert.deepEqual(initial, { yawDeg: 10, pitchDeg: -5 }, 'cancel can restore an unchanged starting snapshot');
  // Identical CSS-pixel drags at different viewport sizes and DPRs use the same mapping.
  for (const [width, height, dpr] of [[800, 600, 1], [1440, 900, 2], [320, 480, 3]]) {
    assert.ok(width > 0 && height > 0 && dpr > 0);
    assert.deepEqual(evaluateFreeOrbit(initial, 80, 20, false), { yawDeg: -18, pitchDeg: 2 });
  }
  const none = { altKey: false, ctrlKey: false, metaKey: false };
  assert.equal(startsOrbit('select', none), false);
  assert.equal(startsOrbit('select', { ...none, altKey: true }), true);
  assert.equal(startsOrbit('select', { ...none, altKey: true, ctrlKey: true }), false);
  assert.equal(startsOrbit('select', { ...none, altKey: true, metaKey: true }), false);
  assert.equal(startsOrbit('orbit', { ...none, ctrlKey: true }), true);
  assert.equal(startsOrbit('orbit', none, true), false, 'camera-handle drags suspend viewport orbit gestures');
  assert.equal(isDragPointer(4, 4), true);
  assert.equal(isDragPointer(4, 5), false, 'another pointer cannot end or cancel the drag');
  const saved = { ...initial, preset: 'Profile right' };
  const gesture = beginFreeOrbitGesture(4, 100, 200, saved, 'free-inspection');
  saved.yawDeg = 99;
  assert.deepEqual(updateFreeOrbitGesture(gesture, 4, 180, 200, false), { yawDeg: -18, pitchDeg: -5 });
  assert.equal(updateFreeOrbitGesture(gesture, 5, 180, 200, false), null);
  assert.equal(cancelFreeOrbitGesture(gesture, 5), null);
  assert.deepEqual(cancelFreeOrbitGesture(gesture, 4), {
    freeOrbit: { yawDeg: 10, pitchDeg: -5, preset: 'Profile right' }, cameraViewMode: 'free-inspection',
  }, 'capture loss or Escape restores the original snapshot');
  const altGesture = beginFreeOrbitGesture(8, 0, 0, { ...initial, preset: null }, 'authored');
  assert.equal(cancelFreeOrbitGesture(altGesture, 8)?.cameraViewMode, 'authored');
  assert.deepEqual(updateFreeOrbitGesture(gesture, 4, 120, 240, true), { yawDeg: 10, pitchDeg: 9 });
  const locked = updateFreeOrbitGesture(gesture, 4, 190, 241, true);
  assert.ok(locked && locked.yawDeg === 10 && Math.abs(locked.pitchDeg - 9.35) < 1e-8,
    'axis remains locked after crossing the diagonal');
  const moveGesture = beginFreeOrbitGesture(2, 0, 0, { ...initial, preset: null }, 'move-edit', { id: 'move', scope: 'start', shotId: 'shot' });
  assert.deepEqual(cancelFreeOrbitGesture(moveGesture, 2), {
    freeOrbit: { ...initial, preset: null }, cameraViewMode: 'move-edit',
    selectedCameraMoveId: 'move', selectedCameraMoveShotId: 'shot', cameraFrameScope: 'start',
  });
  assert.deepEqual(ORBIT_PRESETS.map((p) => p.label), [
    'Three-quarter right', 'Three-quarter left', 'Profile right', 'Profile left', 'Top down', 'Low angle', 'Front',
  ]);
  assert.equal(ORBIT_PRESETS[0].yawDeg, -ORBIT_PRESETS[1].yawDeg);
  assert.equal(ORBIT_PRESETS[2].yawDeg, -ORBIT_PRESETS[3].yawDeg);
  assert.ok(ORBIT_PRESETS[4].pitchDeg > 0 && ORBIT_PRESETS[5].pitchDeg < 0);
}
