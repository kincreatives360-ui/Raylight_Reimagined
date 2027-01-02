import assert from 'node:assert/strict';
import { createShapeActor } from '@/engine/actors/ShapeActor';
import { sampleGuidePath3D } from '@/engine/animation/follow-path';
import { createVectorPathStrokeMesh } from '@/engine/paint/stroke-path';
import {
  coerceVectorGeometry,
  normalizeLegacyVectorPoints,
  resolveLayerVectorGeometry,
} from '@/engine/vector/normalize-vector-geometry';
import { computeVectorBounds, evalCubic2D, findClosestSegmentHit, getSegmentControlPoints } from '@/engine/vector/vector-bounds';
import {
  deleteVectorPoints,
  insertPointOnSegment,
  reverseSubpath,
  splitCubicDeCasteljau,
  toggleSubpathClosed,
} from '@/engine/vector/vector-path-ops';
import {
  moveVectorAnchor,
  moveVectorHandle,
  setVectorPointKind,
  toggleVectorPointCornerSmooth,
} from '@/engine/vector/vector-point-ops';
import { buildVectorFillGeometry, vectorGeometryToSvgPath } from '@/engine/vector/vector-to-shape';
import { disposeObjectTree } from '@/engine/webgl/SceneGraphBuilder';
import { createLayer } from '@/model/factories';
import { migrateProjectDocument } from '@/model/migrations';
import { CURRENT_SCHEMA_VERSION, type VectorGeometry } from '@/model/project-document';

