import assert from 'node:assert/strict';
import { getAnimOptionsForLayer } from '@/components/inspector/animate-inspector-options';
import { buildShotTrackRows } from '@/components/timeline/TrackGutter';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { evaluateLayerAtTime } from '@/engine/animation/evaluator';
import { computeClonerInstances } from '@/engine/cloner/cloner-layout';
import { applyFrameResizeConstraints, solveAutoLayoutFrame } from '@/engine/layout/auto-layout';
import { findParentLayerById, isArrangeActive, isContainerLayerType, reparentLayerInShot } from '@/lib/layer-tree-ops';
import {
  createAnimationBlock,
  createClonerEffector,
  createDefaultAutoLayoutConfig,
  createDefaultClonerConfig,
  createEmptyShot,
  createLayer,
} from '@/model/factories';
import type { ClonerEffectorType } from '@/model/project-document';

export function verifyGroupFrameAutoLayoutAndArrange(): void {
  // 1. Container recognition & parent lookup
  assert.equal(isContainerLayerType('group'), true);
  assert.equal(isContainerLayerType('frame'), true);
  assert.equal(isContainerLayerType('cloner'), true);
  assert.equal(isContainerLayerType('rectangle'), false);

  const frame = createLayer('frame', 'Card Frame');
  const childA = createLayer('rectangle', 'Item A');
  childA.transform.width = 100;
  childA.transform.height = 50;
  const childB = createLayer('rectangle', 'Item B');
  childB.transform.width = 120;
  childB.transform.height = 80;
  const ignoredChild = createLayer('ellipse', 'Badge');
  ignoredChild.transform.x = 77;
  ignoredChild.transform.y = -33;
  ignoredChild.autoLayoutChild = { placement: 'ignore' };
  frame.children = [childA, childB, ignoredChild];

  const shot = createEmptyShot('Shot 1');
  shot.layers = [frame];
  assert.equal(findParentLayerById(shot.layers, childA.id)?.id, frame.id);

  // 2. Auto-layout: Horizontal + Hug contents + Padding + Ignore layout
  frame.autoLayout = {
    ...createDefaultAutoLayoutConfig(true),
    direction: 'horizontal',
    alignX: 'start',
    alignY: 'center',
    gap: 20,
    paddingX: 16,
    paddingY: 12,
  };
  frame.layoutSizing = { widthMode: 'hug', heightMode: 'hug' };

  const evalHorizontal = evaluateLayerAtTime(frame, 0, shot.layers);
  assert.equal(evalHorizontal.transform.width, 16 + 100 + 20 + 120 + 16, 'Hug width = padL + wA + gap + wB + padR');
  assert.equal(evalHorizontal.transform.height, 12 + 80 + 12, 'Hug height = padT + max(h) + padB');
  // Flow children are laid out left-to-right; ignored child keeps exact manual position
  assert.ok(evalHorizontal.children![0].transform.x < evalHorizontal.children![1].transform.x);
  assert.equal(evalHorizontal.children![2].transform.x, 77, 'Ignore layout preserves manual X');
  assert.equal(evalHorizontal.children![2].transform.y, -33, 'Ignore layout preserves manual Y');

  // 3. Auto-layout: Wrap + Space between + Individual padding + Fill container
  const wrapFrame = createLayer('frame', 'Wrap Frame');
  wrapFrame.transform.width = 300;
  wrapFrame.transform.height = 300;
  wrapFrame.autoLayout = {
    ...createDefaultAutoLayoutConfig(true),
    direction: 'wrap',
    gap: 20,
    crossGap: 30,
    distribution: 'space-between',
    individualPadding: true,
    paddingTop: 10,
    paddingRight: 20,
    paddingBottom: 15,
    paddingLeft: 20,
  };
  wrapFrame.layoutSizing = { widthMode: 'fixed', heightMode: 'hug' };

  const w1 = createLayer('rectangle', 'W1');
  w1.transform.width = 120;
  w1.transform.height = 40;
  const w2 = createLayer('rectangle', 'W2');
  w2.transform.width = 120;
  w2.transform.height = 40;
  const w3 = createLayer('rectangle', 'W3');
  w3.transform.width = 120;
  w3.transform.height = 60;
  wrapFrame.children = [w1, w2, w3];

  solveAutoLayoutFrame(wrapFrame);
  // Inner width = 260 -> w1 + gap + w2 = 260 fits on line 1; w3 wraps to line 2
  assert.equal(wrapFrame.transform.height, 10 + 40 + 30 + 60 + 15, 'Wrap frame hugs 2 rows + crossGap + T/B padding');
  assert.ok(w3.transform.y > w1.transform.y, 'Third item wraps onto second row');

  // Fill container distributes remaining width
  const fillFrame = createLayer('frame', 'Fill Frame');
  fillFrame.transform.width = 400;
  fillFrame.transform.height = 100;
  fillFrame.autoLayout = { ...createDefaultAutoLayoutConfig(true), direction: 'horizontal', gap: 20, paddingX: 20, paddingY: 10 };
  const f1 = createLayer('rectangle', 'Fixed');
  f1.transform.width = 100;
  f1.transform.height = 40;
  const f2 = createLayer('rectangle', 'Fill');
  f2.transform.width = 50;
  f2.transform.height = 40;
  f2.layoutSizing = { widthMode: 'fill', heightMode: 'fill' };
  fillFrame.children = [f1, f2];
  solveAutoLayoutFrame(fillFrame);
  // Available inner W = 360 -> fixed 100 + gap 20 leaves 240 for Fill child; inner H = 80
  assert.equal(f2.transform.width, 240, 'Fill container expands child width to remaining main axis');
  assert.equal(f2.transform.height, 80, 'Fill container expands child height to cross axis');

  // 4. Frame Arrange + all 12 Effectors + Arrange Morph animation with 7 stagger modes
  const arrFrame = createLayer('frame', 'Arrange Frame');
  arrFrame.children = [createLayer('rectangle', 'Card')];
  arrFrame.cloner = createDefaultClonerConfig(true);
  arrFrame.cloner.arrange.type = 'Grid';
  arrFrame.cloner.arrange.count = 8;
  arrFrame.cloner.arrange.columns = 4;

  assert.equal(isArrangeActive(arrFrame), true);

  const ALL_12_EFFECTORS: ClonerEffectorType[] = [
    'Twist', 'Depth', 'Scale', 'Fade', 'Scatter',
    'Wave', 'Depth wave', 'Ripple', 'Wander', 'Sweep in', 'Push forward', 'Follow a layer',
  ];
  arrFrame.cloner.effectors = ALL_12_EFFECTORS.map((t) => createClonerEffector(t));
  const instances = computeClonerInstances(arrFrame, shot.layers, { localTimeSec: 0.5 });
  assert.equal(instances.length, 8, 'Arrange frame produces 8 instances with all 12 effectors');
  assert.ok(instances.every((i) => Number.isFinite(i.x) && Number.isFinite(i.y) && Number.isFinite(i.z)));

  // Arrange morph animation (Sphere -> Circle with stagger)
  const arrBlock = createAnimationBlock('arrange', 0, 2);
  arrBlock.direction = 'move-away-from-rest';
  arrBlock.values = { toType: 'Circle', radius: 240, stagger: 50, staggerOrder: 'From center' };
  arrFrame.animations = [arrBlock];
  const evalMid = evaluateLayerAtTime(arrFrame, 1.0, shot.layers);
  assert.equal(evalMid.clonerInstances?.length, 8, 'Evaluated Arrange Frame populates clonerInstances');

  // 5. Animate tab options parity for Group & Frame
  const grp = createLayer('group', 'Group');
  const groupOpts = getAnimOptionsForLayer(grp).map((o) => o.label);
  assert.deepEqual(groupOpts, [
    'Position', 'Rotation', 'Tilt', 'Scale', 'Opacity', 'Wiggle', 'Follow path', 'Mask sweep', 'Morph into',
  ]);

  const plainFrame = createLayer('frame', 'Plain Frame');
  const plainFrameOpts = getAnimOptionsForLayer(plainFrame).map((o) => o.label);
  assert.equal(plainFrameOpts.includes('Arrange'), false, 'Plain frame hides Arrange animation until enabled');
  assert.equal(plainFrameOpts.includes('Size'), true);

  const arrangeFrameOpts = getAnimOptionsForLayer(arrFrame).map((o) => o.label);
  assert.equal(arrangeFrameOpts.includes('Arrange'), true, 'Arrange frame exposes Arrange animation');
  assert.equal(arrangeFrameOpts.includes('Effectors'), true, 'Arrange frame exposes Effectors animation');

  // 6. Timeline gutter rows & collapse sync for Group & Frame
  const timelineShot = createEmptyShot('Timeline Shot');
  const tlGroup = createLayer('group', 'Group 1');
  const tlChild = createLayer('ellipse', 'Dot');
  tlGroup.children = [tlChild];
  tlGroup.animations = [createAnimationBlock('scale', 0, 1)];
  timelineShot.layers = [tlGroup, arrFrame];

  const expandedRows = buildShotTrackRows(timelineShot, null, new Set());
  assert.ok(expandedRows.some((r) => r.kind === 'layer' && r.id === tlChild.id), 'Expanded group shows child row');
  assert.ok(expandedRows.some((r) => r.kind === 'animation' && r.layer?.id === tlGroup.id), 'Expanded group shows animation row');

  const collapsedRows = buildShotTrackRows(timelineShot, null, new Set([tlGroup.id]));
  assert.equal(collapsedRows.some((r) => r.kind === 'layer' && r.id === tlChild.id), false, 'Collapsed group hides child row');
  assert.equal(collapsedRows.some((r) => r.kind === 'animation' && r.layer?.id === tlGroup.id), false, 'Collapsed group hides animation row');

  // 7. Plain Frame resize constraints (Left, Right, Left & right, Scale, Relative)
  const constrainedFrame = createLayer('frame', 'Constrained Frame');
  constrainedFrame.transform.width = 400;
  constrainedFrame.transform.height = 200;
  const pinLeft = createLayer('rectangle', 'LeftPin');
  pinLeft.transform.x = -100;
  pinLeft.transform.width = 80;
  pinLeft.constraints = { horizontal: 'Left', vertical: 'Top' };
  const pinStretch = createLayer('rectangle', 'StretchPin');
  pinStretch.transform.x = 0;
  pinStretch.transform.width = 200;
  pinStretch.constraints = { horizontal: 'Left & right', vertical: 'Center' };
  const pinScale = createLayer('rectangle', 'ScalePin');
  pinScale.transform.x = 50;
  pinScale.transform.width = 100;
  pinScale.constraints = { horizontal: 'Scale', vertical: 'Scale' };
  constrainedFrame.children = [pinLeft, pinStretch, pinScale];

  applyFrameResizeConstraints(constrainedFrame, 400, 200, 600, 200);
  assert.equal(pinLeft.transform.x, -200, 'Left constraint keeps distance to left edge constant');
  assert.equal(pinStretch.transform.width, 400, 'Left & right constraint stretches child width by +200');
  assert.equal(pinScale.transform.width, 150, 'Scale constraint scales child width proportionally (1.5x)');
  assert.equal(pinScale.transform.x, 75, 'Scale constraint scales child X proportionally (1.5x)');

  // 8. Individual corner radii geometry generation (no NaN / valid vertex buffer)
  const customCornerGeo = buildShapeGeometry('rectangle', 200, 120, 0, 0, 3, undefined, true, false, {
    tl: 50,
    tr: 0,
    br: 25,
    bl: 100,
  });
  assert.ok((customCornerGeo.attributes.position?.count ?? 0) > 4, 'Individual corner radii builds valid geometry');
  customCornerGeo.dispose();

  // 9. Arrange & Effectors settle-into-rest starts at offset before startTime and settles at end
  const settleFrame = createLayer('frame', 'Settle Frame');
  settleFrame.children = [createLayer('rectangle', 'Tile')];
  settleFrame.cloner = createDefaultClonerConfig(true);
  settleFrame.cloner.arrange.type = 'Grid';
  settleFrame.cloner.arrange.count = 4;
  settleFrame.cloner.effectors = [createClonerEffector('Fade')];
  const effSettle = createAnimationBlock('effectors', 1, 1);
  effSettle.direction = 'settle-into-rest';
  effSettle.values = { mix: 0 };
  settleFrame.animations = [effSettle];

  const beforeStart = evaluateLayerAtTime(settleFrame, 0.2, [settleFrame]);
  const afterEnd = evaluateLayerAtTime(settleFrame, 2.5, [settleFrame]);
  // Before startTime (mix = 0 -> Fade effector off), last instance has opacity 1;
  // After end (settled into rest -> Fade effector at 100%), last instance has faded opacity < 1
  assert.equal(beforeStart.clonerInstances?.[3].opacity, 1, 'Settle-into-rest effectors starts at offset before startTime');
  assert.ok((afterEnd.clonerInstances?.[3].opacity ?? 1) < 0.5, 'Settle-into-rest effectors settles to rest after end');

  // 10. Reparenting a layer into an Auto-layout Frame automatically updates hugged width
  const reparentShot = createEmptyShot('Reparent Shot');
  const alTarget = createLayer('frame', 'AL Target');
  alTarget.autoLayout = { ...createDefaultAutoLayoutConfig(true), direction: 'horizontal', gap: 10, paddingX: 10, paddingY: 10 };
  alTarget.layoutSizing = { widthMode: 'hug', heightMode: 'hug' };
  const existingItem = createLayer('rectangle', 'Existing');
  existingItem.transform.width = 60;
  existingItem.transform.height = 40;
  alTarget.children = [existingItem];
  const looseItem = createLayer('rectangle', 'Loose');
  looseItem.transform.width = 80;
  looseItem.transform.height = 40;
  reparentShot.layers = [alTarget, looseItem];
  assert.equal(reparentLayerInShot(reparentShot, looseItem.id, alTarget.id, 'inside'), true);
  assert.equal(alTarget.transform.width, 10 + 80 + 10 + 60 + 10, 'Reparenting into Auto-layout Frame re-solves hugged width');
}
