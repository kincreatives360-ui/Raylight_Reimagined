import type { VectorGeometry, VectorPathPoint, VectorSubpath } from '@/model/project-document';

export interface Vec2 {
  x: number;
  y: number;
}

export interface VectorBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface SegmentHit {
  subpathId: string;
  segmentIndex: number;
  t: number;
  x: number;
  y: number;
  distance: number;
}

/**
 * Evaluates a 1D cubic Bézier at parameter t in [0, 1].
 */
export function evalCubic1D(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

/**
 * Evaluates a 2D cubic Bézier segment at parameter t in [0, 1].
 */
export function evalCubic2D(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  return {
    x: evalCubic1D(p0.x, p1.x, p2.x, p3.x, t),
    y: evalCubic1D(p0.y, p1.y, p2.y, p3.y, t),
  };
}

/**
 * Extracts the 4 control points (p0, c1, c2, p3) for a segment between two VectorPathPoints.
 */
export function getSegmentControlPoints(
  a: VectorPathPoint,
  b: VectorPathPoint,
): { p0: Vec2; p1: Vec2; p2: Vec2; p3: Vec2; isCurved: boolean } {
  const hasOut = Boolean(a.handleOut && (Math.abs(a.handleOut.x) > 1e-6 || Math.abs(a.handleOut.y) > 1e-6));
  const hasIn = Boolean(b.handleIn && (Math.abs(b.handleIn.x) > 1e-6 || Math.abs(b.handleIn.y) > 1e-6));
  const p0 = { x: a.x, y: a.y };
  const p3 = { x: b.x, y: b.y };
  const p1 = hasOut ? { x: a.x + a.handleOut!.x, y: a.y + a.handleOut!.y } : p0;
  const p2 = hasIn ? { x: b.x + b.handleIn!.x, y: b.y + b.handleIn!.y } : p3;
  return { p0, p1, p2, p3, isCurved: hasOut || hasIn };
}

/**
 * Returns interior roots t in (0, 1) of the derivative of a 1D cubic Bézier.
 */
function cubicExtrema1D(p0: number, p1: number, p2: number, p3: number): number[] {
  const a = 3 * (-p0 + 3 * p1 - 3 * p2 + p3);
  const b = 6 * (p0 - 2 * p1 + p2);
  const c = 3 * (p1 - p0);
  const roots: number[] = [];

  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) > 1e-9) {
      const t = -c / b;
      if (t > 0 && t < 1) roots.push(t);
    }
    return roots;
  }

  const disc = b * b - 4 * a * c;
  if (disc < 0) return roots;
  const sqrtD = Math.sqrt(disc);
  const t1 = (-b + sqrtD) / (2 * a);
  const t2 = (-b - sqrtD) / (2 * a);
  if (t1 > 0 && t1 < 1) roots.push(t1);
  if (t2 > 0 && t2 < 1 && Math.abs(t2 - t1) > 1e-7) roots.push(t2);
  return roots;
}

export function getSubpathSegmentCount(subpath: VectorSubpath): number {
  const n = subpath.points.length;
  if (n < 2) return 0;
  return subpath.closed ? n : n - 1;
}

/**
 * Computes exact axis-aligned bounds of a `VectorGeometry`, solving analytical cubic Bézier
 * derivative extrema so curve bulges outside anchor hulls are captured accurately.
 */
export function computeVectorBounds(geom: VectorGeometry): VectorBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const sub of geom.subpaths) {
    const pts = sub.points;
    for (const pt of pts) include(pt.x, pt.y);

    const segCount = getSubpathSegmentCount(sub);
    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const { p0, p1, p2, p3, isCurved } = getSegmentControlPoints(a, b);
      if (!isCurved) continue;

      for (const tx of cubicExtrema1D(p0.x, p1.x, p2.x, p3.x)) {
        const pt = evalCubic2D(p0, p1, p2, p3, tx);
        include(pt.x, pt.y);
      }
      for (const ty of cubicExtrema1D(p0.y, p1.y, p2.y, p3.y)) {
        const pt = evalCubic2D(p0, p1, p2, p3, ty);
        include(pt.x, pt.y);
      }
    }
  }

  if (!Number.isFinite(minX)) return null;
  const width = maxX - minX;
  const height = maxY - minY;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width,
    height,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

/**
 * Finds the closest point on any segment of `geom` within `maxDist` (layer-local units),
 * refined around the best sample so click-to-insert splits curves accurately.
 */
export function findClosestSegmentHit(
  geom: VectorGeometry,
  x: number,
  y: number,
  maxDist = 14,
  samplesPerSegment = 24,
): SegmentHit | null {
  let best: SegmentHit | null = null;

  for (const sub of geom.subpaths) {
    const pts = sub.points;
    const segCount = getSubpathSegmentCount(sub);
    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const { p0, p1, p2, p3, isCurved } = getSegmentControlPoints(a, b);

      let bestT = 0.5;
      let bestDistSq = Infinity;
      let bestPt = p0;

      if (!isCurved) {
        const dx = p3.x - p0.x;
        const dy = p3.y - p0.y;
        const lenSq = dx * dx + dy * dy;
        const t = lenSq > 1e-6 ? Math.max(0.02, Math.min(0.98, ((x - p0.x) * dx + (y - p0.y) * dy) / lenSq)) : 0.5;
        const px = p0.x + dx * t;
        const py = p0.y + dy * t;
        bestT = t;
        bestPt = { x: px, y: py };
        bestDistSq = (px - x) * (px - x) + (py - y) * (py - y);
      } else {
        for (let s = 1; s < samplesPerSegment; s++) {
          const t = s / samplesPerSegment;
          const pt = evalCubic2D(p0, p1, p2, p3, t);
          const dSq = (pt.x - x) * (pt.x - x) + (pt.y - y) * (pt.y - y);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestT = t;
            bestPt = pt;
          }
        }
        // Local binary refinement for sub-pixel accuracy
        let step = 0.5 / samplesPerSegment;
        for (let iter = 0; iter < 5; iter++) {
          for (const candT of [Math.max(0.02, bestT - step), Math.min(0.98, bestT + step)]) {
            const pt = evalCubic2D(p0, p1, p2, p3, candT);
            const dSq = (pt.x - x) * (pt.x - x) + (pt.y - y) * (pt.y - y);
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestT = candT;
              bestPt = pt;
            }
          }
          step *= 0.5;
        }
      }

      const dist = Math.sqrt(bestDistSq);
      if (dist <= maxDist && (!best || dist < best.distance)) {
        best = {
          subpathId: sub.id,
          segmentIndex: i,
          t: bestT,
          x: bestPt.x,
          y: bestPt.y,
          distance: dist,
        };
      }
    }
  }

  return best;
}
