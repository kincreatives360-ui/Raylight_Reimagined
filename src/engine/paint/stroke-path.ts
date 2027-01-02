import * as THREE from 'three';
import { createStrokeMesh } from '@/engine/webgl/StrokeRenderer';
import { resolveLayerStrokes } from '@/engine/paint/paint-model';
import type { Vec2 } from '@/engine/vector/vector-bounds';
import { sampleSubpathPolyline } from '@/engine/vector/vector-to-shape';
import type { LayerNode, StrokeCap, StrokeConfig, StrokePaint, VectorGeometry } from '@/model/project-document';

function dedupePolyline(pts: Vec2[], closed: boolean): Vec2[] {
  const out: Vec2[] = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-4) {
      out.push(p);
    }
  }
  if (closed && out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-4) {
      out.pop();
    }
  }
  return out;
}

export function splitPolylineIntoDashes(pts: Vec2[], closed: boolean, dashArray: readonly number[]): Vec2[][] {
  const clean = dashArray.filter((d) => Number.isFinite(d) && d > 0);
  if (clean.length === 0 || pts.length < 2) return [pts];
  // Per SVG/Canvas spec, odd-length dash arrays repeat to form even dash/gap pairs
  const pattern = clean.length % 2 === 1 ? [...clean, ...clean] : clean;

  const source = closed ? [...pts, pts[0]] : pts;
  const result: Vec2[][] = [];
  let patIdx = 0;
  let drawing = true;
  let remaining = pattern[0];
  let current: Vec2[] = [source[0]];

  const advancePattern = (anchor: Vec2) => {
    if (drawing && current.length >= 2) result.push(current);
    patIdx = (patIdx + 1) % pattern.length;
    drawing = patIdx % 2 === 0;
    remaining = pattern[patIdx];
    current = drawing ? [anchor] : [];
  };

  for (let i = 0; i < source.length - 1; i++) {
    let a = source[i];
    const b = source[i + 1];
    let segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1e-6) continue;

    while (segLen > 1e-6) {
      if (segLen <= remaining) {
        if (drawing) current.push(b);
        remaining -= segLen;
        segLen = 0;
        if (remaining <= 1e-6) {
          advancePattern(b);
        }
      } else {
        const frac = remaining / segLen;
        const mid: Vec2 = { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac };
        if (drawing) current.push(mid);
        advancePattern(mid);
        a = mid;
        segLen = Math.hypot(b.x - a.x, b.y - a.y);
      }
    }
  }
  if (drawing && current.length >= 2) result.push(current);
  return result;
}

