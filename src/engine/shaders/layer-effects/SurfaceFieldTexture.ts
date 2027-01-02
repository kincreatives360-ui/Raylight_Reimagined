import * as THREE from 'three';

const INF = 1e9;

/**
 * 1D squared Euclidean Distance Transform (Felzenszwalb & Huttenlocher, O(n)).
 */
function edt1d(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;

  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    d[q] = dx * dx + f[v[k]];
  }
}

function runEdt2D(grid: Float32Array, w: number, h: number): void {
  const maxLine = Math.max(w, h);
  const f = new Float32Array(maxLine);
  const d = new Float32Array(maxLine);
  const v = new Int32Array(maxLine);
  const z = new Float32Array(maxLine + 1);

  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }

  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) f[x] = grid[rowOff + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) {
      grid[rowOff + x] = Math.sqrt(d[x]);
    }
  }
}

/**
 * Computes a packed RGBA distance-field + gradient normal DataTexture from a rasterized
 * glyph/shape canvas alpha channel:
 * - R: normalized interior dome height (0 at outer edge -> 255 at interior ridge)
 * - G: smooth exterior Euclidean distance falloff (255 at glyph edge -> 0 far outside)
 * - B: signed X normal (128 + 127 * nx)
 * - A: signed Y normal (128 + 127 * ny)
 *
 * Uses exact sub-pixel UV placement so `tFieldMap` aligns 1:1 with `tMap` even when `padPx > 0`.
 */
export function createSurfaceFieldTexture(
  sourceCanvas: HTMLCanvasElement | null,
  maxDim = 256,
  padPx = 0,
): THREE.DataTexture | null {
  if (!sourceCanvas || sourceCanvas.width <= 0 || sourceCanvas.height <= 0) return null;
  if (typeof document === 'undefined') return null;

  const totalSrcW = sourceCanvas.width + padPx * 2;
  const totalSrcH = sourceCanvas.height + padPx * 2;
  const scale = Math.min(1, maxDim / Math.max(totalSrcW, totalSrcH));
  const w = Math.max(8, Math.round(totalSrcW * scale));
  const h = Math.max(8, Math.round(totalSrcH * scale));

  // Exact sub-pixel placement matching shader UV remap: (vUv * totalSize - pad) / shapeSize
  const padF_X = w * (padPx / totalSrcW);
  const padF_Y = h * (padPx / totalSrcH);
  const drawF_W = w * (sourceCanvas.width / totalSrcW);
  const drawF_H = h * (sourceCanvas.height / totalSrcH);

  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(sourceCanvas, padF_X, padF_Y, drawF_W, drawF_H);
  const pixels = ctx.getImageData(0, 0, w, h).data;

  const total = w * h;
  const gridIn = new Float32Array(total);
  const gridOut = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const a = pixels[i * 4 + 3];
    const inside = a >= 96;
    gridIn[i] = inside ? INF : 0;
    gridOut[i] = inside ? 0 : INF;
  }

  runEdt2D(gridIn, w, h);
  if (padPx > 0) {
    runEdt2D(gridOut, w, h);
  }

  let maxDist = 1;
  for (let i = 0; i < total; i++) {
    if (gridIn[i] > maxDist) maxDist = gridIn[i];
  }

  const normMax = Math.max(2, Math.min(maxDist, Math.min(drawF_W, drawF_H) * 0.28));
  const height = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const t = Math.min(1, gridIn[i] / normMax);
    const inv = 1 - t;
    height[i] = Math.sqrt(Math.max(0, 1 - inv * inv));
  }

  const outerFalloffScale = Math.max(3, Math.max(padF_X, padF_Y) * 0.45);
  const rgba = new Uint8Array(total * 4);
  for (let y = 0; y < h; y++) {
    const dstY = h - 1 - y;
    for (let x = 0; x < w; x++) {
      const srcIdx = y * w + x;
      const dstIdx = (dstY * w + x) * 4;

      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(w - 1, x + 1);
      const y0 = Math.max(0, y - 1);
      const y1 = Math.min(h - 1, y + 1);

      const gx = (height[y * w + x1] - height[y * w + x0]) * 0.5;
      const gy = (height[y0 * w + x] - height[y1 * w + x]) * 0.5;
      const nx = Math.max(-1, Math.min(1, -gx * 2.8));
      const ny = Math.max(-1, Math.min(1, -gy * 2.8));

      const outFalloff = padPx > 0 ? Math.exp(-gridOut[srcIdx] / outerFalloffScale) : 0;

      rgba[dstIdx] = Math.round(height[srcIdx] * 255);
      rgba[dstIdx + 1] = Math.round(outFalloff * 255);
      rgba[dstIdx + 2] = Math.round(128 + nx * 127);
      rgba[dstIdx + 3] = Math.round(128 + ny * 127);
    }
  }

  const tex = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData.ownedByScene = true;
  tex.needsUpdate = true;
  return tex;
}
