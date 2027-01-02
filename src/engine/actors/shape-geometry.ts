import * as THREE from 'three';
import type { LayerType } from '@/model/project-document';

/**
 * Generates exact 2D THREE.Shape or 3D extruded THREE.ExtrudeGeometry for Raylight's
 * 5 shape primitives (`Rectangle`, `Ellipse`, `Polygon` N-gon, `Line`, `Arrow`) and custom `Pen` paths.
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
): THREE.BufferGeometry {
  const w = Math.max(4, width);
  const h = Math.max(4, height);
  const shape = new THREE.Shape();

  if (vectorPoints && vectorPoints.length >= 2) {
    // Custom Pen Path (points in local centered coordinates, Y-down -> Three.js Y-up)
    if (vectorClosed || vectorPoints.length >= 3) {
      shape.moveTo(vectorPoints[0].x, -vectorPoints[0].y);
      for (let i = 1; i < vectorPoints.length; i++) {
        shape.lineTo(vectorPoints[i].x, -vectorPoints[i].y);
      }
      if (vectorClosed) shape.closePath();
    } else {
      // Open 2-point segment ribbon
      const p0 = vectorPoints[0];
      const p1 = vectorPoints[1];
      const dx = p1.x - p0.x;
      const dy = -(p1.y - p0.y);
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = (-dy / len) * 2.5;
      const ny = (dx / len) * 2.5;
      shape.moveTo(p0.x + nx, -p0.y + ny);
      shape.lineTo(p1.x + nx, -p1.y + ny);
      shape.lineTo(p1.x - nx, -p1.y - ny);
      shape.lineTo(p0.x - nx, -p0.y - ny);
      shape.closePath();
    }
  } else if (type === 'ellipse') {
    shape.absellipse(0, 0, w / 2, h / 2, 0, Math.PI * 2, false, 0);
  } else if (type === 'polygon') {
    const sides = Math.max(3, Math.round(polygonSides));
    const rx = w / 2;
    const ry = h / 2;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * rx;
      const y = Math.sin(a) * ry;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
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
    // Rounded Rectangle
    const hw = w / 2;
    const hh = h / 2;
    const r = Math.min(hw, hh) * Math.min(1, Math.max(0, cornerRadiusPct / 100));
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    if (r > 0) shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    if (r > 0) shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    if (r > 0) shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    if (r > 0) shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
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