function signedAreaYUp(pts: readonly Vec2[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area * 0.5;
}

function pushTri(positions: number[], a: Vec2, b: Vec2, c: Vec2): void {
  positions.push(a.x, a.y, 0, b.x, b.y, 0, c.x, c.y, 0);
}

function pushQuad(positions: number[], a: Vec2, b: Vec2, c: Vec2, d: Vec2): void {
  pushTri(positions, a, b, c);
  pushTri(positions, a, c, d);
}

function pushRoundFan(positions: number[], center: Vec2, pStart: Vec2, pEnd: Vec2, radius: number): void {
  let a0 = Math.atan2(pStart.y - center.y, pStart.x - center.x);
  let a1 = Math.atan2(pEnd.y - center.y, pEnd.x - center.x);
  let diff = a1 - a0;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steps = Math.max(2, Math.min(12, Math.ceil(Math.abs(diff) / (Math.PI / 8))));
  let prev = pStart;
  for (let i = 1; i <= steps; i++) {
    const ang = a0 + (diff * i) / steps;
    const next: Vec2 = { x: center.x + Math.cos(ang) * radius, y: center.y + Math.sin(ang) * radius };
    pushTri(positions, center, prev, next);
    prev = next;
  }
}

function pushRoundCap(positions: number[], center: Vec2, dir: Vec2, radius: number): void {
  const baseAng = Math.atan2(dir.y, dir.x);
  const steps = 8;
  let prev: Vec2 = {
    x: center.x + Math.cos(baseAng - Math.PI / 2) * radius,
    y: center.y + Math.sin(baseAng - Math.PI / 2) * radius,
  };
  for (let i = 1; i <= steps; i++) {
    const ang = baseAng - Math.PI / 2 + (Math.PI * i) / steps;
    const next: Vec2 = { x: center.x + Math.cos(ang) * radius, y: center.y + Math.sin(ang) * radius };
    pushTri(positions, center, prev, next);
    prev = next;
  }
}

function pushSquareCap(positions: number[], center: Vec2, dir: Vec2, halfWidth: number): void {
  const norm: Vec2 = { x: -dir.y, y: dir.x };
  const a: Vec2 = { x: center.x + norm.x * halfWidth, y: center.y + norm.y * halfWidth };
  const b: Vec2 = { x: center.x - norm.x * halfWidth, y: center.y - norm.y * halfWidth };
  const c: Vec2 = { x: b.x + dir.x * halfWidth, y: b.y + dir.y * halfWidth };
  const d: Vec2 = { x: a.x + dir.x * halfWidth, y: a.y + dir.y * halfWidth };
  pushQuad(positions, a, b, c, d);
}

function appendStrokeRibbon(
  positions: number[],
  rawPts: Vec2[],
  closed: boolean,
  width: number,
  alignment: StrokeConfig['alignment'],
  join: StrokeConfig['join'],
  cap: StrokeCap = 'round',
  miterLimitRatio = 4,
): void {
  const pts = dedupePolyline(rawPts, closed);
  const n = pts.length;
  if (n < 2) return;

  // Offset center-line for Inside / Outside alignment on closed loops
  let leftOff = width * 0.5;
  let rightOff = width * 0.5;
  if (closed && n >= 3 && alignment !== 'Center') {
    const ccw = signedAreaYUp(pts) >= 0;
    // Left normal (-dy, dx) points inward for CCW loops and outward for CW loops
    const wantInward = alignment === 'Inside';
    if (ccw === wantInward) {
      leftOff = width;
      rightOff = 0;
    } else {
      leftOff = 0;
      rightOff = width;
    }
  }

  const segCount = closed ? n : n - 1;
  const segDirs: Vec2[] = [];
  const segNormals: Vec2[] = [];

  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.max(1e-6, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;
    segDirs.push({ x: ux, y: uy });
    segNormals.push({ x: -uy, y: ux });
  }

  // Emit segment quads
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const norm = segNormals[i];
    const aL: Vec2 = { x: a.x + norm.x * leftOff, y: a.y + norm.y * leftOff };
    const aR: Vec2 = { x: a.x - norm.x * rightOff, y: a.y - norm.y * rightOff };
    const bL: Vec2 = { x: b.x + norm.x * leftOff, y: b.y + norm.y * leftOff };
    const bR: Vec2 = { x: b.x - norm.x * rightOff, y: b.y - norm.y * rightOff };
    pushQuad(positions, aL, aR, bR, bL);
  }

  // Emit joins between adjacent segments
  const joinStart = closed ? 0 : 1;
  const joinEnd = closed ? n : n - 1;
  const miterLimit = width * Math.max(1, miterLimitRatio) * 0.5;

  for (let j = joinStart; j < joinEnd; j++) {
    const prevIdx = (j - 1 + segCount) % segCount;
    const nextIdx = j % segCount;
    const p = pts[j];
    const n0 = segNormals[prevIdx];
    const n1 = segNormals[nextIdx];
    const cross = segDirs[prevIdx].x * segDirs[nextIdx].y - segDirs[prevIdx].y * segDirs[nextIdx].x;
    if (Math.abs(cross) < 1e-4) continue;

    // Outer corner side depends on turn direction
    const useLeft = cross < 0;
    const off = useLeft ? leftOff : rightOff;
    if (off <= 1e-4) continue;
    const sign = useLeft ? 1 : -1;
    const e0: Vec2 = { x: p.x + n0.x * off * sign, y: p.y + n0.y * off * sign };
    const e1: Vec2 = { x: p.x + n1.x * off * sign, y: p.y + n1.y * off * sign };

    if (join === 'Round') {
      pushRoundFan(positions, p, e0, e1, off);
    } else if (join === 'Miter') {
      const mx = n0.x + n1.x;
      const my = n0.y + n1.y;
      const mLen = Math.hypot(mx, my);
      if (mLen > 1e-4) {
        const ux = mx / mLen;
        const uy = my / mLen;
        const denom = Math.max(0.25, ux * n0.x + uy * n0.y);
        const dist = Math.min(miterLimit, off / denom);
        const tip: Vec2 = { x: p.x + ux * dist * sign, y: p.y + uy * dist * sign };
        pushTri(positions, p, e0, tip);
        pushTri(positions, p, tip, e1);
      } else {
        pushTri(positions, p, e0, e1);
      }
    } else {
      // Bevel
      pushTri(positions, p, e0, e1);
    }
  }

  // Caps on open paths (`butt` = flush, `round` = semicircular fan, `square` = half-width extension)
  if (!closed && leftOff === rightOff) {
    const firstDir = segDirs[0];
    const lastDir = segDirs[segDirs.length - 1];
    if (cap === 'round') {
      pushRoundCap(positions, pts[0], { x: -firstDir.x, y: -firstDir.y }, leftOff);
      pushRoundCap(positions, pts[n - 1], lastDir, leftOff);
    } else if (cap === 'square') {
      pushSquareCap(positions, pts[0], { x: -firstDir.x, y: -firstDir.y }, leftOff);
      pushSquareCap(positions, pts[n - 1], lastDir, leftOff);
    }
  }
}

