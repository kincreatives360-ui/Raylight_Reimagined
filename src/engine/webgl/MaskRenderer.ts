import * as THREE from 'three';
import type { MaskConfig } from '@/model/project-document';

/**
 * Generates an alphaMap texture for Raylight's per-layer Mask
 * (Rectangle / Ellipse / Invert / Feather px / Opacity % / Grow px).
 */
export function createLayerMaskTexture(
  width: number,
  height: number,
  mask: MaskConfig,
): THREE.CanvasTexture | null {
  if (!mask.enabled || !mask.visible) return null;
  if (typeof document === 'undefined') return null;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bgVal = mask.invert ? 255 : 0;
  const fgVal = mask.invert ? 0 : Math.round((mask.opacity / 100) * 255);

  ctx.fillStyle = `rgb(${bgVal},${bgVal},${bgVal})`;
  ctx.fillRect(0, 0, size, size);

  const growFrac = mask.grow / Math.max(1, Math.min(width, height));
  const pad = Math.max(0, Math.min(size * 0.48, -growFrac * size));
  const featherPx = Math.max(0, (mask.feather / Math.max(1, Math.min(width, height))) * size);
  if (featherPx > 0) {
    ctx.filter = `blur(${featherPx}px)`;
  }

  ctx.fillStyle = `rgb(${fgVal},${fgVal},${fgVal})`;
  ctx.beginPath();
  if (mask.shape === 'ellipse') {
    ctx.ellipse(size / 2, size / 2, Math.max(2, size / 2 - pad), Math.max(2, size / 2 - pad), 0, 0, Math.PI * 2);
  } else {
    ctx.rect(pad, pad, Math.max(4, size - pad * 2), Math.max(4, size - pad * 2));
  }
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.userData.ownedByScene = true;
  texture.needsUpdate = true;
  return texture;
}
