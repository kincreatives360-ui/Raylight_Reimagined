import * as THREE from 'three';
import { normalizeLegacyVectorPoints } from '@/engine/vector/normalize-vector-geometry';
import { buildVectorFillGeometry } from '@/engine/vector/vector-to-shape';
import type { LayerType, VectorGeometry } from '@/model/project-document';

/**
 * Generates exact 2D THREE.Shape or 3D extruded THREE.ExtrudeGeometry for Raylight's
 * 5 shape primitives (`Rectangle`, `Ellipse`, `Polygon` N-gon, `Line`, `Arrow`) and custom Bézier vector paths.
 */
export function buildShapeGeometry(
  type: Extract<LayerType, 'rectangle' | 'ellipse' | 'polygon' | 'line' | 'arrow'>,
  width: number,
  height: number,
  cornerRadiusPct: number,
  depth: number,
  polygonSides = 3,
  vectorPoints?: Array<{ x: number; y: number }>,
  vectorClosed = true,
  glassBevel = false,
  cornerRadii?: { tl: number; tr: number; br: number; bl: number },
  vectorGeometry?: VectorGeometry,
): THREE.BufferGeometry {
  // Prefer canonical VectorGeometry (cubic Bézier + multi-subpath holes), falling back to legacy vectorPoints
  if (vectorGeometry && vectorGeometry.subpaths.some((s) => s.points.length >= 2)) {
    return buildVectorFillGeometry(vectorGeometry, depth, glassBevel);
  }
  if (vectorPoints && vectorPoints.length >= 2) {
    return buildVectorFillGeometry(
      normalizeLegacyVectorPoints(vectorPoints, vectorClosed, 'legacy'),
      depth,
      glassBevel,
    );
  }

  const w = Math.max(4, width);
  const h = Math.max(4, height);
  const shape = new THREE.Shape();

  if (type === 'ellipse') {
    shape.absellipse(0, 0, w / 2, h / 2, 0, Math.PI * 2, false, 0);
  } else if (type === 'polygon') {
    const sides = Math.max(3, Math.round(polygonSides));
    const rx = w / 2;
    const ry = h / 2;
    const verts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 2;
      verts.push({ x: Math.cos(a) * rx, y: Math.sin(a) * ry });
    }
    const roundFrac = Math.min(1, Math.max(0, cornerRadiusPct / 100)) * 0.45;
    if (roundFrac <= 1e-4) {
      verts.forEach((v, i) => {
        if (i === 0) shape.moveTo(v.x, v.y);
        else shape.lineTo(v.x, v.y);
      });
      shape.closePath();
    } else {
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
        if (i === 0) shape.moveTo(pIn.x, pIn.y);
        else shape.lineTo(pIn.x, pIn.y);
        shape.quadraticCurveTo(curr.x, curr.y, pOut.x, pOut.y);
      }
      shape.closePath();
    }
  } else if (type === 'line') {
    const thick = Math.max(3, Math.min(h, 8));
    shape.moveTo(-w / 2, -thick / 2);
    shape.lineTo(w / 2, -thick / 2);
    shape.lineTo(w / 2, thick / 2);
    shape.lineTo(-w / 2, thick / 2);
    shape.closePath();
  } else if (type === 'arrow') {
    const shaftH = Math.max(3, h * 0.28);
    const headW = Math.min(w * 0.35, Math.max(12, h * 0.85));
    shape.moveTo(-w / 2, -shaftH / 2);
    shape.lineTo(w / 2 - headW, -shaftH / 2);
    shape.lineTo(w / 2 - headW, -h / 2);
    shape.lineTo(w / 2, 0);
    shape.lineTo(w / 2 - headW, h / 2);
    shape.lineTo(w / 2 - headW, shaftH / 2);
    shape.lineTo(-w / 2, shaftH / 2);
    shape.closePath();
  } else {
    // Rounded Rectangle (supports uniform cornerRadiusPct or per-corner tl/tr/br/bl)
    const hw = w / 2;
    const hh = h / 2;
    const maxR = Math.min(hw, hh);
    const pct = (v: number) => maxR * Math.min(1, Math.max(0, v / 100));
    // Three.js Shape is Y-up: +hh is visual top, -hh is visual bottom
    const rTL = cornerRadii ? pct(cornerRadii.tl) : pct(cornerRadiusPct);
    const rTR = cornerRadii ? pct(cornerRadii.tr) : pct(cornerRadiusPct);
    const rBR = cornerRadii ? pct(cornerRadii.br) : pct(cornerRadiusPct);
    const rBL = cornerRadii ? pct(cornerRadii.bl) : pct(cornerRadiusPct);

    shape.moveTo(-hw + rBL, -hh);
    shape.lineTo(hw - rBR, -hh);
    if (rBR > 0) shape.quadraticCurveTo(hw, -hh, hw, -hh + rBR);
    shape.lineTo(hw, hh - rTR);
    if (rTR > 0) shape.quadraticCurveTo(hw, hh, hw - rTR, hh);
    shape.lineTo(-hw + rTL, hh);
    if (rTL > 0) shape.quadraticCurveTo(-hw, hh, -hw, hh - rTL);
    shape.lineTo(-hw, -hh + rBL);
    if (rBL > 0) shape.quadraticCurveTo(-hw, -hh, -hw + rBL, -hh);
  }

  let geom: THREE.BufferGeometry;
  if (depth > 0.5) {
    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: glassBevel ? Math.min(14, Math.max(4, depth * 0.28)) : Math.min(4, depth * 0.15),
      bevelSize: glassBevel ? Math.min(12, Math.max(3, depth * 0.22)) : Math.min(3, depth * 0.12),
      bevelSegments: glassBevel ? 6 : 3,
      curveSegments: 24,
    });
    extrude.translate(0, 0, -depth / 2);
    extrude.computeVertexNormals();
    geom = extrude;
  } else {
    geom = new THREE.ShapeGeometry(shape, 24);
  }

  // Normalize UVs to [0, 1] so per-layer alphaMap masks and textures align cleanly
  geom.computeBoundingBox();
  const bb = geom.boundingBox;
  const uv = geom.attributes.uv;
  const pos = geom.attributes.position;
  if (bb && uv && pos) {
    const spanX = Math.max(0.001, bb.max.x - bb.min.x);
    const spanY = Math.max(0.001, bb.max.y - bb.min.y);
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) - bb.min.x) / spanX, (pos.getY(i) - bb.min.y) / spanY);
    }
    uv.needsUpdate = true;
  }
  return geom;
}
