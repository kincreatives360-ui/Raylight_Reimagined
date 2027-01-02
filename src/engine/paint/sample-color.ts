import type * as THREE from 'three';
import { rgbToHex } from '@/lib/color-utils';

export type EyedropperSampleSize = 1 | 3 | 5;

export interface SampledRgb {
  r: number;
  g: number;
  b: number;
  hex: string;
}

/**
 * Pure RGBA pixel kernel averaging helper (1x1, 3x3, or 5x5) with edge clamping.
 * Operates on any tightly packed RGBA byte buffer (row-major, 4 bytes per pixel).
 */
export function averageRgbaKernel(
  pixels: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  sampleSize: EyedropperSampleSize = 1,
): SampledRgb {
  if (width <= 0 || height <= 0 || pixels.length < width * height * 4) {
    return { r: 0, g: 0, b: 0, hex: '000000' };
  }
  const radius = sampleSize === 5 ? 2 : sampleSize === 3 ? 1 : 0;
  const centerX = Math.max(0, Math.min(width - 1, Math.floor(cx)));
  const centerY = Math.max(0, Math.min(height - 1, Math.floor(cy)));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let dy = -radius; dy <= radius; dy++) {
    const y = Math.max(0, Math.min(height - 1, centerY + dy));
    for (let dx = -radius; dx <= radius; dx++) {
      const x = Math.max(0, Math.min(width - 1, centerX + dx));
      const idx = (y * width + x) * 4;
      sumR += pixels[idx] ?? 0;
      sumG += pixels[idx + 1] ?? 0;
      sumB += pixels[idx + 2] ?? 0;
      count++;
    }
  }

  const r = count > 0 ? Math.round(sumR / count) : 0;
  const g = count > 0 ? Math.round(sumG / count) : 0;
  const b = count > 0 ? Math.round(sumB / count) : 0;
  return { r, g, b, hex: rgbToHex({ r, g, b }) };
}

/**
 * One-shot bounded pixel readback from a WebGL2 renderer at a client pointer position.
 * Invokes `renderFreshFrame()` right before reading a tiny <= 5x5 patch via `gl.readPixels`,
 * so sampling works reliably even when `preserveDrawingBuffer` is false.
 */
export function sampleWebGLRendererAtClientPoint(
  renderer: THREE.WebGLRenderer,
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  sampleSize: EyedropperSampleSize,
  renderFreshFrame: () => void,
): string | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || canvas.width <= 0 || canvas.height <= 0) {
    return null;
  }

  const normX = (clientX - rect.left) / rect.width;
  const normY = (clientY - rect.top) / rect.height;
  if (normX < 0 || normX > 1 || normY < 0 || normY > 1) return null;

  const px = Math.max(0, Math.min(canvas.width - 1, Math.floor(normX * canvas.width)));
  const pyTop = Math.max(0, Math.min(canvas.height - 1, Math.floor(normY * canvas.height)));
  // WebGL readPixels origin is bottom-left
  const glY = Math.max(0, Math.min(canvas.height - 1, canvas.height - 1 - pyTop));

  const radius = sampleSize === 5 ? 2 : sampleSize === 3 ? 1 : 0;
  const x0 = Math.max(0, px - radius);
  const y0 = Math.max(0, glY - radius);
  const x1 = Math.min(canvas.width - 1, px + radius);
  const y1 = Math.min(canvas.height - 1, glY + radius);
  const patchW = x1 - x0 + 1;
  const patchH = y1 - y0 + 1;

  try {
    renderFreshFrame();
    const gl = renderer.getContext();
    const buf = new Uint8Array(patchW * patchH * 4);
    gl.readPixels(x0, y0, patchW, patchH, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const sampled = averageRgbaKernel(buf, patchW, patchH, px - x0, glY - y0, sampleSize);
    return sampled.hex;
  } catch {
    return null;
  }
}

let scratchCanvas: HTMLCanvasElement | null = null;

/**
 * Fallback one-shot bounded pixel readback for canvases without direct WebGL2 readPixels
 * (e.g. WebGPU canvas). Copies at most a 5x5 patch onto an offscreen scratch canvas.
 */
export function sampleCanvas2DAtClientPoint(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  sampleSize: EyedropperSampleSize,
): string | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || canvas.width <= 0 || canvas.height <= 0) {
    return null;
  }
  const normX = (clientX - rect.left) / rect.width;
  const normY = (clientY - rect.top) / rect.height;
  if (normX < 0 || normX > 1 || normY < 0 || normY > 1) return null;

  const px = Math.max(0, Math.min(canvas.width - 1, Math.floor(normX * canvas.width)));
  const py = Math.max(0, Math.min(canvas.height - 1, Math.floor(normY * canvas.height)));
  const radius = sampleSize === 5 ? 2 : sampleSize === 3 ? 1 : 0;
  const x0 = Math.max(0, px - radius);
  const y0 = Math.max(0, py - radius);
  const x1 = Math.min(canvas.width - 1, px + radius);
  const y1 = Math.min(canvas.height - 1, py + radius);
  const patchW = x1 - x0 + 1;
  const patchH = y1 - y0 + 1;

  try {
    if (!scratchCanvas && typeof document !== 'undefined') {
      scratchCanvas = document.createElement('canvas');
      scratchCanvas.width = 5;
      scratchCanvas.height = 5;
    }
    if (!scratchCanvas) return null;
    const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.clearRect(0, 0, patchW, patchH);
    ctx.drawImage(canvas, x0, y0, patchW, patchH, 0, 0, patchW, patchH);
    const data = ctx.getImageData(0, 0, patchW, patchH).data;
    const sampled = averageRgbaKernel(data, patchW, patchH, px - x0, py - y0, sampleSize);
    return sampled.hex;
  } catch {
    return null;
  }
}
