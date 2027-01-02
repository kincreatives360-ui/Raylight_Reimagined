import {
  computeVectorBounds,
  getSegmentControlPoints,
  getSubpathSegmentCount,
  type Vec2,
} from '@/engine/vector/vector-bounds';
import { createId } from '@/model/factories';
import { round2 } from '@/lib/math-eval';
import type { VectorGeometry, VectorPathPoint } from '@/model/project-document';

function lerp2(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export interface SplitCubicResult {
  left: [Vec2, Vec2, Vec2, Vec2];
  right: [Vec2, Vec2, Vec2, Vec2];
  splitPoint: Vec2;
}

/**
 * Exact De Casteljau split of cubic Bézier (p0, p1, p2, p3) at parameter t in (0, 1).
 * The two resulting cubics trace the exact same geometric curve as the original.
 */
export function splitCubicDeCasteljau(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  t: number,
): SplitCubicResult {
  const q0 = lerp2(p0, p1, t);
  const q1 = lerp2(p1, p2, t);
  const q2 = lerp2(p2, p3, t);
  const r0 = lerp2(q0, q1, t);
  const r1 = lerp2(q1, q2, t);
  const s = lerp2(r0, r1, t);
  return {
    left: [p0, q0, r0, s],
    right: [s, r1, q2, p3],
    splitPoint: s,
  };
}

/**
 * Inserts a new anchor point along `segmentIndex` at parameter `t` in (0, 1) using De Casteljau
 * splitting so the visible curve shape does not change. Returns the new point's stable ID.
 */
export function insertPointOnSegment(
  geom: VectorGeometry,
  subpathId: string,
  segmentIndex: number,
  t: number,
): string | null {
  const sub = geom.subpaths.find((s) => s.id === subpathId);
  if (!sub) return null;
  const segCount = getSubpathSegmentCount(sub);
  if (segmentIndex < 0 || segmentIndex >= segCount) return null;

  const clampedT = Math.max(0.01, Math.min(0.99, t));
  const a = sub.points[segmentIndex];
  const bIdx = (segmentIndex + 1) % sub.points.length;
  const b = sub.points[bIdx];
  const { p0, p1, p2, p3, isCurved } = getSegmentControlPoints(a, b);
  const newId = createId('vpt');

  if (!isCurved) {
    const mid = lerp2(p0, p3, clampedT);
    const inserted: VectorPathPoint = {
      id: newId,
      x: round2(mid.x),
      y: round2(mid.y),
      kind: 'corner',
    };
    sub.points.splice(segmentIndex + 1, 0, inserted);
    return newId;
  }

  const { left, right, splitPoint } = splitCubicDeCasteljau(p0, p1, p2, p3, clampedT);
  a.handleOut = { x: round2(left[1].x - a.x), y: round2(left[1].y - a.y) };
  b.handleIn = { x: round2(right[2].x - b.x), y: round2(right[2].y - b.y) };

  const inserted: VectorPathPoint = {
    id: newId,
    x: round2(splitPoint.x),
    y: round2(splitPoint.y),
    kind: 'smooth',
    handleIn: { x: round2(left[2].x - splitPoint.x), y: round2(left[2].y - splitPoint.y) },
    handleOut: { x: round2(right[1].x - splitPoint.x), y: round2(right[1].y - splitPoint.y) },
  };
  sub.points.splice(segmentIndex + 1, 0, inserted);
  return newId;
}

/**
 * Deletes anchor points by stable ID across all subpaths, cleaning up degenerate subpaths.
 */
export function deleteVectorPoints(geom: VectorGeometry, pointIds: ReadonlySet<string>): number {
  let removed = 0;
  for (const sub of geom.subpaths) {
    const before = sub.points.length;
    sub.points = sub.points.filter((p) => !pointIds.has(p.id));
    removed += before - sub.points.length;
    if (sub.points.length < 3 && sub.closed) {
      sub.closed = false;
    }
  }
  geom.subpaths = geom.subpaths.filter((sub) => sub.points.length >= 2);
  return removed;
}

/**
 * Toggles a subpath between open and closed.
 */
export function toggleSubpathClosed(geom: VectorGeometry, subpathId: string): boolean {
  const sub = geom.subpaths.find((s) => s.id === subpathId);
  if (!sub || sub.points.length < 2) return false;
  sub.closed = !sub.closed;
  return true;
}

/**
 * Reverses a subpath's winding direction, swapping `handleIn` and `handleOut` on every point.
 */
export function reverseSubpath(geom: VectorGeometry, subpathId: string): boolean {
  const sub = geom.subpaths.find((s) => s.id === subpathId);
  if (!sub || sub.points.length < 2) return false;
  sub.points.reverse();
  for (const pt of sub.points) {
    const oldIn = pt.handleIn;
    const oldOut = pt.handleOut;
    if (oldOut) pt.handleIn = { ...oldOut };
    else delete pt.handleIn;
    if (oldIn) pt.handleOut = { ...oldIn };
    else delete pt.handleOut;
  }
  return true;
}

/**
 * Translates all anchors in `geom` so its true Bézier bounds are centered at (0, 0),
 * returning the previous center offset and true bounds width/height.
 */
export function recenterVectorGeometry(geom: VectorGeometry): {
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
} | null {
  const bounds = computeVectorBounds(geom);
  if (!bounds) return null;
  const cx = bounds.centerX;
  const cy = bounds.centerY;
  for (const sub of geom.subpaths) {
    for (const pt of sub.points) {
      pt.x = round2(pt.x - cx);
      pt.y = round2(pt.y - cy);
    }
  }
  return {
    offsetX: round2(cx),
    offsetY: round2(cy),
    width: Math.max(8, round2(bounds.width)),
    height: Math.max(8, round2(bounds.height)),
  };
}
