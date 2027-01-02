import * as THREE from 'three';
import { resolveLayerVectorGeometry } from '@/engine/vector/normalize-vector-geometry';
import { sampleSubpathPolyline } from '@/engine/vector/vector-to-shape';
import { documentToWorld } from '@/engine/webgl/camera-coordinates';
import { transformToEuler } from '@/engine/webgl/TransformEngine';
import type { LayerNode } from '@/model/project-document';

export interface FollowPathSample {
  x: number;
  y: number;
  z: number;
  rotationDeg: number;
}

const GUIDE_TYPES = new Set<LayerNode['type']>(['ellipse', 'rectangle', 'polygon', 'line', 'arrow']);

/** Returns true if the layer can act as a 3D Follow path guide. */
export function isGuideCapableLayer(layer: LayerNode): boolean {
  return GUIDE_TYPES.has(layer.type);
}

/** Recursively finds a guide layer by ID or name within a shot's layer tree. */
export function findGuideLayer(layers: LayerNode[], guideRef: string): LayerNode | null {
  if (!guideRef) return null;
  for (const l of layers) {
    if (l.id === guideRef || l.name === guideRef) return l;
    if (l.children) {
      const hit = findGuideLayer(l.children, guideRef);
      if (hit) return hit;
    }
  }
  return null;
}

/** Collects all guide-capable layers in a shot (excluding an optional layer ID). */
export function listGuideLayers(layers: LayerNode[], excludeLayerId?: string): LayerNode[] {
  const out: LayerNode[] = [];
  const walk = (list: LayerNode[]) => {
    for (const l of list) {
      if (l.id !== excludeLayerId && isGuideCapableLayer(l)) {
        out.push(l);
      }
      if (l.children) walk(l.children);
    }
  };
  walk(layers);
  return out;
}

function wrapUnit(u: number): number {
  const m = u % 1;
  return m < 0 ? m + 1 : m;
}

function buildGuidePolyline(guide: LayerNode): { points: Array<{ x: number; y: number }>; closed: boolean } {
  const w = Math.max(4, guide.transform.width);
  const h = Math.max(4, guide.transform.height);

  const vectorGeom = resolveLayerVectorGeometry(guide);
  if (vectorGeom && vectorGeom.subpaths[0]?.points.length >= 2) {
    const primary = vectorGeom.subpaths[0];
    return {
      points: sampleSubpathPolyline(primary, 32),
      closed: primary.closed,
    };
  }

  if (guide.type === 'polygon') {
    const sides = Math.max(3, Math.round(guide.polygonSides ?? 3));
    const rx = w / 2;
    const ry = h / 2;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry });
    }
    return { points: pts, closed: true };
  }

  if (guide.type === 'line') {
    return {
      points: [
        { x: -w / 2, y: 0 },
        { x: w / 2, y: 0 },
      ],
      closed: false,
    };
  }

  if (guide.type === 'arrow') {
    return {
      points: [
        { x: -w / 2, y: 0 },
        { x: w / 2, y: 0 },
      ],
      closed: false,
    };
  }

  // Rectangle (with optional corner radius approximated along perimeter)
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(hw, hh) * Math.min(1, Math.max(0, guide.cornerRadius / 100));
  if (r < 1) {
    return {
      points: [
        { x: -hw, y: -hh },
        { x: hw, y: -hh },
        { x: hw, y: hh },
        { x: -hw, y: hh },
      ],
      closed: true,
    };
  }

  const pts: Array<{ x: number; y: number }> = [];
  const corners = [
    { cx: hw - r, cy: -hh + r, start: -Math.PI / 2 },
    { cx: hw - r, cy: hh - r, start: 0 },
    { cx: -hw + r, cy: hh - r, start: Math.PI / 2 },
    { cx: -hw + r, cy: -hh + r, start: Math.PI },
  ];
  for (const c of corners) {
    for (let s = 0; s <= 4; s++) {
      const a = c.start + (s / 4) * (Math.PI / 2);
      pts.push({ x: c.cx + Math.cos(a) * r, y: c.cy + Math.sin(a) * r });
    }
  }
  return { points: pts, closed: true };
}

