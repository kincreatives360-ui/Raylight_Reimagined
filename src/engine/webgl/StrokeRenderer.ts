import * as THREE from 'three';
import type { StrokeConfig } from '@/model/project-document';

/**
 * Builds a 3D stroke ring mesh around a rectangular layer matching Raylight's
 * Inside / Center / Outside alignment, width, color, and opacity.
 */
export function createStrokeMesh(
  width: number,
  height: number,
  cornerRadiusPct: number,
  stroke: StrokeConfig,
): THREE.Mesh | null {
  if (!stroke.enabled || stroke.width <= 0 || stroke.opacity <= 0) return null;

  const sw = stroke.width;
  const expand = stroke.alignment === 'Outside' ? sw : stroke.alignment === 'Center' ? sw / 2 : 0;
  const outerW = width + expand * 2;
  const outerH = height + expand * 2;
  const innerW = Math.max(1, outerW - sw * 2);
  const innerH = Math.max(1, outerH - sw * 2);

  const outerR = Math.min(outerW, outerH) * 0.5 * Math.min(1, cornerRadiusPct / 100);
  const innerR = Math.max(0, outerR - sw);

  const shape = buildRoundedRectPath(outerW, outerH, outerR);
  const hole = buildRoundedRectPath(innerW, innerH, innerR);
  shape.holes.push(hole);

  const geom = new THREE.ShapeGeometry(shape, 16);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(`#${stroke.color.replace(/^#/, '')}`),
    transparent: stroke.opacity < 100,
    opacity: stroke.opacity / 100,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.z = 0.5;
  return mesh;
}

function buildRoundedRectPath(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  if (cr > 0) s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  if (cr > 0) s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  if (cr > 0) s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  if (cr > 0) s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}
