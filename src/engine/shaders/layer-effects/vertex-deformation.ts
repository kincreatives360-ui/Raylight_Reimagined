import * as THREE from 'three';
import type { LayerNode } from '@/model/project-document';

/**
 * Applies Warp (Bulge/Ripple/Bend/Curl) or Fabric cloth vertex displacement to a 2D mesh.
 */
export function applyVertexDeformation(
  mesh: THREE.Mesh,
  layer: LayerNode,
  quadW: number,
  quadH: number,
  contentW: number,
  contentH: number,
  timeSec: number,
): void {
  const warpFx = layer.layerEffects.find((fx) => fx.effectId === 'Warp' && fx.visible);
  const fabricFx = layer.layerEffects.find((fx) => fx.effectId === 'Fabric' && fx.visible);
  if (!warpFx && !fabricFx) return;

  // Replace simple 1x1 plane with subdivided 24x24 grid for smooth vertex deformation
  mesh.geometry.dispose();
  const geom = new THREE.PlaneGeometry(quadW, quadH, 24, 24);
  const pos = geom.attributes.position;
  const halfW = Math.max(1, contentW * 0.5);
  const halfH = Math.max(1, contentH * 0.5);

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const nx = x / halfW;
    const ny = y / halfH;

    if (warpFx) {
      const mode = String(warpFx.params.mode ?? 'Bulge');
      const force = Number(warpFx.params.amount ?? 50) / 100;
      const size = Math.max(0.1, Number(warpFx.params.size ?? 39) / 50);
      const r = Math.hypot(nx, ny);
      if (mode === 'Bulge') {
        const lift = Math.exp(-(r * r) / (size * size)) * force * Math.min(contentW, contentH) * 0.22;
        z += lift;
      } else if (mode === 'Ripple') {
        z += Math.sin(r * 10.0 / size - timeSec * 2.5) * force * 24;
      } else if (mode === 'Bend') {
        z += nx * nx * force * 65;
      } else {
        // Curl
        const angle = nx * force * 1.1;
        z += Math.sin(angle) * halfW * 0.35;
      }
    }

    if (fabricFx) {
      const folds = Number(fabricFx.params.folds ?? 6);
      const depth = Number(fabricFx.params.depth ?? 30) / 100;
      const wind = Number(fabricFx.params.wind ?? 25) / 100;
      const speed = Number(fabricFx.params.speed ?? 1);
      const wave =
        Math.sin(nx * folds + timeSec * speed * 2.2) * Math.cos(ny * folds * 0.6 + timeSec * speed) *
        (depth * 28 + wind * 18);
      z += wave;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  mesh.geometry = geom;
}

/**
 * Shared Per-Layer Effects applier for ShapeActor, MediaActor, and TextActor.
 * Implements all 15 Raylight per-layer effects cleanly with zero bounding-box blur edges.
 */
