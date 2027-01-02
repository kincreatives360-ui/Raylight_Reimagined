import assert from 'node:assert/strict';
import { evaluateCubicBezier, evaluateEasing, selectEasingByName } from '@/engine/animation/easing';
import { evaluateLayerAtTime } from '@/engine/animation/evaluator';
import {
  DEFAULT_SIMPLE_SPRING,
  evaluatePhysicsSpring,
  physicsToSimpleSpring,
  simpleSpringToPhysics,
} from '@/engine/animation/spring';
import { createAnimationBlock, createLayer } from '@/model/factories';

export function runStageS08Verification() {
  // 1. Relative vs Pinned + Settle into rest vs Move away from rest (F-060, F-061)
  const layer = createLayer('rectangle', 'Card');
  layer.transform.x = 200;
  const posBlock = createAnimationBlock('position', 0, 2.0);
  posBlock.values = { x: 100, y: 0, z: 0 };
  posBlock.direction = 'settle-into-rest';
  posBlock.mode = 'relative';
  posBlock.easing = { kind: 'preset', name: 'Linear' };
  layer.animations = [posBlock];

  assert.equal(evaluateLayerAtTime(layer, 0).transform.x, 300, 'Settle starts at rest + offset (200 + 100)');
  assert.equal(evaluateLayerAtTime(layer, 1.0).transform.x, 250, 'Midpoint interpolates linearly');
  assert.equal(evaluateLayerAtTime(layer, 2.0).transform.x, 200, 'Settle lands on Design rest X=200');

  // Moving Design X by +100 shifts Relative endpoints automatically
  layer.transform.x = 300;
  assert.equal(evaluateLayerAtTime(layer, 0).transform.x, 400, 'Relative mode follows Design edits');
  assert.equal(evaluateLayerAtTime(layer, 2.0).transform.x, 300);

  // Pinned mode locks start X=100 regardless of Design rest X=300
  posBlock.mode = 'pinned';
  assert.equal(evaluateLayerAtTime(layer, 0).transform.x, 100, 'Pinned locks absolute start X=100');
  assert.equal(evaluateLayerAtTime(layer, 2.0).transform.x, 300, 'Pinned settles to rest X=300');

  // 2. 3D Follow path (Ellipse guide + Travel Start/End wrap-around + Ride + Rotate along path)
  const guideEllipse = createLayer('ellipse', 'Ellipse');
  guideEllipse.transform.x = 0;
  guideEllipse.transform.y = 0;
  guideEllipse.transform.z = -500;
  guideEllipse.transform.width = 400;
  guideEllipse.transform.height = 200;
  guideEllipse.transform.tiltX = -60;

  const card = createLayer('image', 'Carousel Card');
  card.transform.x = 120;
  card.transform.y = 40;
  const fpBlock = createAnimationBlock('followPath', 0, 2.0);
  fpBlock.direction = 'move-away-from-rest';
  fpBlock.easing = { kind: 'preset', name: 'Linear' };
  fpBlock.values = {
    guideId: guideEllipse.id,
    start: 25,
    end: 125,
    rotateAlongPath: 1,
    ride: 'On the path',
  };
  card.animations = [fpBlock];
  const shotLayers = [card, guideEllipse];
  const atStart = evaluateLayerAtTime(card, 0, shotLayers);
  const atMid = evaluateLayerAtTime(card, 1.0, shotLayers);
  const atEnd = evaluateLayerAtTime(card, 2.0, shotLayers);
  assert.ok(Math.abs(atStart.transform.x - 200) < 1e-3, 'Follow path 25% starts on ellipse right apex (X=200)');
  assert.ok(Math.abs(atMid.transform.x + 200) < 1e-3, 'Follow path 75% reaches ellipse left apex (X=-200)');
  assert.ok(Math.abs(atEnd.transform.x - 200) < 1e-3, 'Follow path 125% wraps back to 25% (X=200)');
  assert.ok(Math.abs(atStart.transform.z - atEnd.transform.z) < 1e-3, '3D tilted ellipse Z wraps seamlessly');
  assert.notEqual(atStart.transform.rotation, 0, 'Rotate along path applies tangent rotation');

  // 2. Deterministic Seeded Wiggle (F-062)
  const wLayer = createLayer('rectangle');
  const wig = createAnimationBlock('wiggle', 0, 2.0);
  wig.values = { amplitude: 20, frequency: 4, seed: 7 };
  wLayer.animations = [wig];
  const wA = evaluateLayerAtTime(wLayer, 0.75).transform.x;
  const wB = evaluateLayerAtTime(wLayer, 0.75).transform.x;
  assert.equal(wA, wB, 'Seeded wiggle is bit-identical across evaluations');

  const rotationWiggle = createAnimationBlock('wiggle', 0, 2);
  rotationWiggle.values = { target: 'Rotation', amount: 30, hz: 4 };
  wLayer.transform.rotation = 0;
  wLayer.animations = [rotationWiggle];
  const evaluatedRotation = evaluateLayerAtTime(wLayer, 0.7);
  assert.notEqual(evaluatedRotation.transform.rotation, 0, 'Wiggle target Rotation changes layer rotation');
  assert.equal(evaluatedRotation.transform.x, wLayer.transform.x, 'Rotation wiggle leaves position unchanged');

  const opacityWiggle = createAnimationBlock('wiggle', 0, 2);
  opacityWiggle.values = { target: 'Opacity', amount: 40, hz: 2 };
  wLayer.opacity = 50;
  wLayer.animations = [opacityWiggle];
  const evaluatedOpacity = evaluateLayerAtTime(wLayer, 0.7).opacity;
  assert.ok(evaluatedOpacity >= 0 && evaluatedOpacity <= 100, 'Opacity wiggle stays clamped');
  assert.notEqual(evaluatedOpacity, 50, 'Wiggle target Opacity changes opacity');

  const effectsLayer = createLayer('effects');
  effectsLayer.adjustmentEffects = [{ id: 'fx_bloom', effectId: 'Bloom', visible: true, mix: 50, maskSource: 'Everywhere', params: {} }];
  const mixWiggle = createAnimationBlock('wiggle', 0, 2);
  mixWiggle.values = { target: 'Bloom mix', amount: 40, hz: 3 };
  effectsLayer.animations = [mixWiggle];
  const evaluatedMix = evaluateLayerAtTime(effectsLayer, 0.7).adjustmentEffects?.[0].mix;
  assert.ok(evaluatedMix !== undefined && evaluatedMix >= 0 && evaluatedMix <= 100, 'Effect mix wiggle stays clamped');
  assert.notEqual(evaluatedMix, 50, 'Effect mix target changes the matching adjustment effect');

  // 3. Text Counter & Typewriter Entrance (F-063, F-064)
  const tLayer = createLayer('text', 'Counter');
  tLayer.entrance = { preset: 'Typewriter', duration: 1.0, easing: { kind: 'preset', name: 'Linear' } };
  const halfTyped = evaluateLayerAtTime(tLayer, 0.5).typography?.text ?? '';
  assert.ok(halfTyped.length > 0 && halfTyped.length < 'Made in Raylight'.length, 'Typewriter reveals partial text');

  // 4. Cubic Bezier + Cut truncation & Spring Solver (F-065, F-066)
  assert.equal(evaluateEasing({ kind: 'preset', name: 'Hold' }, 0.5), 0);
  assert.equal(selectEasingByName('Custom bezier').kind, 'bezier');
  assert.equal(selectEasingByName('Custom spring').kind, 'spring-physics');
  assert.equal(evaluateCubicBezier(1, 0.42, 0, 0.58, 1, 0.25), 1, 'Cut bezier still normalizes to 1 at t=1');

  const phys = simpleSpringToPhysics(DEFAULT_SIMPLE_SPRING);
  const backToSimple = physicsToSimpleSpring(phys);
  assert.ok(Math.abs(backToSimple.bounce - DEFAULT_SIMPLE_SPRING.bounce) <= 2, 'Simple <-> Physics spring round-trip');
  const bouncyPeak = evaluatePhysicsSpring(0.32, { stiffness: 260, damping: 10, mass: 1, velocity: 0 });
  assert.ok(bouncyPeak > 1.0, `Underdamped bouncy spring overshoots > 1.0 (got ${bouncyPeak.toFixed(3)})`);

  return 'ALL STAGE S08 ASSERTIONS PASSED';
}
