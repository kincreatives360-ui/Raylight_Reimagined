import { round2 } from '@/lib/math-eval';
import type { VectorGeometry, VectorPathPoint, VectorPointKind } from '@/model/project-document';

function findPoint(
  geom: VectorGeometry,
  subpathId: string,
  pointId: string,
): { subpathIdx: number; pointIdx: number; point: VectorPathPoint } | null {
  const subpathIdx = geom.subpaths.findIndex((s) => s.id === subpathId);
  if (subpathIdx === -1) return null;
  const sub = geom.subpaths[subpathIdx];
  const pointIdx = sub.points.findIndex((p) => p.id === pointId);
  if (pointIdx === -1) return null;
  return { subpathIdx, pointIdx, point: sub.points[pointIdx] };
}

/**
 * Moves an anchor point in layer-local coordinates. Because handles are stored relative to
 * the anchor, both tangent handles automatically travel with the anchor.
 */
export function moveVectorAnchor(
  geom: VectorGeometry,
  subpathId: string,
  pointId: string,
  x: number,
  y: number,
): boolean {
  const hit = findPoint(geom, subpathId, pointId);
  if (!hit) return false;
  hit.point.x = round2(x);
  hit.point.y = round2(y);
  return true;
}

/**
 * Moves an incoming or outgoing tangent handle (specified relative to the anchor):
 * - `breakSymmetry === true` (Alt-drag): switches point to `'corner'` and moves only this handle.
 * - `kind === 'symmetric'`: mirrors the opposite handle with equal length and opposite angle.
 * - `kind === 'smooth'`: rotates the opposite handle collinearly while preserving its existing length.
 * - `kind === 'corner'`: moves only the dragged handle independently.
 */
export function moveVectorHandle(
  geom: VectorGeometry,
  subpathId: string,
  pointId: string,
  which: 'in' | 'out',
  hx: number,
  hy: number,
  opts?: { breakSymmetry?: boolean },
): boolean {
  const hit = findPoint(geom, subpathId, pointId);
  if (!hit) return false;
  const pt = hit.point;
  const rx = round2(hx);
  const ry = round2(hy);

  if (opts?.breakSymmetry) {
    pt.kind = 'corner';
  }

  const key = which === 'in' ? 'handleIn' : 'handleOut';
  const oppKey = which === 'in' ? 'handleOut' : 'handleIn';
  pt[key] = { x: rx, y: ry };

  const len = Math.hypot(rx, ry);
  if (pt.kind === 'symmetric') {
    pt[oppKey] = { x: round2(-rx), y: round2(-ry) };
  } else if (pt.kind === 'smooth' && len > 1e-4) {
    const opp = pt[oppKey];
    const oppLen = opp ? Math.hypot(opp.x, opp.y) : len;
    const ux = -rx / len;
    const uy = -ry / len;
    pt[oppKey] = { x: round2(ux * oppLen), y: round2(uy * oppLen) };
  }

  return true;
}

/**
 * Sets or toggles an anchor point's kind (`corner` | `smooth` | `symmetric`):
 * - Converting to `'corner'` removes tangent handles when `clearHandles` is true (double-click toggle).
 * - Converting from `'corner'` to `'smooth'` or `'symmetric'` synthesizes smooth Catmull-Rom tangent handles
 *   aligned with neighboring anchors so curves stay immediately natural.
 */
export function setVectorPointKind(
  geom: VectorGeometry,
  subpathId: string,
  pointId: string,
  kind: VectorPointKind,
  opts?: { clearHandlesOnCorner?: boolean },
): boolean {
  const hit = findPoint(geom, subpathId, pointId);
  if (!hit) return false;
  const sub = geom.subpaths[hit.subpathIdx];
  const pt = hit.point;
  const n = sub.points.length;

  pt.kind = kind;

  if (kind === 'corner') {
    if (opts?.clearHandlesOnCorner) {
      delete pt.handleIn;
      delete pt.handleOut;
    }
    return true;
  }

  // Synthesize handles if missing, or align existing handles cleanly
  const prev = hit.pointIdx > 0 ? sub.points[hit.pointIdx - 1] : sub.closed ? sub.points[n - 1] : null;
  const next = hit.pointIdx < n - 1 ? sub.points[hit.pointIdx + 1] : sub.closed ? sub.points[0] : null;

  const existingOut = pt.handleOut;
  const existingIn = pt.handleIn;

  if (!existingOut && !existingIn) {
    const tx = (next ? next.x : pt.x) - (prev ? prev.x : pt.x);
    const ty = (next ? next.y : pt.y) - (prev ? prev.y : pt.y);
    const dist = Math.hypot(tx, ty);
    if (dist > 1e-4) {
      const ux = tx / dist;
      const uy = ty / dist;
      const handleLen = Math.min(80, Math.max(18, dist * 0.2));
      pt.handleIn = { x: round2(-ux * handleLen), y: round2(-uy * handleLen) };
      pt.handleOut = { x: round2(ux * handleLen), y: round2(uy * handleLen) };
    } else {
      pt.handleIn = { x: -24, y: 0 };
      pt.handleOut = { x: 24, y: 0 };
    }
    return true;
  }

  if (kind === 'symmetric') {
    const src = existingOut ?? existingIn!;
    const sign = existingOut ? 1 : -1;
    pt.handleOut = { x: round2(src.x * sign), y: round2(src.y * sign) };
    pt.handleIn = { x: round2(-src.x * sign), y: round2(-src.y * sign) };
  } else {
    // smooth: align collinearly preserving individual handle lengths
    const dirSrc = existingOut ?? { x: -existingIn!.x, y: -existingIn!.y };
    const dirLen = Math.hypot(dirSrc.x, dirSrc.y);
    if (dirLen > 1e-4) {
      const ux = dirSrc.x / dirLen;
      const uy = dirSrc.y / dirLen;
      const outLen = existingOut ? Math.hypot(existingOut.x, existingOut.y) : dirLen;
      const inLen = existingIn ? Math.hypot(existingIn.x, existingIn.y) : dirLen;
      pt.handleOut = { x: round2(ux * outLen), y: round2(uy * outLen) };
      pt.handleIn = { x: round2(-ux * inLen), y: round2(-uy * inLen) };
    }
  }

  return true;
}

/**
 * Convenience double-click action: converts `corner` -> `smooth` or `smooth`/`symmetric` -> `corner` (clearing handles).
 */
export function toggleVectorPointCornerSmooth(
  geom: VectorGeometry,
  subpathId: string,
  pointId: string,
): boolean {
  const hit = findPoint(geom, subpathId, pointId);
  if (!hit) return false;
  const isCorner = hit.point.kind === 'corner' && !hit.point.handleIn && !hit.point.handleOut;
  return setVectorPointKind(geom, subpathId, pointId, isCorner ? 'smooth' : 'corner', {
    clearHandlesOnCorner: true,
  });
}
