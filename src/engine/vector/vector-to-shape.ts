import * as THREE from 'three';
import {
  evalCubic2D,
  getSegmentControlPoints,
  getSubpathSegmentCount,
  type Vec2,
} from '@/engine/vector/vector-bounds';
import type { VectorGeometry, VectorSubpath } from '@/model/project-document';

/**
 * Samples a `VectorSubpath` into an ordered 2D polyline in layer-local coordinates (Y-down).
 * Curved segments use `stepsPerCurve` subdivisions; straight segments emit exact endpoints.
 */
export function sampleSubpathPolyline(subpath: VectorSubpath, stepsPerCurve = 24): Vec2[] {
  const pts = subpath.points;
  if (pts.length === 0) return [];
  if (pts.length === 1) return [{ x: pts[0].x, y: pts[0].y }];

  const out: Vec2[] = [{ x: pts[0].x, y: pts[0].y }];
  const segCount = getSubpathSegmentCount(subpath);

  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const { p0, p1, p2, p3, isCurved } = getSegmentControlPoints(a, b);
    if (!isCurved) {
      out.push({ x: p3.x, y: p3.y });
    } else {
      for (let s = 1; s <= stepsPerCurve; s++) {
        out.push(evalCubic2D(p0, p1, p2, p3, s / stepsPerCurve));
      }
    }
  }
  return out;
}

function pointInPolygon(pt: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonSignedArea(poly: readonly Vec2[]): number {
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

function appendSubpathToThreePath(path: THREE.Path, subpath: VectorSubpath): void {
  const pts = subpath.points;
  if (pts.length < 2) return;
  path.moveTo(pts[0].x, -pts[0].y);
  const segCount = getSubpathSegmentCount(subpath);
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const { p1, p2, p3, isCurved } = getSegmentControlPoints(a, b);
    if (isCurved) {
      path.bezierCurveTo(p1.x, -p1.y, p2.x, -p2.y, p3.x, -p3.y);
    } else {
      path.lineTo(p3.x, -p3.y);
    }
  }
  if (subpath.closed) path.closePath();
}

/**
 * Builds Three.js fill geometry (`ShapeGeometry` or `ExtrudeGeometry`) from canonical `VectorGeometry`,
 * supporting cubic Bézier curves, multi-subpath holes, and normalized `[0, 1]` UVs.
 * Returns a thin open ribbon if all subpaths are open 2-point segments so the layer remains pickable.
 */
export function buildVectorFillGeometry(
  geom: VectorGeometry,
  depth = 0,
  glassBevel = false,
): THREE.BufferGeometry {
  const validSubs = geom.subpaths.filter((s) => s.points.length >= 2);
  const shapes: THREE.Shape[] = [];

  const closedSubs = validSubs.filter(
    (s) => s.closed && (s.points.length >= 3 || s.points.some((p) => Boolean(p.handleIn || p.handleOut))),
  );
  if (closedSubs.length > 0) {
    const sampled = closedSubs.map((sub) => {
      const poly = sampleSubpathPolyline(sub, 20);
      return { sub, poly, absArea: Math.abs(polygonSignedArea(poly)) };
    });

    // Determine nesting depth of each closed subpath (even depth = outer solid, odd depth = hole)
    const outerEntries: Array<{ idx: number; shape: THREE.Shape; poly: Vec2[]; absArea: number }> = [];
    const holeEntries: Array<{ idx: number; sub: VectorSubpath; poly: Vec2[] }> = [];

    for (let i = 0; i < sampled.length; i++) {
      const testPt = sampled[i].poly[0];
      let containerCount = 0;
      for (let j = 0; j < sampled.length; j++) {
        if (i === j) continue;
        if (sampled[j].absArea > sampled[i].absArea && pointInPolygon(testPt, sampled[j].poly)) {
          containerCount++;
        }
      }
      if (containerCount % 2 === 1) {
        holeEntries.push({ idx: i, sub: sampled[i].sub, poly: sampled[i].poly });
      } else {
        const shape = new THREE.Shape();
        appendSubpathToThreePath(shape, sampled[i].sub);
        outerEntries.push({ idx: i, shape, poly: sampled[i].poly, absArea: sampled[i].absArea });
      }
    }

    // Attach each hole to its smallest enclosing outer shape
    for (const hole of holeEntries) {
      let bestOuter: (typeof outerEntries)[number] | null = null;
      for (const outer of outerEntries) {
        if (
          outer.absArea > sampled[hole.idx].absArea &&
          pointInPolygon(hole.poly[0], outer.poly) &&
          (!bestOuter || outer.absArea < bestOuter.absArea)
        ) {
          bestOuter = outer;
        }
      }
      if (bestOuter) {
        const holePath = new THREE.Path();
        appendSubpathToThreePath(holePath, hole.sub);
        bestOuter.shape.holes.push(holePath);
      } else {
        const fallback = new THREE.Shape();
        appendSubpathToThreePath(fallback, hole.sub);
        shapes.push(fallback);
      }
    }

    for (const outer of outerEntries) shapes.push(outer.shape);
  } else if (validSubs.length > 0) {
    // Open path fill fallback: if 3+ points, connect as open shape; if 2 points, build a thin ribbon
    for (const sub of validSubs) {
      if (sub.points.length >= 3) {
        const shape = new THREE.Shape();
        appendSubpathToThreePath(shape, sub);
        shapes.push(shape);
      } else {
        const poly = sampleSubpathPolyline(sub, 16);
        const p0 = poly[0];
        const p1 = poly[poly.length - 1];
        const dx = p1.x - p0.x;
        const dy = -(p1.y - p0.y);
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = (-dy / len) * 2;
        const ny = (dx / len) * 2;
        const shape = new THREE.Shape();
        shape.moveTo(p0.x + nx, -p0.y + ny);
        shape.lineTo(p1.x + nx, -p1.y + ny);
        shape.lineTo(p1.x - nx, -p1.y - ny);
        shape.lineTo(p0.x - nx, -p0.y - ny);
        shape.closePath();
        shapes.push(shape);
      }
    }
  }

  let bufferGeom: THREE.BufferGeometry;
  if (shapes.length === 0) {
    bufferGeom = new THREE.PlaneGeometry(4, 4);
  } else if (depth > 0.5) {
    const extrude = new THREE.ExtrudeGeometry(shapes, {
      depth,
      bevelEnabled: true,
      bevelThickness: glassBevel ? Math.min(14, Math.max(4, depth * 0.28)) : Math.min(4, depth * 0.15),
      bevelSize: glassBevel ? Math.min(12, Math.max(3, depth * 0.22)) : Math.min(3, depth * 0.12),
      bevelSegments: glassBevel ? 6 : 3,
      curveSegments: 28,
    });
    extrude.translate(0, 0, -depth / 2);
    extrude.computeVertexNormals();
    bufferGeom = extrude;
  } else {
    bufferGeom = new THREE.ShapeGeometry(shapes, 28);
  }

  // Normalize UVs to [0, 1]
  bufferGeom.computeBoundingBox();
  const bb = bufferGeom.boundingBox;
  const uv = bufferGeom.attributes.uv;
  const pos = bufferGeom.attributes.position;
  if (bb && uv && pos) {
    const spanX = Math.max(0.001, bb.max.x - bb.min.x);
    const spanY = Math.max(0.001, bb.max.y - bb.min.y);
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) - bb.min.x) / spanX, (pos.getY(i) - bb.min.y) / spanY);
    }
    uv.needsUpdate = true;
  }

  return bufferGeom;
}