function samplePolyline(
  points: Array<{ x: number; y: number }>,
  closed: boolean,
  uRaw: number,
): { lx: number; ly: number; tx: number; ty: number } {
  if (points.length === 0) return { lx: 0, ly: 0, tx: 1, ty: 0 };
  if (points.length === 1) return { lx: points[0].x, ly: points[0].y, tx: 1, ty: 0 };

  const u = closed ? wrapUnit(uRaw) : Math.max(0, Math.min(1, uRaw));
  const segCount = closed ? points.length : points.length - 1;
  const lengths: number[] = [];
  let totalLen = 0;

  for (let i = 0; i < segCount; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    lengths.push(len);
    totalLen += len;
  }

  if (totalLen <= 1e-5) return { lx: points[0].x, ly: points[0].y, tx: 1, ty: 0 };

  const targetDist = u * totalLen;
  let acc = 0;
  for (let i = 0; i < segCount; i++) {
    const segLen = lengths[i];
    if (acc + segLen >= targetDist || i === segCount - 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const localT = segLen > 1e-5 ? Math.max(0, Math.min(1, (targetDist - acc) / segLen)) : 0;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const norm = Math.max(1e-5, Math.hypot(dx, dy));
      return {
        lx: a.x + dx * localT,
        ly: a.y + dy * localT,
        tx: dx / norm,
        ty: dy / norm,
      };
    }
    acc += segLen;
  }

  return { lx: points[0].x, ly: points[0].y, tx: 1, ty: 0 };
}

/**
 * Samples a 3D guide layer (`Ellipse`, `Motion guide` Pen path, `Rectangle`, etc.)
 * at `progressPct` (supports >100% wrap-around on closed paths) and returns the
 * world/document 3D position and tangent rotation angle.
 */
export function sampleGuidePath3D(guide: LayerNode, progressPct: number): FollowPathSample {
  const u = progressPct / 100;
  let lx = 0;
  let ly = 0;
  let tx = 1;
  let ty = 0;

  if (guide.type === 'ellipse' && !resolveLayerVectorGeometry(guide)) {
    const rx = Math.max(2, guide.transform.width / 2);
    const ry = Math.max(2, guide.transform.height / 2);
    const theta = wrapUnit(u) * Math.PI * 2 - Math.PI / 2;
    lx = Math.cos(theta) * rx;
    ly = Math.sin(theta) * ry;
    const dtx = -Math.sin(theta) * rx;
    const dty = Math.cos(theta) * ry;
    const len = Math.max(1e-5, Math.hypot(dtx, dty));
    tx = dtx / len;
    ty = dty / len;
  } else {
    const poly = buildGuidePolyline(guide);
    const sampled = samplePolyline(poly.points, poly.closed, u);
    lx = sampled.lx;
    ly = sampled.ly;
    tx = sampled.tx;
    ty = sampled.ty;
  }

  // Transform local Y-down point & tangent into 3D world space using the guide's 3D transform
  const gt = guide.transform;
  const s = (gt.scale ?? 100) / 100;
  const euler = transformToEuler(gt);
  const origin = documentToWorld(gt.x, gt.y, gt.z);

  const localPos = new THREE.Vector3(lx * s, -ly * s, 0).applyEuler(euler).add(origin);
  const localTan = new THREE.Vector3(tx, -ty, 0).applyEuler(euler);
  const rotationDeg = THREE.MathUtils.radToDeg(Math.atan2(-localTan.y, localTan.x));

  // Convert Three.js world (Y-up) back to Raylight document (Y-down)
  return {
    x: localPos.x,
    y: -localPos.y,
    z: localPos.z,
    rotationDeg,
  };
}