/**
 * Builds a triangulated Three.js stroke ribbon mesh for arbitrary curved/open/closed `VectorGeometry`.
 * Supports Solid & custom Dash arrays, Inside/Center/Outside alignment, Butt/Round/Square caps, and Round/Miter/Bevel joins.
 */
export function createVectorPathStrokeMesh(
  geom: VectorGeometry,
  stroke: StrokeConfig | StrokePaint,
  layerOpacityPct = 100,
): THREE.Mesh | null {
  if (!stroke.enabled || stroke.width <= 0 || stroke.opacity <= 0) return null;

  const positions: number[] = [];
  const sw = Math.max(0.5, stroke.width);
  const cap: StrokeCap = stroke.cap ?? (stroke.join === 'Round' ? 'round' : 'butt');
  const miterLimit = stroke.miterLimit ?? 4;
  const customDash = Array.isArray(stroke.dash) ? stroke.dash.filter((d) => Number.isFinite(d) && d > 0) : [];
  const isDashed = stroke.style === 'Dashed';
  const dashPattern = customDash.length > 0 ? customDash : [Math.max(4, sw * 3.5), Math.max(3, sw * 2.5)];

  for (const sub of geom.subpaths) {
    if (sub.points.length < 2) continue;
    const sampledDoc = sampleSubpathPolyline(sub, 24);
    const sampledYUp = sampledDoc.map((p) => ({ x: p.x, y: -p.y }));

    if (isDashed) {
      const dashes = splitPolylineIntoDashes(sampledYUp, sub.closed, dashPattern);
      for (const dash of dashes) {
        appendStrokeRibbon(positions, dash, false, sw, 'Center', stroke.join, cap, miterLimit);
      }
    } else {
      appendStrokeRibbon(positions, sampledYUp, sub.closed, sw, stroke.alignment, stroke.join, cap, miterLimit);
    }
  }

  if (positions.length === 0) return null;

  const bufferGeom = new THREE.BufferGeometry();
  bufferGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  bufferGeom.computeVertexNormals();

  const opacity = Math.min(1, Math.max(0, (stroke.opacity / 100) * (layerOpacityPct / 100)));
  const colorHex =
    'type' in stroke && stroke.type !== 'solid' && stroke.stops && stroke.stops.length > 0
      ? stroke.stops[0].color
      : stroke.color;
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(`#${colorHex.replace(/^#/, '')}`),
    transparent: opacity < 0.999,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(bufferGeom, material);
  mesh.position.z = 0.5;
  return mesh;
}