/**
 * Formats a `VectorGeometry` into an SVG `d` attribute string using `toSvg(x, y)` projection.
 */
export function vectorGeometryToSvgPath(
  geom: VectorGeometry,
  toSvg: (x: number, y: number) => Vec2,
): string {
  const commands: string[] = [];
  for (const sub of geom.subpaths) {
    const pts = sub.points;
    if (pts.length < 2) continue;
    const start = toSvg(pts[0].x, pts[0].y);
    commands.push(`M ${start.x.toFixed(2)} ${start.y.toFixed(2)}`);
    const segCount = getSubpathSegmentCount(sub);
    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const { p1, p2, p3, isCurved } = getSegmentControlPoints(a, b);
      if (isCurved) {
        const c1 = toSvg(p1.x, p1.y);
        const c2 = toSvg(p2.x, p2.y);
        const end = toSvg(p3.x, p3.y);
        commands.push(
          `C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)}, ${c2.x.toFixed(2)} ${c2.y.toFixed(2)}, ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
        );
      } else {
        const end = toSvg(p3.x, p3.y);
        commands.push(`L ${end.x.toFixed(2)} ${end.y.toFixed(2)}`);
      }
    }
    if (sub.closed) commands.push('Z');
  }
  return commands.join(' ');
}

/**
 * Fast deterministic signature for `SceneGraphBuilder` structural cache invalidation.
 */
export function hashVectorGeometry(geom: VectorGeometry): string {
  const parts: string[] = [geom.fillRule];
  for (const sub of geom.subpaths) {
    parts.push(sub.closed ? 'C' : 'O');
    for (const pt of sub.points) {
      parts.push(
        `${pt.x.toFixed(1)},${pt.y.toFixed(1)},${pt.handleIn ? `${pt.handleIn.x.toFixed(1)}:${pt.handleIn.y.toFixed(1)}` : ''},${pt.handleOut ? `${pt.handleOut.x.toFixed(1)}:${pt.handleOut.y.toFixed(1)}` : ''}`,
      );
    }
  }
  return parts.join(';');
}
