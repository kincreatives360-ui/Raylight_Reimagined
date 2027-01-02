import { createId } from '@/model/factories';
import type { VectorGeometry, VectorPathPoint, VectorSubpath } from '@/model/project-document';

/**
 * Clean-room SVG path `d` command parser supporting M/m, L/l, H/h, V/v, C/c, S/s, Q/q, T/t, and Z/z
 * into Raylight's canonical cubic Bézier `VectorGeometry`.
 */
export function parseSvgPathToVectorGeometry(
  pathDataList: ReadonlyArray<{ data: string; windingRule?: 'NONZERO' | 'EVENODD' }>,
  offsetX = 0,
  offsetY = 0,
): VectorGeometry | null {
  const subpaths: VectorSubpath[] = [];
  let fillRule: 'nonzero' | 'evenodd' = 'nonzero';

  for (const entry of pathDataList) {
    if (entry.windingRule === 'EVENODD') fillRule = 'evenodd';
    const tokens = entry.data.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
    if (!tokens || tokens.length === 0) continue;

    let i = 0;
    let cmd = '';
    let lastCmd = '';
    let cx = 0;
    let cy = 0;
    let sx = 0;
    let sy = 0;
    let lastCpX = 0;
    let lastCpY = 0;
    let currentPts: VectorPathPoint[] = [];

    const readNum = (): number => {
      const n = Number.parseFloat(tokens[i++] ?? '0');
      return Number.isFinite(n) ? n : 0;
    };
    const isNum = (): boolean => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]);

    const flushSubpath = (closed: boolean) => {
      if (currentPts.length >= 2) {
        // Deduplicate closing anchor when identical to start anchor
        if (closed && currentPts.length > 2) {
          const first = currentPts[0];
          const last = currentPts[currentPts.length - 1];
          if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-3) {
            if (last.handleIn) first.handleIn = last.handleIn;
            currentPts.pop();
          }
        }
        subpaths.push({
          id: createId('sp'),
          closed,
          points: currentPts,
        });
      }
      currentPts = [];
    };

    const pushAnchor = (x: number, y: number): VectorPathPoint => {
      const pt: VectorPathPoint = {
        id: createId('vp'),
        x: x - offsetX,
        y: y - offsetY,
        kind: 'corner',
      };
      currentPts.push(pt);
      return pt;
    };

    while (i < tokens.length) {
      if (/^[a-zA-Z]$/.test(tokens[i])) {
        cmd = tokens[i++];
      }
      if (!cmd) break;

      if (cmd === 'M' || cmd === 'm') {
        flushSubpath(false);
        const rel = cmd === 'm';
        const nx = (rel ? cx : 0) + readNum();
        const ny = (rel ? cy : 0) + readNum();
        cx = nx;
        cy = ny;
        sx = nx;
        sy = ny;
        pushAnchor(cx, cy);
        lastCmd = cmd;
        // Subsequent coordinate pairs after M/m are implicit L/l
        cmd = rel ? 'l' : 'L';
        while (isNum()) {
          const lx = (rel ? cx : 0) + readNum();
          const ly = (rel ? cy : 0) + readNum();
          cx = lx;
          cy = ly;
          pushAnchor(cx, cy);
          lastCmd = cmd;
        }
      } else if (cmd === 'L' || cmd === 'l') {
        const rel = cmd === 'l';
        while (isNum()) {
          const lx = (rel ? cx : 0) + readNum();
          const ly = (rel ? cy : 0) + readNum();
          cx = lx;
          cy = ly;
          pushAnchor(cx, cy);
          lastCmd = cmd;
        }
      } else if (cmd === 'H' || cmd === 'h') {
        const rel = cmd === 'h';
        while (isNum()) {
          cx = (rel ? cx : 0) + readNum();
          pushAnchor(cx, cy);
          lastCmd = cmd;
        }
      } else if (cmd === 'V' || cmd === 'v') {
        const rel = cmd === 'v';
        while (isNum()) {
          cy = (rel ? cy : 0) + readNum();
          pushAnchor(cx, cy);
          lastCmd = cmd;
        }
      } else if (cmd === 'C' || cmd === 'c') {
        const rel = cmd === 'c';
        while (isNum()) {
          const bx = rel ? cx : 0;
          const by = rel ? cy : 0;
          const x1 = bx + readNum();
          const y1 = by + readNum();
          const x2 = bx + readNum();
          const y2 = by + readNum();
          const x = bx + readNum();
          const y = by + readNum();
          const prev = currentPts[currentPts.length - 1] ?? pushAnchor(cx, cy);
          prev.handleOut = { x: x1 - cx, y: y1 - cy };
          prev.kind = 'smooth';
          const next = pushAnchor(x, y);
          next.handleIn = { x: x2 - x, y: y2 - y };
          next.kind = 'smooth';
          lastCpX = x2;
          lastCpY = y2;
          cx = x;
          cy = y;
          lastCmd = cmd;
        }
      } else if (cmd === 'S' || cmd === 's') {
        const rel = cmd === 's';
        while (isNum()) {
          const bx = rel ? cx : 0;
          const by = rel ? cy : 0;
          const hasPrevCubic = lastCmd === 'C' || lastCmd === 'c' || lastCmd === 'S' || lastCmd === 's';
          const x1 = hasPrevCubic ? 2 * cx - lastCpX : cx;
          const y1 = hasPrevCubic ? 2 * cy - lastCpY : cy;
          const x2 = bx + readNum();
          const y2 = by + readNum();
          const x = bx + readNum();
          const y = by + readNum();
          const prev = currentPts[currentPts.length - 1] ?? pushAnchor(cx, cy);
          prev.handleOut = { x: x1 - cx, y: y1 - cy };
          prev.kind = 'smooth';
          const next = pushAnchor(x, y);
          next.handleIn = { x: x2 - x, y: y2 - y };
          next.kind = 'smooth';
          lastCpX = x2;
          lastCpY = y2;
          cx = x;
          cy = y;
          lastCmd = cmd;
        }
      } else if (cmd === 'Q' || cmd === 'q') {
        const rel = cmd === 'q';
        while (isNum()) {
          const bx = rel ? cx : 0;
          const by = rel ? cy : 0;
          const qx = bx + readNum();
          const qy = by + readNum();
          const x = bx + readNum();
          const y = by + readNum();
          // Exact quadratic -> cubic degree elevation
          const c1x = cx + (2 / 3) * (qx - cx);
          const c1y = cy + (2 / 3) * (qy - cy);
          const c2x = x + (2 / 3) * (qx - x);
          const c2y = y + (2 / 3) * (qy - y);
          const prev = currentPts[currentPts.length - 1] ?? pushAnchor(cx, cy);
          prev.handleOut = { x: c1x - cx, y: c1y - cy };
          prev.kind = 'smooth';
          const next = pushAnchor(x, y);
          next.handleIn = { x: c2x - x, y: c2y - y };
          next.kind = 'smooth';
          lastCpX = qx;
          lastCpY = qy;
          cx = x;
          cy = y;
          lastCmd = cmd;
        }
      } else if (cmd === 'T' || cmd === 't') {
        const rel = cmd === 't';
        while (isNum()) {
          const bx = rel ? cx : 0;
          const by = rel ? cy : 0;
          const hasPrevQuad = lastCmd === 'Q' || lastCmd === 'q' || lastCmd === 'T' || lastCmd === 't';
          const qx = hasPrevQuad ? 2 * cx - lastCpX : cx;
          const qy = hasPrevQuad ? 2 * cy - lastCpY : cy;
          const x = bx + readNum();
          const y = by + readNum();
          const c1x = cx + (2 / 3) * (qx - cx);
          const c1y = cy + (2 / 3) * (qy - cy);
          const c2x = x + (2 / 3) * (qx - x);
          const c2y = y + (2 / 3) * (qy - y);
          const prev = currentPts[currentPts.length - 1] ?? pushAnchor(cx, cy);
          prev.handleOut = { x: c1x - cx, y: c1y - cy };
          prev.kind = 'smooth';
          const next = pushAnchor(x, y);
          next.handleIn = { x: c2x - x, y: c2y - y };
          next.kind = 'smooth';
          lastCpX = qx;
          lastCpY = qy;
          cx = x;
          cy = y;
          lastCmd = cmd;
        }
      } else if (cmd === 'Z' || cmd === 'z') {
        cx = sx;
        cy = sy;
        flushSubpath(true);
        lastCmd = cmd;
        cmd = '';
      } else {
        // Skip unsupported command arguments safely without infinite loop
        while (isNum()) i++;
        lastCmd = '';
        cmd = '';
      }
    }

    flushSubpath(false);
  }

  if (subpaths.length === 0) return null;
  return { version: 1, subpaths, fillRule };
}

