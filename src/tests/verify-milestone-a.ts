import assert from 'node:assert/strict';
import {
  computeAlignTransforms,
  computeDistributeTransforms,
  computeFlipTransforms,
  computeNudgeDelta,
  detectSmartSelection,
  getLayerVisualBounds,
  resolveMixedNumber,
  resolveMixedString,
} from '@/engine/tools/selection-geometry';
import {
  alignSelectedLayersInShot,
  applySmartSelectionGapInShot,
  distributeSelectedLayersInShot,
  flipSelectedLayersInShot,
  nudgeSelectedLayersInShot,
  scaleLayerProportionally,
  tidySmartSelectionInShot,
} from '@/engine/tools/selection-ops';
import { createStrokePaint } from '@/engine/paint/paint-model';
import { getToolCursor, getToolDefinition, isShapeDrawTool, TOOL_DEFINITIONS } from '@/engine/tools/tool-registry';
import { createDefaultAutoLayoutConfig, createEmptyShot, createLayer, createProjectDocument } from '@/model/factories';
import { useDocumentStore } from '@/stores/document-store';

export function verifyMilestoneAToolReliability(): void {
  // 1. Tool registry completeness & lookup
  assert.ok(TOOL_DEFINITIONS.length >= 25, 'Tool registry covers all canvas tools');
  assert.equal(getToolDefinition('scale')?.shortcut, 'K');
  assert.equal(getToolCursor('rectangle'), 'crosshair');
  assert.equal(isShapeDrawTool('frame'), true);
  assert.equal(isShapeDrawTool('select'), false);

  // 2. Rotated visual bounds
  const rotated = createLayer('rectangle', 'Rotated');
  rotated.transform.width = 200;
  rotated.transform.height = 100;
  rotated.transform.rotation = 90;
  const rBounds = getLayerVisualBounds(rotated);
  assert.ok(Math.abs((rBounds.right - rBounds.left) - 100) < 0.01, '90° rotated width becomes 100');
  assert.ok(Math.abs((rBounds.bottom - rBounds.top) - 200) < 0.01, '90° rotated height becomes 200');

  // 3. Align (selection, key-object, canvas) + locked/hidden protection
  const shot = createEmptyShot('Align Shot');
  const a = createLayer('rectangle', 'A');
  a.transform.x = -200;
  a.transform.y = -50;
  a.transform.width = 100;
  a.transform.height = 80;

  const b = createLayer('rectangle', 'B');
  b.transform.x = 100;
  b.transform.y = 40;
  b.transform.width = 60;
  b.transform.height = 40;

  const locked = createLayer('rectangle', 'Locked');
  locked.transform.x = 400;
  locked.locked = true;

  const hidden = createLayer('rectangle', 'Hidden');
  hidden.transform.x = -500;
  hidden.visible = false;

  shot.layers = [a, b, locked, hidden];

  // Key-object align left to B (left edge of B = 70)
  const keyPatches = computeAlignTransforms([a, b, locked, hidden], 'left', { width: 1920, height: 1080 }, 'key-object', b.id);
  assert.equal(keyPatches.length, 2, 'Locked and hidden layers are excluded from align');
  const patchA = keyPatches.find((p) => p.id === a.id)!;
  const patchB = keyPatches.find((p) => p.id === b.id)!;
  assert.equal(patchB.x, 100, 'Key object stays fixed');
  assert.equal(patchA.x, 120, 'A left edge aligns to B left edge (70 + 50 = 120)');

  // Align to selection left
  alignSelectedLayersInShot(shot, [a.id, b.id, locked.id], 'left', { width: 1920, height: 1080 }, 'selection');
  assert.equal(a.transform.x, -200, 'Leftmost layer stays at left edge (-250)');
  assert.equal(b.transform.x, -220, 'B moves to align left edge to -250 (x = -250 + 30)');
  assert.equal(locked.transform.x, 400, 'Locked layer is untouched');

  // 4. Distribute with mixed sizes (3+ objects)
  const d1 = createLayer('rectangle', 'D1');
  d1.transform.x = -200; // [-250, -150] w=100
  d1.transform.width = 100;
  const d2 = createLayer('rectangle', 'D2');
  d2.transform.x = -80; // [-100, -60] w=40
  d2.transform.width = 40;
  const d3 = createLayer('rectangle', 'D3');
  d3.transform.x = 200; // [150, 250] w=100
  d3.transform.width = 100;
  // Total span = 500, total widths = 240, remaining = 260 -> gap = 130
  // D2 left = -150 + 130 = -20 -> center x = 0
  const distPatches = computeDistributeTransforms([d1, d2, d3], 'horizontal');
  const distD2 = distPatches.find((p) => p.id === d2.id)!;
  assert.equal(distD2.x, 0, 'Distribute places middle mixed-size layer with equal edge-to-edge gaps');

  const distShot = createEmptyShot('Dist Shot');
  distShot.layers = [d1, d2, d3];
  distributeSelectedLayersInShot(distShot, [d1.id, d2.id, d3.id], 'horizontal');
  assert.equal(d2.transform.x, 0);

  // 5. Flip horizontal & vertical (single & multi-selection around center)
  const singleFlip = computeFlipTransforms([rotated], 'horizontal');
  assert.equal(singleFlip[0].x, rotated.transform.x, 'Single flip preserves center X');
  assert.equal(singleFlip[0].tiltY, 180);
  assert.equal(singleFlip[0].rotation, -90);

  const flipShot = createEmptyShot('Flip Shot');
  const fl1 = createLayer('rectangle', 'FL1');
  fl1.transform.x = -100;
  fl1.transform.width = 40;
  const fl2 = createLayer('rectangle', 'FL2');
  fl2.transform.x = 100;
  fl2.transform.width = 40;
  flipShot.layers = [fl1, fl2];
  flipSelectedLayersInShot(flipShot, [fl1.id, fl2.id], 'horizontal');
  assert.equal(fl1.transform.x, 100, 'Multi-selection flip mirrors FL1 across selection center');
  assert.equal(fl2.transform.x, -100, 'Multi-selection flip mirrors FL2 across selection center');

  // 6. Nudge (1px and 10px with Shift; locked skipped)
  assert.deepEqual(computeNudgeDelta('ArrowRight', false), { dx: 1, dy: 0 });
  assert.deepEqual(computeNudgeDelta('ArrowUp', true), { dx: 0, dy: -10 });
  assert.equal(computeNudgeDelta('KeyA', false), null);

  const nudgeShot = createEmptyShot('Nudge Shot');
  const n1 = createLayer('rectangle', 'N1');
  n1.transform.x = 10;
  n1.transform.y = 20;
  const nLocked = createLayer('rectangle', 'NLocked');
  nLocked.transform.x = 10;
  nLocked.locked = true;
  nudgeShot.layers = [n1, nLocked];
  nudgeSelectedLayersInShot(nudgeShot, [n1.id, nLocked.id], 10, -10);
  assert.equal(n1.transform.x, 20);
  assert.equal(n1.transform.y, 10);
  assert.equal(nLocked.transform.x, 10, 'Nudge skips locked layer');

  // 7. Smart Selection detection, gap adjustment, and Tidy up
  const smartShot = createEmptyShot('Smart Shot');
  const s1 = createLayer('rectangle', 'S1');
  s1.transform.x = 0;
  s1.transform.y = 5;
  s1.transform.width = 100; // [-50, 50]
  const s2 = createLayer('rectangle', 'S2');
  s2.transform.x = 130; // [80, 180] -> gap 30
  s2.transform.y = 25;
  s2.transform.width = 100;
  const s3 = createLayer('rectangle', 'S3');
  s3.transform.x = 280; // [230, 330] -> gap 50
  s3.transform.y = -10;
  s3.transform.width = 100;
  smartShot.layers = [s1, s2, s3];

  const run = detectSmartSelection([s1, s2, s3]);
  assert.ok(run && run.axis === 'horizontal' && run.averageGap === 40 && !run.isUniform);

  applySmartSelectionGapInShot(smartShot, [s1.id, s2.id, s3.id], 20);
  assert.equal(s2.transform.x, 120, 'Smart selection sets uniform 20px gap between S1 and S2');
  assert.equal(s3.transform.x, 240, 'Smart selection sets uniform 20px gap between S2 and S3');

  tidySmartSelectionInShot(smartShot, [s1.id, s2.id, s3.id]);
  assert.equal(s2.transform.y, s1.transform.y, 'Tidy up aligns cross-axis to first item');
  assert.equal(s3.transform.y, s1.transform.y, 'Tidy up aligns cross-axis to first item');

  // 8. Mixed value resolution
  assert.deepEqual(resolveMixedNumber([10, 10, 10]), { mixed: false, value: 10 });
  assert.deepEqual(resolveMixedNumber([10, 20]), { mixed: true });
  assert.deepEqual(resolveMixedString(['Normal', 'Normal']), { mixed: false, value: 'Normal' });
  assert.deepEqual(resolveMixedString(['Normal', 'Multiply']), { mixed: true });

  // 9. Proportional Scale tool (K) scales width, height, stroke width, and fontSize
  const txt = createLayer('text', 'Title');
  txt.transform.width = 200;
  txt.transform.height = 80;
  txt.stroke.enabled = true;
  txt.stroke.width = 2;
  if (txt.typography) txt.typography.fontSize = 40;
  scaleLayerProportionally(txt, 1.5);
  assert.equal(txt.transform.width, 300);
  assert.equal(txt.transform.height, 120);
  assert.equal(txt.stroke.width, 3);
  assert.equal(txt.typography?.fontSize, 60);

  // 10. Multi-object operation collapses into a single undo step
  const doc = createProjectDocument('proj_milestone_a', 'Milestone A Test');
  const testShot = doc.canvas.comps[0].shots[0];
  const u1 = createLayer('rectangle', 'U1');
  u1.transform.x = -100;
  const u2 = createLayer('rectangle', 'U2');
  u2.transform.x = 100;
  testShot.layers = [u1, u2];
  const store = useDocumentStore.getState();
  store.loadDocument(doc);
  store.mutate('Nudge both', (draft) => {
    nudgeSelectedLayersInShot(draft.canvas.comps[0].shots[0], [u1.id, u2.id], 10, 0);
  });
  assert.equal(useDocumentStore.getState().document.canvas.comps[0].shots[0].layers[0].transform.x, -90);
  assert.equal(useDocumentStore.getState().document.canvas.comps[0].shots[0].layers[1].transform.x, 110);
  useDocumentStore.getState().undo();
  assert.equal(useDocumentStore.getState().document.canvas.comps[0].shots[0].layers[0].transform.x, -100, 'Single undo reverts both layers');
  assert.equal(useDocumentStore.getState().document.canvas.comps[0].shots[0].layers[1].transform.x, 100, 'Single undo reverts both layers');

  // 11. Regression: scaleLayerProportionally scales multi-strokes, dash arrays, vectorGeometry,
  //     individual padding, grid gaps, and Auto Layout frame children without clobbering flow child x/y
  const alFrame = createLayer('frame', 'Scaled AL Frame');
  alFrame.transform.width = 200;
  alFrame.transform.height = 100;
  alFrame.strokes = [createStrokePaint({ color: 'FFFFFF', width: 2, style: 'Dashed', dash: [6, 4] })];
  alFrame.autoLayout = {
    ...createDefaultAutoLayoutConfig(true),
    individualPadding: true,
    paddingTop: 10,
    paddingRight: 20,
    paddingBottom: 30,
    paddingLeft: 40,
    gap: 12,
    grid: { columns: 2, rows: 1, columnGap: 16, rowGap: 8 },
  };
  const alChildText = createLayer('text', 'Flow Title');
  alChildText.transform.x = 7;
  alChildText.transform.y = 9;
  alChildText.transform.width = 100;
  alChildText.transform.height = 40;
  if (alChildText.typography) alChildText.typography.fontSize = 20;
  const vecChild = createLayer('rectangle', 'Vector Child');
  vecChild.autoLayoutChild = { placement: 'ignore' };
  vecChild.transform.x = 10;
  vecChild.transform.y = 20;
  vecChild.vectorGeometry = {
    version: 1,
    fillRule: 'nonzero',
    subpaths: [
      {
        id: 'sp_scale',
        closed: false,
        points: [
          { id: 'p1', x: -10, y: 0, kind: 'smooth', handleOut: { x: 4, y: -6 } },
          { id: 'p2', x: 10, y: 0, kind: 'smooth', handleIn: { x: -4, y: 6 } },
        ],
      },
    ],
  };
  alFrame.children = [alChildText, vecChild];

  scaleLayerProportionally(alFrame, 2);
  assert.equal(alFrame.strokes?.[0].width, 4, 'Multi-stroke width scales');
  assert.deepEqual(alFrame.strokes?.[0].dash, [12, 8], 'Multi-stroke dash array scales');
  assert.equal(alFrame.stroke.width, 4, 'Legacy stroke stays synced');
  assert.equal(alFrame.autoLayout.paddingTop, 20, 'Individual paddingTop scales');
  assert.equal(alFrame.autoLayout.paddingLeft, 80, 'Individual paddingLeft scales');
  assert.equal(alFrame.autoLayout.grid?.columnGap, 32, 'Grid columnGap scales');
  assert.equal(alFrame.autoLayout.grid?.rowGap, 16, 'Grid rowGap scales');
  assert.equal(alChildText.typography?.fontSize, 40, 'Auto Layout child text fontSize scales');
  assert.equal(alChildText.transform.x, 7, 'Auto Layout flow child authored x is not clobbered');
  assert.equal(vecChild.transform.x, 20, 'Absolute child x scales proportionally');
  assert.equal(vecChild.vectorGeometry?.subpaths[0].points[0].x, -20, 'VectorGeometry anchor scales');
  assert.equal(vecChild.vectorGeometry?.subpaths[0].points[0].handleOut?.x, 8, 'VectorGeometry handle scales');

  // 12. Regression: Auto Layout flow children are protected from direct nudge/align/smart-selection mutations,
  //     and cross-parent selections do not mix incompatible coordinate spaces
  const guardShot = createEmptyShot('Guard Shot');
  const flowParent = createLayer('frame', 'Flow Parent');
  flowParent.autoLayout = createDefaultAutoLayoutConfig(true);
  const fc1 = createLayer('rectangle', 'FC1');
  fc1.transform.x = 15;
  const fc2 = createLayer('rectangle', 'FC2');
  fc2.transform.x = 45;
  flowParent.children = [fc1, fc2];
  const rootSibling = createLayer('rectangle', 'Root Sibling');
  rootSibling.transform.x = 300;
  const nonAlFrame = createLayer('frame', 'Manual Frame');
  const nestedManual = createLayer('rectangle', 'Nested Manual');
  nestedManual.transform.x = 20;
  nonAlFrame.children = [nestedManual];
  guardShot.layers = [flowParent, rootSibling, nonAlFrame];

  assert.equal(nudgeSelectedLayersInShot(guardShot, [fc1.id, fc2.id], 10, 0), 0, 'Nudge skips Auto Layout flow children');
  assert.equal(fc1.transform.x, 15);
  assert.equal(applySmartSelectionGapInShot(guardShot, [fc1.id, fc2.id], 50), 0, 'Smart selection skips flow children');
  alignSelectedLayersInShot(guardShot, [rootSibling.id, nestedManual.id], 'left', { width: 1920, height: 1080 }, 'selection');
  assert.equal(nestedManual.transform.x, 20, 'Cross-parent selection align does not corrupt nested child in another frame');
}