/**
 * Builds an exact contour `VectorGeometry` (in document Y-down coordinates) for non-rectangular
 * shape primitives (`ellipse`, `polygon`, `line`, `arrow`) so their strokes follow the true
 * shape silhouette and transform cleanly through 3D space rather than using a square SDF box.
 */
function buildPrimitiveStrokeContour(layer: LayerNode): {
  subpaths: Array<{ ptsYUp: Vec2[]; closed: boolean }>;
} | null {
  const w = Math.max(4, layer.transform.width);
  const h = Math.max(2, layer.transform.height);

  if (layer.type === 'ellipse') {
    const rx = w * 0.5;
    const ry = h * 0.5;
    const segs = 64;
    const ptsYUp: Vec2[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      ptsYUp.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry });
    }
    return { subpaths: [{ ptsYUp, closed: true }] };
  }

  if (layer.type === 'polygon') {
    const sides = Math.max(3, Math.round(layer.polygonSides ?? 3));
    const rx = w * 0.5;
    const ry = h * 0.5;
    const verts: Vec2[] = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 2;
      verts.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry });
    }
    const roundFrac = Math.min(1, Math.max(0, layer.cornerRadius / 100)) * 0.45;
    if (roundFrac <= 1e-4) {
      return { subpaths: [{ ptsYUp: verts, closed: true }] };
    }
    const ptsYUp: Vec2[] = [];
    const curveSteps = 6;
    for (let i = 0; i < sides; i++) {
      const prev = verts[(i - 1 + sides) % sides];
      const curr = verts[i];
      const next = verts[(i + 1) % sides];
      const pIn = {
        x: curr.x + (prev.x - curr.x) * roundFrac,
        y: curr.y + (prev.y - curr.y) * roundFrac,
      };
      const pOut = {
        x: curr.x + (next.x - curr.x) * roundFrac,
        y: curr.y + (next.y - curr.y) * roundFrac,
      };
      for (let s = 0; s <= curveSteps; s++) {
        const u = s / curveSteps;
        const inv = 1 - u;
        ptsYUp.push({
          x: inv * inv * pIn.x + 2 * inv * u * curr.x + u * u * pOut.x,
          y: inv * inv * pIn.y + 2 * inv * u * curr.y + u * u * pOut.y,
        });
      }
    }
    return { subpaths: [{ ptsYUp, closed: true }] };
  }

  if (layer.type === 'line') {
    return {
      subpaths: [
        {
          ptsYUp: [
            { x: -w * 0.5, y: 0 },
            { x: w * 0.5, y: 0 },
          ],
          closed: false,
        },
      ],
    };
  }

  if (layer.type === 'arrow') {
    const headLen = Math.min(w * 0.35, Math.max(10, h * 0.9));
    const headHalfH = Math.max(5, h * 0.5);
    return {
      subpaths: [
        {
          ptsYUp: [
            { x: -w * 0.5, y: 0 },
            { x: w * 0.5, y: 0 },
          ],
          closed: false,
        },
        {
          ptsYUp: [
            { x: w * 0.5 - headLen, y: headHalfH },
            { x: w * 0.5, y: 0 },
            { x: w * 0.5 - headLen, y: -headHalfH },
          ],
          closed: false,
        },
      ],
    };
  }

  return null;
}