export function verifyMilestoneBVector10(): void {
  // 1. v2 -> v3 migration converts legacy vectorPoints into deterministic VectorGeometry
  const v2Raw = {
    id: 'legacy-v2',
    schemaVersion: 2,
    name: 'Legacy Vector Project',
    canvas: {
      comps: [
        {
          id: 'c1',
          name: 'Comp 1',
          width: 1920,
          height: 1080,
          fps: 30,
          shots: [
            {
              id: 's1',
              name: 'Shot 1',
              startTime: 0,
              duration: 4,
              layers: [
                {
                  ...createLayer('polygon', 'Legacy Path'),
                  id: 'legacy_path_1',
                  vectorPoints: [
                    { x: -100, y: -50 },
                    { x: 100, y: -50 },
                    { x: 0, y: 100 },
                  ],
                  vectorClosed: true,
                },
              ],
            },
          ],
        },
      ],
    },
  };

  const migratedA = migrateProjectDocument(v2Raw);
  const migratedB = migrateProjectDocument(v2Raw);
  assert.equal(migratedA.schemaVersion, CURRENT_SCHEMA_VERSION);
  const migLayerA = migratedA.canvas.comps[0].shots[0].layers[0];
  const migLayerB = migratedB.canvas.comps[0].shots[0].layers[0];
  assert.ok(migLayerA.vectorGeometry, 'v2->v3 populates vectorGeometry');
  assert.ok(migLayerB.vectorGeometry, 'second v2->v3 migration populates vectorGeometry');
  assert.equal(migLayerA.vectorGeometry.subpaths[0].points.length, 3);
  assert.equal(migLayerA.vectorGeometry.subpaths[0].closed, true);
  assert.deepEqual(
    migLayerA.vectorGeometry.subpaths[0].points.map((p) => p.id),
    migLayerB.vectorGeometry.subpaths[0].points.map((p) => p.id),
    'Migration produces deterministic stable point IDs across runs',
  );

  // 2. Coercion sanitizes partial/invalid VectorGeometry
  const coerced = coerceVectorGeometry({
    fillRule: 'evenodd',
    subpaths: [{ closed: true, points: [{ x: 10, y: 20, kind: 'bogus', handleOut: { x: 0, y: 0 } }] }],
  });
  assert.ok(coerced);
  assert.equal(coerced.fillRule, 'evenodd');
  assert.equal(coerced.subpaths[0].points[0].kind, 'corner');
  assert.equal(coerced.subpaths[0].points[0].handleOut, undefined, 'Zero handle stripped cleanly');

  // 3. Exact Cubic Bézier Extrema Bounds (bulge beyond anchor hull)
  const arch: VectorGeometry = {
    version: 1,
    fillRule: 'nonzero',
    subpaths: [
      {
        id: 's0',
        closed: false,
        points: [
          { id: 'p0', x: -100, y: 0, kind: 'corner', handleOut: { x: 0, y: -200 } },
          { id: 'p1', x: 100, y: 0, kind: 'corner', handleIn: { x: 0, y: -200 } },
        ],
      },
    ],
  };
  const archBounds = computeVectorBounds(arch)!;
  // At t=0.5, y = 3*(0.25)*0.5*(-200) + 3*0.5*(0.25)*(-200) = -150
  assert.ok(Math.abs(archBounds.minY - -150) < 0.01, `Cubic extrema captures y=-150 bulge (got ${archBounds.minY})`);
  assert.equal(archBounds.maxY, 0);
  assert.equal(archBounds.width, 200);

  // 4. De Casteljau split preserves visible curve identically
  const seg = getSegmentControlPoints(arch.subpaths[0].points[0], arch.subpaths[0].points[1]);
  const split = splitCubicDeCasteljau(seg.p0, seg.p1, seg.p2, seg.p3, 0.35);
  const origAt20 = evalCubic2D(seg.p0, seg.p1, seg.p2, seg.p3, 0.35 * 0.5);
  const leftAt50 = evalCubic2D(split.left[0], split.left[1], split.left[2], split.left[3], 0.5);
  assert.ok(Math.hypot(origAt20.x - leftAt50.x, origAt20.y - leftAt50.y) < 1e-6, 'De Casteljau left subcurve matches original');

  const hit = findClosestSegmentHit(arch, 0, -148, 10);
  assert.ok(hit && Math.abs(hit.t - 0.5) < 0.05, 'findClosestSegmentHit finds midpoint of cubic curve');

  const splitGeom = structuredClone(arch);
  const insertedId = insertPointOnSegment(splitGeom, 's0', 0, 0.5);
  assert.ok(insertedId && splitGeom.subpaths[0].points.length === 3);
  const midPt = splitGeom.subpaths[0].points[1];
  assert.ok(Math.abs(midPt.x) < 0.1 && Math.abs(midPt.y - -150) < 0.1, 'Inserted point sits at exact curve apex');

  // 5. Handle symmetry, smooth collinearity, Alt break-symmetry, anchor move, corner/smooth toggle
  moveVectorAnchor(splitGeom, 's0', midPt.id, 10, -140);
  assert.equal(splitGeom.subpaths[0].points[1].x, 10);

  setVectorPointKind(splitGeom, 's0', midPt.id, 'symmetric');
  moveVectorHandle(splitGeom, 's0', midPt.id, 'out', 60, 20);
  assert.deepEqual(splitGeom.subpaths[0].points[1].handleIn, { x: -60, y: -20 }, 'Symmetric handle mirrors exactly');

  // Smooth keeps opposite length while matching collinear angle
  setVectorPointKind(splitGeom, 's0', midPt.id, 'smooth');
  moveVectorHandle(splitGeom, 's0', midPt.id, 'out', 30, 0);
  const smoothIn = splitGeom.subpaths[0].points[1].handleIn!;
  assert.ok(smoothIn.x < -55 && Math.abs(smoothIn.y) < 0.1, 'Smooth preserves opposite handle length and rotates collinearly');

  // Alt-drag breaks symmetry -> switches to corner and leaves opposite handle untouched
  const prevIn = { ...smoothIn };
  moveVectorHandle(splitGeom, 's0', midPt.id, 'out', 0, 50, { breakSymmetry: true });
  assert.equal(splitGeom.subpaths[0].points[1].kind, 'corner');
  assert.deepEqual(splitGeom.subpaths[0].points[1].handleIn, prevIn);

  toggleVectorPointCornerSmooth(splitGeom, 's0', midPt.id);
  assert.equal(splitGeom.subpaths[0].points[1].handleIn, undefined, 'Toggle to corner clears handles');
  toggleVectorPointCornerSmooth(splitGeom, 's0', midPt.id);
  assert.equal(splitGeom.subpaths[0].points[1].kind, 'smooth', 'Second toggle synthesizes smooth handles');
  assert.ok(splitGeom.subpaths[0].points[1].handleOut);

  // 6. Path ops: toggle closed, reverse, delete by stable ID, SVG path serialization
  assert.equal(toggleSubpathClosed(splitGeom, 's0'), true);
  assert.equal(splitGeom.subpaths[0].closed, true);
  assert.equal(reverseSubpath(splitGeom, 's0'), true);
  const svgD = vectorGeometryToSvgPath(splitGeom, (x, y) => ({ x, y }));
  assert.ok(svgD.includes('M ') && svgD.includes('C ') && svgD.endsWith('Z'), 'SVG path emits cubic C and close Z');
  assert.equal(deleteVectorPoints(splitGeom, new Set([midPt.id])), 1);
  assert.equal(splitGeom.subpaths[0].points.length, 2);

  // 7. Multi-subpath Hole Fill Triangulation + Curved Path Stroke (Solid & Dashed) + ShapeActor Disposal
  const donut: VectorGeometry = {
    version: 1,
    fillRule: 'evenodd',
    subpaths: [
      {
        id: 'outer',
        closed: true,
        points: [
          { id: 'o0', x: -120, y: -120, kind: 'corner' },
          { id: 'o1', x: 120, y: -120, kind: 'corner' },
          { id: 'o2', x: 120, y: 120, kind: 'corner' },
          { id: 'o3', x: -120, y: 120, kind: 'corner' },
        ],
      },
      {
        id: 'hole',
        closed: true,
        points: [
          { id: 'h0', x: -40, y: -40, kind: 'corner' },
          { id: 'h1', x: 40, y: -40, kind: 'corner' },
          { id: 'h2', x: 40, y: 40, kind: 'corner' },
          { id: 'h3', x: -40, y: 40, kind: 'corner' },
        ],
      },
    ],
  };

  const holeGeom = buildVectorFillGeometry(donut, 0, false);
  assert.ok((holeGeom.attributes.position?.count ?? 0) >= 8, 'Multi-subpath hole builds valid triangulated mesh');
  holeGeom.dispose();

  const solidStroke = createVectorPathStrokeMesh(arch, {
    enabled: true,
    color: 'FFFFFF',
    opacity: 100,
    alignment: 'Center',
    width: 4,
    style: 'Solid',
    join: 'Round',
  });
  assert.ok(solidStroke && (solidStroke.geometry.attributes.position?.count ?? 0) > 12, 'Curved open path stroke builds ribbon geometry');
  solidStroke.geometry.dispose();
  (solidStroke.material as { dispose: () => void }).dispose();

  const dashedStroke = createVectorPathStrokeMesh(donut, {
    enabled: true,
    color: '3B82F6',
    opacity: 80,
    alignment: 'Outside',
    width: 3,
    style: 'Dashed',
    join: 'Miter',
  });
  assert.ok(dashedStroke && (dashedStroke.geometry.attributes.position?.count ?? 0) > 12, 'Dashed closed path stroke builds dash segments');
  dashedStroke.geometry.dispose();
  (dashedStroke.material as { dispose: () => void }).dispose();

  // ShapeActor end-to-end with VectorGeometry + legacy fallback
  const vecLayer = createLayer('polygon', 'Curved Path');
  vecLayer.vectorGeometry = arch;
  vecLayer.fill.enabled = false;
  vecLayer.stroke.enabled = true;
  vecLayer.stroke.width = 3;
  const actor = createShapeActor(vecLayer, false, 0);
  assert.ok(actor.children.length >= 2, 'ShapeActor creates fill + curved path stroke mesh');
  disposeObjectTree(actor);

  const legacyOnly = createLayer('polygon', 'Legacy Only');
  legacyOnly.vectorPoints = [{ x: -50, y: 0 }, { x: 50, y: 0 }, { x: 0, y: 80 }];
  legacyOnly.vectorClosed = true;
  assert.ok(resolveLayerVectorGeometry(legacyOnly)?.subpaths[0].points.length === 3);
  assert.equal(normalizeLegacyVectorPoints(legacyOnly.vectorPoints, true, 't').subpaths[0].points[0].id, 't_pt_0');
  const legacyActor = createShapeActor(legacyOnly, false, 0);
  assert.ok(legacyActor.children.length >= 1, 'Legacy vectorPoints still render cleanly');
  disposeObjectTree(legacyActor);

  // 8. 2-point closed cubic Bézier loop builds a full curved shape (not 2-point straight ribbon)
  const twoPtOval: VectorGeometry = {
    version: 1,
    fillRule: 'nonzero',
    subpaths: [
      {
        id: 'oval',
        closed: true,
        points: [
          { id: 'v0', x: 0, y: -80, kind: 'symmetric', handleIn: { x: -110, y: 0 }, handleOut: { x: 110, y: 0 } },
          { id: 'v1', x: 0, y: 80, kind: 'symmetric', handleIn: { x: 110, y: 0 }, handleOut: { x: -110, y: 0 } },
        ],
      },
    ],
  };
  const ovalGeo = buildVectorFillGeometry(twoPtOval, 0, false);
  assert.ok((ovalGeo.attributes.position?.count ?? 0) > 16, '2-point closed cubic loop tessellates full curved oval');
  ovalGeo.dispose();

  // 9. Follow-path samples canonical curved VectorGeometry accurately at midpoint
  const guideLayer = createLayer('polygon', 'Curved Motion Guide');
  guideLayer.vectorGeometry = arch;
  const midSample = sampleGuidePath3D(guideLayer, 50);
  assert.ok(Math.abs(midSample.x) < 1 && Math.abs(midSample.y - -150) < 2, `Follow-path follows cubic curve apex (got ${midSample.x}, ${midSample.y})`);
}
