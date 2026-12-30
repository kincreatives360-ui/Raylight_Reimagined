import assert from 'node:assert/strict';
import {
  fitBoundsToViewport,
  screenToWorld,
  snapValue,
  worldToScreen,
  zoomAtPoint,
} from '@/lib/canvas-camera';

export function runStageS02Verification() {
  // 1. Cursor-anchored zoom keeps world point stationary under cursor
  const cam0 = { zoom: 0.5, pan: { x: 100, y: 80 } };
  const anchorX = 420;
  const anchorY = 260;
  const worldBefore = screenToWorld(anchorX, anchorY, cam0);
  const cam1 = zoomAtPoint(cam0, 2.0, anchorX, anchorY);
  const screenAfter = worldToScreen(worldBefore.x, worldBefore.y, cam1);
  assert.ok(Math.abs(screenAfter.x - anchorX) < 1e-6, 'anchor X stays fixed under zoom');
  assert.ok(Math.abs(screenAfter.y - anchorY) < 1e-6, 'anchor Y stays fixed under zoom');

  // 2. Fit bounds centers a 1920x1080 comp inside an 800x600 viewport
  const fitted = fitBoundsToViewport([{ x: 0, y: 0, width: 1920, height: 1080 }], 800, 600, 80);
  assert.ok(fitted.zoom > 0.25 && fitted.zoom < 0.4, 'fitted zoom scales 1920px into 640px');
  const centerScreen = worldToScreen(960, 540, fitted);
  assert.ok(Math.abs(centerScreen.x - 400) < 1e-6, 'fitted comp X centered');
  assert.ok(Math.abs(centerScreen.y - 300) < 1e-6, 'fitted comp Y centered');

  // 3. Snap-to-grid math
  assert.equal(snapValue(14.3, true, 10), 10);
  assert.equal(snapValue(15.6, true, 10), 20);
  assert.equal(snapValue(14.3, false, 10), 14.3);

  return 'ALL STAGE S02 ASSERTIONS PASSED';
}
