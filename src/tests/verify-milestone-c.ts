import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createShapeActor } from '@/engine/actors/ShapeActor';
import {
  createMultiFillShaderMaterial,
  evaluateGradientT,
  evaluateStopsAt,
  requiresMultiFillShader,
  samplePaintStackRgba,
} from '@/engine/paint/paint-fill';
import {
  createGradientFillPaint,
  createSolidFillPaint,
  createStrokePaint,
  DEFAULT_GRADIENT_TRANSFORM,
  ensureLayerFills,
  ensureLayerStrokes,
  fillPaintToCssPreview,
  hashLayerPaints,
  resolveLayerFills,
  resolveLayerStrokes,
  sortAndClampStops,
  syncLegacyFill,
  syncLegacyStroke,
} from '@/engine/paint/paint-model';
import { averageRgbaKernel } from '@/engine/paint/sample-color';
import { createMultiStrokeMeshes, splitPolylineIntoDashes } from '@/engine/paint/stroke-path';
import { disposeObjectTree } from '@/engine/webgl/SceneGraphBuilder';
import { coerceProjectDocument } from '@/model/coerce';
import { createDefaultComp, createLayer, createProjectDocument } from '@/model/factories';
import type { FillPaint, GradientStop, VectorGeometry } from '@/model/project-document';