function createContourStrokeMesh(
  subpaths: Array<{ ptsYUp: Vec2[]; closed: boolean }>,
  stroke: StrokeConfig | StrokePaint,
  layerOpacityPct = 100,
): THREE.Mesh | null {
  if (!stroke.enabled || stroke.width <= 0 || stroke.opacity <= 0) return null;

  const positions: number[] = [];
  const sw = Math.max(0.5, stroke.width);
  const cap: StrokeCap = stroke.cap ?? (stroke.join === 'Round' ? 'round' : 'butt');
  const miterLimit = stroke.miterLimit ?? 4;
  const customDash = Array.isArray(stroke.dash) ? stroke.dash.filter((d) => Number.isFinite(d) && d > 0) : [];
  const isDashed = stroke.style === 'Dashed';
  const dashPattern = customDash.length > 0 ? customDash : [Math.max(4, sw * 3.5), Math.max(3, sw * 2.5)];

  for (const sub of subpaths) {
    if (sub.ptsYUp.length < 2) continue;
    if (isDashed) {
      const dashes = splitPolylineIntoDashes(sub.ptsYUp, sub.closed, dashPattern);
      for (const dash of dashes) {
        appendStrokeRibbon(positions, dash, false, sw, 'Center', stroke.join, cap, miterLimit);
      }
    } else {
      appendStrokeRibbon(positions, sub.ptsYUp, sub.closed, sw, stroke.alignment, stroke.join, cap, miterLimit);
    }
  }

  if (positions.length === 0) return null;

  const bufferGeom = new THREE.BufferGeometry();
  bufferGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  bufferGeom.computeVertexNormals();

  const opacity = Math.min(1, Math.max(0, (stroke.opacity / 100) * (layerOpacityPct / 100)));
  const colorHex =
    'type' in stroke && stroke.type !== 'solid' && stroke.stops && stroke.stops.length > 0
      ? stroke.stops[0].color
      : stroke.color;
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(`#${colorHex.replace(/^#/, '')}`),
    transparent: opacity < 0.999,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(bufferGeom, material);
  mesh.position.z = 0.5;
  return mesh;
}

/**
 * Builds all enabled stroke meshes in paint-stack order for a layer (supporting multi-stroke stacks,
 * custom dash arrays, per-side borders on rectangular SDF strokes, shape-matched contours for
 * Ellipse/Polygon/Line/Arrow, and curved Bézier path strokes).
 */
export function createMultiStrokeMeshes(
  layer: LayerNode,
  vectorGeom: VectorGeometry | null,
): THREE.Mesh[] {
  const strokes = resolveLayerStrokes(layer);
  const meshes: THREE.Mesh[] = [];
  const primitiveContour = !vectorGeom ? buildPrimitiveStrokeContour(layer) : null;
  const depth = layer.transform.depth;
  const bevelZ = depth > 0.5 ? Math.min(4, depth * 0.15) : 0;
  const frontFaceZ = depth > 0.5 ? depth * 0.5 + bevelZ : 0;

  for (let i = 0; i < strokes.length; i++) {
    const sp = strokes[i];
    if (!sp.enabled || sp.width <= 0 || sp.opacity <= 0) continue;

    let mesh: THREE.Mesh | null;
    if (vectorGeom) {
      mesh = createVectorPathStrokeMesh(vectorGeom, sp, layer.opacity);
    } else if (primitiveContour) {
      mesh = createContourStrokeMesh(primitiveContour.subpaths, sp, layer.opacity);
    } else {
      const dashLen = sp.style === 'Dashed' ? (sp.dash[0] ?? Math.max(4, sp.width * 3.5)) : 0;
      const dashGap = sp.style === 'Dashed' ? (sp.dash[1] ?? sp.dash[0] ?? Math.max(3, sp.width * 2.5)) : 0;
      const colorHex =
        sp.type !== 'solid' && sp.stops && sp.stops.length > 0 ? sp.stops[0].color : sp.color;
      const sdfStroke: StrokeConfig & {
        dashLength?: number;
        dashGap?: number;
      } = {
        enabled: true,
        color: colorHex,
        opacity: sp.opacity * (layer.opacity / 100),
        alignment: sp.alignment,
        width: sp.width,
        style: sp.style,
        join: sp.join,
        dashLength: dashLen,
        dashGap,
        sides: sp.sides,
      };
      mesh = createStrokeMesh(layer.transform.width, layer.transform.height, layer.cornerRadius, sdfStroke);
    }

    if (mesh) {
      mesh.position.z = frontFaceZ + 0.5 + i * 0.05;
      mesh.userData.layerId = layer.id;
      mesh.userData.isStrokeMesh = true;
      meshes.push(mesh);
    }
  }

  return meshes;
}
