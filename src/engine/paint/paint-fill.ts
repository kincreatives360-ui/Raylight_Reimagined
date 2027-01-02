import * as THREE from 'three';
import { sortAndClampStops } from '@/engine/paint/paint-model';
import { hexToRgb } from '@/lib/color-utils';
import type { BlendMode, FillPaint, GradientKind, GradientStop, GradientTransform } from '@/model/project-document';

export const MAX_GPU_FILLS = 6;
export const MAX_GPU_STOPS = 6;

const BLEND_MODE_INDEX: Record<BlendMode, number> = {
  Normal: 0,
  Darken: 1,
  Multiply: 2,
  Lighten: 3,
  Screen: 4,
  Add: 5,
  Difference: 6,
};

const PAINT_TYPE_INDEX: Record<'solid' | GradientKind, number> = {
  solid: 0,
  'linear-gradient': 1,
  'radial-gradient': 2,
  'angular-gradient': 3,
  'diamond-gradient': 4,
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Evaluates a gradient's normalized parameter `t` in [0, 1] at UV `(u, v)` (0..1, v=0 bottom or top consistent)
 * using the paint's `GradientTransform` (`x`, `y`, `rotation`, `scaleX`, `scaleY`).
 */
export function evaluateGradientT(
  kind: GradientKind,
  transform: GradientTransform,
  u: number,
  v: number,
): number {
  const dx = (u - transform.x) / Math.max(0.05, transform.scaleX);
  const dy = (v - transform.y) / Math.max(0.05, transform.scaleY);
  const rad = (-transform.rotation * Math.PI) / 180;
  const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ry = dx * Math.sin(rad) + dy * Math.cos(rad);

  if (kind === 'linear-gradient') {
    return clamp01(rx + 0.5);
  }
  if (kind === 'radial-gradient') {
    return clamp01(Math.hypot(rx, ry) * 2);
  }
  if (kind === 'angular-gradient') {
    const ang = Math.atan2(ry, rx); // -PI..PI
    const norm = ang / (Math.PI * 2) + 0.5;
    return norm - Math.floor(norm);
  }
  // diamond-gradient: L1 Manhattan distance
  return clamp01((Math.abs(rx) + Math.abs(ry)) * 2);
}

/**
 * Evaluates a sorted `GradientStop[]` ramp at `t` in [0, 1], returning linear [r, g, b, a] in 0..1.
 */
export function evaluateStopsAt(
  stopsInput: readonly GradientStop[],
  t: number,
): [number, number, number, number] {
  const stops = sortAndClampStops(stopsInput);
  const ct = clamp01(t);
  if (stops.length === 1 || ct <= stops[0].position) {
    const c = hexToRgb(stops[0].color);
    return [c.r / 255, c.g / 255, c.b / 255, stops[0].opacity / 100];
  }
  const last = stops[stops.length - 1];
  if (ct >= last.position) {
    const c = hexToRgb(last.color);
    return [c.r / 255, c.g / 255, c.b / 255, last.opacity / 100];
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (ct >= a.position && ct <= b.position) {
      const span = Math.max(1e-5, b.position - a.position);
      const frac = (ct - a.position) / span;
      const ca = hexToRgb(a.color);
      const cb = hexToRgb(b.color);
      return [
        (ca.r + (cb.r - ca.r) * frac) / 255,
        (ca.g + (cb.g - ca.g) * frac) / 255,
        (ca.b + (cb.b - ca.b) * frac) / 255,
        (a.opacity + (b.opacity - a.opacity) * frac) / 100,
      ];
    }
  }
  return [1, 1, 1, 1];
}

function blendChannel(base: number, top: number, mode: BlendMode): number {
  switch (mode) {
    case 'Darken':
      return Math.min(base, top);
    case 'Multiply':
      return base * top;
    case 'Lighten':
      return Math.max(base, top);
    case 'Screen':
      return 1 - (1 - base) * (1 - top);
    case 'Add':
      return Math.min(1, base + top);
    case 'Difference':
      return Math.abs(base - top);
    case 'Normal':
    default:
      return top;
  }
}

/**
 * Pure CPU compositor evaluating an ordered multi-fill paint stack at UV `(u, v)` in [0, 1].
 * Bottom-to-top order (index 0 is base fill, higher indices composite on top).
 */
export function samplePaintStackRgba(
  fills: readonly FillPaint[],
  u: number,
  v: number,
): [number, number, number, number] {
  let outR = 0;
  let outG = 0;
  let outB = 0;
  let outA = 0;

  for (const paint of fills) {
    if (!paint.enabled || paint.opacity <= 0 || paint.type === 'image') continue;
    let r = 0;
    let g = 0;
    let b = 0;
    let a = paint.opacity / 100;

    if (paint.type === 'solid') {
      const rgb = hexToRgb(paint.color);
      r = rgb.r / 255;
      g = rgb.g / 255;
      b = rgb.b / 255;
    } else {
      const t = evaluateGradientT(paint.type, paint.transform, u, v);
      const [sr, sg, sb, sa] = evaluateStopsAt(paint.stops, t);
      r = sr;
      g = sg;
      b = sb;
      a *= sa;
    }

    if (a <= 1e-4) continue;
    const blendedR = outA > 1e-4 ? blendChannel(outR, r, paint.blendMode) : r;
    const blendedG = outA > 1e-4 ? blendChannel(outG, g, paint.blendMode) : g;
    const blendedB = outA > 1e-4 ? blendChannel(outB, b, paint.blendMode) : b;

    const nextA = a + outA * (1 - a);
    if (nextA > 1e-5) {
      outR = (blendedR * a + outR * outA * (1 - a)) / nextA;
      outG = (blendedG * a + outG * outA * (1 - a)) / nextA;
      outB = (blendedB * a + outB * outA * (1 - a)) / nextA;
      outA = nextA;
    }
  }

  return [clamp01(outR), clamp01(outG), clamp01(outB), clamp01(outA)];
}

/**
 * Returns true if the layer requires the multi-fill/gradient GPU shader rather than a plain single solid material.
 */
export function requiresMultiFillShader(fills: readonly FillPaint[]): boolean {
  const active = fills.filter((f) => f.enabled && f.opacity > 0 && f.type !== 'image');
  if (active.length === 0) return false;
  if (active.length > 1) return true;
  return active[0].type !== 'solid';
}

const MULTI_FILL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const MULTI_FILL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform float uOpacity;
uniform int uFillCount;
uniform float uHasAlphaMap;
uniform sampler2D uAlphaMap;

// Per-fill metadata (up to ${MAX_GPU_FILLS} fills):
// uFillMeta[i] = vec4(typeIndex, opacity01, blendModeIndex, stopCount)
// uFillXform[i] = vec4(centerX, centerY, rotationRad, scaleX)
// uFillScaleY[i] = scaleY
uniform vec4 uFillMeta[${MAX_GPU_FILLS}];
uniform vec4 uFillXform[${MAX_GPU_FILLS}];
uniform float uFillScaleY[${MAX_GPU_FILLS}];

// Flattened stop table: MAX_GPU_FILLS * MAX_GPU_STOPS
uniform vec4 uStopColors[${MAX_GPU_FILLS * MAX_GPU_STOPS}];
uniform float uStopPositions[${MAX_GPU_FILLS * MAX_GPU_STOPS}];

vec3 applyBlend(vec3 base, vec3 top, float mode) {
  if (mode < 0.5) return top; // Normal
  if (mode < 1.5) return min(base, top); // Darken
  if (mode < 2.5) return base * top; // Multiply
  if (mode < 3.5) return max(base, top); // Lighten
  if (mode < 4.5) return 1.0 - (1.0 - base) * (1.0 - top); // Screen
  if (mode < 5.5) return min(vec3(1.0), base + top); // Add
  return abs(base - top); // Difference
}

vec4 evalStops(int baseIdx, int count, float t) {
  float ct = clamp(t, 0.0, 1.0);
  vec4 prevCol = uStopColors[baseIdx];
  float prevPos = uStopPositions[baseIdx];
  if (count <= 1 || ct <= prevPos) return prevCol;
  for (int k = 1; k < ${MAX_GPU_STOPS}; k++) {
    if (k >= count) break;
    int idx = baseIdx + k;
    vec4 curCol = uStopColors[idx];
    float curPos = uStopPositions[idx];
    if (ct <= curPos) {
      float span = max(0.0001, curPos - prevPos);
      return mix(prevCol, curCol, clamp((ct - prevPos) / span, 0.0, 1.0));
    }
    prevCol = curCol;
    prevPos = curPos;
  }
  return prevCol;
}

float evalGradT(float kind, vec4 xf, float scaleY, vec2 uv) {
  // Convert Three.js Y-up UV into document Y-down UV for consistent angles
  vec2 dUv = vec2(uv.x, 1.0 - uv.y);
  vec2 d = vec2((dUv.x - xf.x) / max(0.05, xf.w), (dUv.y - xf.y) / max(0.05, scaleY));
  float c = cos(-xf.z);
  float s = sin(-xf.z);
  vec2 r = vec2(d.x * c - d.y * s, d.x * s + d.y * c);

  if (kind < 1.5) return clamp(r.x + 0.5, 0.0, 1.0); // Linear
  if (kind < 2.5) return clamp(length(r) * 2.0, 0.0, 1.0); // Radial
  if (kind < 3.5) {
    float ang = atan(r.y, r.x) / 6.2831853 + 0.5;
    return fract(ang); // Angular
  }
  return clamp((abs(r.x) + abs(r.y)) * 2.0, 0.0, 1.0); // Diamond
}

void main() {
  vec3 outCol = vec3(0.0);
  float outA = 0.0;

  for (int i = 0; i < ${MAX_GPU_FILLS}; i++) {
    if (i >= uFillCount) break;
    vec4 meta = uFillMeta[i];
    float kind = meta.x;
    float fillOp = meta.y;
    float blendIdx = meta.z;
    int stopCount = int(meta.w + 0.5);
    int baseIdx = i * ${MAX_GPU_STOPS};

    vec4 src;
    if (kind < 0.5) {
      src = uStopColors[baseIdx];
    } else {
      float t = evalGradT(kind, uFillXform[i], uFillScaleY[i], vUv);
      src = evalStops(baseIdx, stopCount, t);
    }

    float a = src.a * fillOp;
    if (a <= 0.0005) continue;
    vec3 blended = outA > 0.0005 ? applyBlend(outCol, src.rgb, blendIdx) : src.rgb;
    float nextA = a + outA * (1.0 - a);
    if (nextA > 0.0001) {
      outCol = (blended * a + outCol * outA * (1.0 - a)) / nextA;
      outA = nextA;
    }
  }

  float maskVal = uHasAlphaMap > 0.5 ? texture2D(uAlphaMap, vUv).r : 1.0;
  float finalAlpha = clamp(outA * uOpacity * maskVal, 0.0, 1.0);
  if (finalAlpha < 0.003) discard;
  gl_FragColor = vec4(outCol, finalAlpha);
}
`;

/**
 * Creates a GPU ShaderMaterial rendering up to 6 stacked Solid / Linear / Radial / Angular / Diamond
 * fill paints with per-fill opacity, blend modes, sorted color stops, and mask alphaMap support.
 */
export function createMultiFillShaderMaterial(
  fills: readonly FillPaint[],
  opts: { opacity: number; alphaMap?: THREE.Texture | null },
): THREE.ShaderMaterial {
  const active = fills
    .filter((f): f is Exclude<FillPaint, { type: 'image' }> => f.enabled && f.opacity > 0 && f.type !== 'image')
    .slice(0, MAX_GPU_FILLS);

  const fillMeta: THREE.Vector4[] = Array.from({ length: MAX_GPU_FILLS }, () => new THREE.Vector4());
  const fillXform: THREE.Vector4[] = Array.from({ length: MAX_GPU_FILLS }, () => new THREE.Vector4(0.5, 0.5, 0, 1));
  const fillScaleY: number[] = Array.from({ length: MAX_GPU_FILLS }, () => 1);
  const stopColors: THREE.Vector4[] = Array.from(
    { length: MAX_GPU_FILLS * MAX_GPU_STOPS },
    () => new THREE.Vector4(0, 0, 0, 1),
  );
  const stopPositions: number[] = Array.from({ length: MAX_GPU_FILLS * MAX_GPU_STOPS }, () => 0);

  for (let i = 0; i < active.length; i++) {
    const paint = active[i];
    const baseIdx = i * MAX_GPU_STOPS;
    const typeIdx = PAINT_TYPE_INDEX[paint.type];
    const blendIdx = BLEND_MODE_INDEX[paint.blendMode] ?? 0;

    if (paint.type === 'solid') {
      const rgb = hexToRgb(paint.color);
      fillMeta[i].set(typeIdx, paint.opacity / 100, blendIdx, 1);
      stopColors[baseIdx].set(rgb.r / 255, rgb.g / 255, rgb.b / 255, 1);
      stopPositions[baseIdx] = 0;
    } else {
      const sorted = sortAndClampStops(paint.stops).slice(0, MAX_GPU_STOPS);
      fillMeta[i].set(typeIdx, paint.opacity / 100, blendIdx, sorted.length);
      fillXform[i].set(
        paint.transform.x,
        paint.transform.y,
        (paint.transform.rotation * Math.PI) / 180,
        Math.max(0.05, paint.transform.scaleX),
      );
      fillScaleY[i] = Math.max(0.05, paint.transform.scaleY);
      for (let k = 0; k < sorted.length; k++) {
        const rgb = hexToRgb(sorted[k].color);
        stopColors[baseIdx + k].set(rgb.r / 255, rgb.g / 255, rgb.b / 255, sorted[k].opacity / 100);
        stopPositions[baseIdx + k] = sorted[k].position;
      }
    }
  }

  const mat = new THREE.ShaderMaterial({
    vertexShader: MULTI_FILL_VERT,
    fragmentShader: MULTI_FILL_FRAG,
    transparent: true,
    depthWrite: opts.opacity >= 0.999 && !opts.alphaMap,
    side: THREE.DoubleSide,
    uniforms: {
      uOpacity: { value: Math.min(1, Math.max(0, opts.opacity)) },
      uFillCount: { value: active.length },
      uHasAlphaMap: { value: opts.alphaMap ? 1 : 0 },
      uAlphaMap: { value: opts.alphaMap ?? null },
      uFillMeta: { value: fillMeta },
      uFillXform: { value: fillXform },
      uFillScaleY: { value: fillScaleY },
      uStopColors: { value: stopColors },
      uStopPositions: { value: stopPositions },
    },
  });
  mat.userData.isMultiFillShader = true;
  return mat;
}