export function verifyMilestoneCPaint10(): void {
  // 1. Legacy fallback, ensureLayerFills/Strokes & syncLegacyFill/Stroke
  const legacyRect = createLayer('rectangle', 'Paint Test Rect');
  legacyRect.fill = { enabled: true, color: 'FF5500', opacity: 80 };
  legacyRect.stroke = {
    enabled: true,
    color: '00FFAA',
    opacity: 90,
    alignment: 'Center',
    width: 4,
    style: 'Solid',
    join: 'Miter',
  };

  const resolvedFills = resolveLayerFills(legacyRect);
  assert.equal(resolvedFills.length, 1, 'Legacy fill resolves to 1 solid FillPaint');
  assert.equal(resolvedFills[0].type, 'solid');
  if (resolvedFills[0].type === 'solid') {
    assert.equal(resolvedFills[0].color, 'FF5500');
    assert.equal(resolvedFills[0].opacity, 80);
  }

  const fills = ensureLayerFills(legacyRect);
  fills.push(createSolidFillPaint('112233', 100, true));
  syncLegacyFill(legacyRect);
  assert.equal(legacyRect.fill.color, '112233', 'syncLegacyFill mirrors topmost enabled solid fill');
  assert.equal(legacyRect.fill.opacity, 100);

  const resolvedStrokes = resolveLayerStrokes(legacyRect);
  assert.equal(resolvedStrokes.length, 1, 'Legacy stroke resolves to 1 StrokePaint');
  assert.equal(resolvedStrokes[0].cap, 'butt', 'Miter legacy stroke defaults to butt cap');
  assert.equal(resolvedStrokes[0].miterLimit, 4);

  const strokes = ensureLayerStrokes(legacyRect);
  strokes.push(
    createStrokePaint({
      color: 'AA00FF',
      width: 6,
      style: 'Dashed',
      cap: 'square',
      join: 'Bevel',
      dash: [12, 4, 2, 4],
      miterLimit: 8,
      sides: { top: true, right: false, bottom: true, left: false },
    }),
  );
  syncLegacyStroke(legacyRect);
  assert.equal(legacyRect.stroke.color, 'AA00FF', 'syncLegacyStroke mirrors topmost enabled stroke');
  assert.equal(legacyRect.stroke.cap, 'square');
  assert.deepEqual(legacyRect.stroke.dash, [12, 4, 2, 4]);

  // 2. Stop sorting/clamping & full JSON coercion round-trip
  const unsortedStops: GradientStop[] = [
    { id: 'b', position: 1.4, color: '0000ff', opacity: 150 },
    { id: 'a', position: -0.2, color: '#ff0000', opacity: -10 },
    { id: 'm', position: 0.5, color: '00ff00', opacity: 50 },
  ];
  const sorted = sortAndClampStops(unsortedStops);
  assert.equal(sorted[0].position, 0);
  assert.equal(sorted[0].color, 'FF0000');
  assert.equal(sorted[0].opacity, 0);
  assert.equal(sorted[1].position, 0.5);
  assert.equal(sorted[1].color, '00FF00');
  assert.equal(sorted[2].position, 1);
  assert.equal(sorted[2].color, '0000FF');
  assert.equal(sorted[2].opacity, 100);

  const proj = createProjectDocument('proj_paint_test', 'Paint Coerce Test');
  const comp = createDefaultComp('Paint Comp');
  const paintedLayer = createLayer('rectangle', 'Painted');
  paintedLayer.fills = [
    createSolidFillPaint('102030', 100, true),
    createGradientFillPaint('linear-gradient', 'FF0000', '0000FF'),
    createGradientFillPaint('radial-gradient', 'FFFFFF', '000000'),
    createGradientFillPaint('angular-gradient', '00FF00', 'FF00FF'),
    createGradientFillPaint('diamond-gradient', 'FFFF00', '00FFFF'),
  ];
  paintedLayer.strokes = [
    createStrokePaint({
      color: 'FFFFFF',
      width: 3,
      style: 'Dashed',
      cap: 'butt',
      join: 'Miter',
      dash: [8, 4, 2, 4],
      miterLimit: 6,
      sides: { top: true, right: true, bottom: false, left: false },
    }),
  ];
  comp.shots[0].layers.push(paintedLayer);
  proj.canvas.comps = [comp];

  const roundTripped = coerceProjectDocument(JSON.parse(JSON.stringify(proj)));
  const rtLayer = roundTripped.canvas.comps[0].shots[0].layers.find((l) => l.name === 'Painted');
  assert.ok(rtLayer, 'Painted layer survived coerceProjectDocument');
  assert.equal(rtLayer.fills?.length, 5, 'All 5 fills persisted through coercion');
  assert.equal(rtLayer.fills?.[1].type, 'linear-gradient');
  assert.equal(rtLayer.fills?.[2].type, 'radial-gradient');
  assert.equal(rtLayer.fills?.[3].type, 'angular-gradient');
  assert.equal(rtLayer.fills?.[4].type, 'diamond-gradient');
  assert.equal(rtLayer.strokes?.length, 1);
  assert.equal(rtLayer.strokes?.[0].cap, 'butt');
  assert.equal(rtLayer.strokes?.[0].miterLimit, 6);
  assert.deepEqual(rtLayer.strokes?.[0].dash, [8, 4, 2, 4]);
  assert.deepEqual(rtLayer.strokes?.[0].sides, { top: true, right: true, bottom: false, left: false });

  // 3. All 4 gradient kinds & multi-fill blend compositing
  const xform = { ...DEFAULT_GRADIENT_TRANSFORM };
  assert.ok(Math.abs(evaluateGradientT('linear-gradient', xform, 0, 0.5) - 0) < 1e-5);
  assert.ok(Math.abs(evaluateGradientT('linear-gradient', xform, 0.5, 0.5) - 0.5) < 1e-5);
  assert.ok(Math.abs(evaluateGradientT('linear-gradient', xform, 1, 0.5) - 1) < 1e-5);
  assert.ok(Math.abs(evaluateGradientT('linear-gradient', { ...xform, rotation: 90 }, 0.5, 0) - 0) < 1e-5);
  assert.ok(Math.abs(evaluateGradientT('linear-gradient', { ...xform, rotation: 90 }, 0.5, 1) - 1) < 1e-5);
  assert.ok(Math.abs(evaluateGradientT('radial-gradient', xform, 0.5, 0.5) - 0) < 1e-5);
  assert.ok(Math.abs(evaluateGradientT('radial-gradient', xform, 1, 0.5) - 1) < 1e-5);
  assert.ok(Math.abs(evaluateGradientT('diamond-gradient', xform, 0.5, 0.5) - 0) < 1e-5);
  assert.ok(Math.abs(evaluateGradientT('diamond-gradient', xform, 0.75, 0.75) - 1) < 1e-5);
  const angA = evaluateGradientT('angular-gradient', xform, 1, 0.5);
  const angB = evaluateGradientT('angular-gradient', xform, 0.5, 1);
  assert.ok(angA >= 0 && angA <= 1 && angB >= 0 && angB <= 1 && Math.abs(angA - angB) > 0.2);

  const midRamp = evaluateStopsAt(
    [
      { id: 's0', position: 0, color: 'FF0000', opacity: 100 },
      { id: 's1', position: 1, color: '0000FF', opacity: 100 },
    ],
    0.5,
  );
  assert.ok(Math.abs(midRamp[0] - 0.5) < 0.01 && Math.abs(midRamp[2] - 0.5) < 0.01);

  const stackMultiply: FillPaint[] = [
    createSolidFillPaint('FF8040', 100, true),
    { ...createSolidFillPaint('808080', 100, true), blendMode: 'Multiply' },
  ];
  const mulSample = samplePaintStackRgba(stackMultiply, 0.5, 0.5);
  assert.ok(mulSample[0] > 0.45 && mulSample[0] < 0.55, 'Multiply halves red channel');

  const stackAdd: FillPaint[] = [
    createSolidFillPaint('400000', 100, true),
    { ...createSolidFillPaint('004000', 100, true), blendMode: 'Add' },
  ];
  const addSample = samplePaintStackRgba(stackAdd, 0.5, 0.5);
  assert.ok(addSample[0] > 0.2 && addSample[1] > 0.2, 'Add combines channels');

  assert.equal(requiresMultiFillShader([createSolidFillPaint('FFFFFF', 100, true)]), false);
  assert.equal(requiresMultiFillShader([createGradientFillPaint('linear-gradient')]), true);
  assert.equal(requiresMultiFillShader(stackMultiply), true);
  assert.ok(fillPaintToCssPreview(createGradientFillPaint('angular-gradient')).includes('conic-gradient'));
  assert.ok(hashLayerPaints(paintedLayer).includes('linear-gradient'));

  // 4. GPU Multi-Fill Shader Material creation & disposal
  const shaderMat = createMultiFillShaderMaterial(paintedLayer.fills!, {
    opacity: 0.85,
  });
  assert.equal(shaderMat.uniforms.uFillCount.value, 5);
  assert.equal(shaderMat.uniforms.uOpacity.value, 0.85);
  shaderMat.dispose();

  // 5. Multi-stroke dash splitting, caps, joins, miterLimit & per-side SDF borders
  const linePts = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
  ];
  const dashes = splitPolylineIntoDashes(linePts, false, [10, 5, 2, 3]);
  assert.ok(dashes.length >= 8, 'Variable dash array splits polyline into alternating segments');

  const vecLayer = createLayer('rectangle', 'Curved Stroke Path');
  const vg: VectorGeometry = {
    version: 1,
    fillRule: 'nonzero',
    subpaths: [
      {
        id: 'sp0',
        closed: false,
        points: [
          { id: 'v0', x: -80, y: -40, kind: 'corner', handleOut: { x: 30, y: 0 } },
          { id: 'v1', x: 0, y: 60, kind: 'smooth', handleIn: { x: -20, y: 0 }, handleOut: { x: 20, y: 0 } },
          { id: 'v2', x: 80, y: -40, kind: 'corner', handleIn: { x: -30, y: 0 } },
        ],
      },
    ],
  };
  vecLayer.vectorGeometry = vg;
  vecLayer.strokes = [
    createStrokePaint({ width: 8, style: 'Solid', cap: 'butt', join: 'Miter', miterLimit: 6 }),
    createStrokePaint({ width: 4, style: 'Dashed', cap: 'square', join: 'Bevel', dash: [10, 4, 2, 4] }),
    createStrokePaint({ width: 2, style: 'Solid', cap: 'round', join: 'Round' }),
  ];
  const vecStrokeMeshes = createMultiStrokeMeshes(vecLayer, vg);
  assert.equal(vecStrokeMeshes.length, 3, 'createMultiStrokeMeshes produces 3 stacked vector stroke meshes');
  assert.ok(vecStrokeMeshes[2].position.z > vecStrokeMeshes[0].position.z, 'Later strokes stack above earlier strokes');
  for (const m of vecStrokeMeshes) disposeObjectTree(m);

  // Regression: Solid stroke with preserved custom dash array must render solid (fewer vertices than dashed)
  const solidWithPreservedDash = createLayer('rectangle', 'Solid Preserved Dash');
  solidWithPreservedDash.vectorGeometry = vg;
  solidWithPreservedDash.strokes = [
    createStrokePaint({ width: 4, style: 'Solid', dash: [10, 4, 2, 4] }),
  ];
  const dashedCompare = createLayer('rectangle', 'Dashed Compare');
  dashedCompare.vectorGeometry = vg;
  dashedCompare.strokes = [
    createStrokePaint({ width: 4, style: 'Dashed', dash: [10, 4, 2, 4] }),
  ];
  const solidMeshes = createMultiStrokeMeshes(solidWithPreservedDash, vg);
  const dashedMeshes = createMultiStrokeMeshes(dashedCompare, vg);
  assert.equal(solidMeshes.length, 1);
  assert.equal(dashedMeshes.length, 1);
  assert.notEqual(
    solidMeshes[0].geometry.attributes.position.count,
    dashedMeshes[0].geometry.attributes.position.count,
    'Solid style does not render dashed even when custom dash array is preserved',
  );
  for (const m of [...solidMeshes, ...dashedMeshes]) disposeObjectTree(m);

  const sideRect = createLayer('rectangle', 'Per-Side Border Rect');
  sideRect.strokes = [
    createStrokePaint({
      width: 4,
      sides: { top: true, right: false, bottom: true, left: false },
    }),
  ];
  const sideMeshes = createMultiStrokeMeshes(sideRect, null);
  assert.equal(sideMeshes.length, 1);
  const sideMat = sideMeshes[0].material as THREE.ShaderMaterial;
  const uSides = sideMat.uniforms.uSides.value as THREE.Vector4;
  assert.deepEqual([uSides.x, uSides.y, uSides.z, uSides.w], [1, 0, 1, 0], 'Per-side toggles pass to SDF stroke shader');
  for (const m of sideMeshes) disposeObjectTree(m);

  // 6. ShapeActor with multi-fill + multi-stroke + mask preservation + clean GPU disposal
  const maskedPainted = {
    ...paintedLayer,
    mask: { ...paintedLayer.mask, enabled: true, visible: true, shape: 'ellipse' as const },
  };
  const actorGroup = createShapeActor(maskedPainted, false);
  let hasShaderFill = false;
  let strokeMeshCount = 0;
  actorGroup.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.material instanceof THREE.ShaderMaterial && mesh.material.userData?.isMultiFillShader) {
      hasShaderFill = true;
    }
    if (mesh.userData?.isStrokeMesh) {
      strokeMeshCount++;
    }
  });
  assert.equal(hasShaderFill, true, 'ShapeActor preserves multi-fill ShaderMaterial even when layer mask is enabled');
  assert.equal(strokeMeshCount, 1, 'ShapeActor attaches enabled stroke meshes');
  disposeObjectTree(actorGroup);

  // 7. Eyedropper pixel kernel averaging (1x1, 3x3, 5x5 + edge clamping)
  const w = 5;
  const h = 5;
  const buf = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      // Center pixel (2,2) is pure red (255, 0, 0); all others are pure blue (0, 0, 255)
      if (x === 2 && y === 2) {
        buf[idx] = 255;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
      } else {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 255;
      }
      buf[idx + 3] = 255;
    }
  }
  const s1 = averageRgbaKernel(buf, w, h, 2, 2, 1);
  assert.equal(s1.hex, 'FF0000', '1x1 sample returns exact center pixel');
  const s3 = averageRgbaKernel(buf, w, h, 2, 2, 3);
  // 1 red + 8 blue out of 9 => R=round(255/9)=28, B=round(2040/9)=227
  assert.equal(s3.r, 28);
  assert.equal(s3.g, 0);
  assert.equal(s3.b, 227);
  const s5 = averageRgbaKernel(buf, w, h, 2, 2, 5);
  // 1 red + 24 blue out of 25 => R=round(255/25)=10, B=round(6120/25)=245
  assert.equal(s5.r, 10);
  assert.equal(s5.b, 245);
  const corner = averageRgbaKernel(buf, w, h, 0, 0, 3);
  assert.equal(corner.hex, '0000FF', '3x3 sample at corner clamps cleanly without NaN');
}