/**
 * Generates a canonical closed `VectorGeometry` star centered at `(0, 0)` matching
 * Figma's `STAR` primitive (`pointCount` outer tips and `innerRadiusRatio` in [0.1, 0.95]).
 */
export function createStarVectorGeometry(
  width: number,
  height: number,
  pointCount = 5,
  innerRadiusRatio = 0.45,
): VectorGeometry {
  const tips = Math.max(3, Math.min(32, Math.round(pointCount)));
  const ratio = Math.min(0.95, Math.max(0.1, innerRadiusRatio));
  const rx = Math.max(4, width) * 0.5;
  const ry = Math.max(4, height) * 0.5;
  const points: VectorPathPoint[] = [];

  for (let i = 0; i < tips * 2; i++) {
    const isOuter = i % 2 === 0;
    const angle = (i * Math.PI) / tips - Math.PI / 2;
    const rMul = isOuter ? 1 : ratio;
    points.push({
      id: createId('vp'),
      x: Math.round(Math.cos(angle) * rx * rMul * 100) / 100,
      y: Math.round(Math.sin(angle) * ry * rMul * 100) / 100,
      kind: 'corner',
    });
  }

  return {
    version: 1,
    fillRule: 'nonzero',
    subpaths: [{ id: createId('sp'), closed: true, points }],
  };
}
