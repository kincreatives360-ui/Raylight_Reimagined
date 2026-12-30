import { sampleCubeLut } from '@/engine/postfx/lut-parser';
import type { ColorGradeState, CurveChannelPoints } from '@/stores/video-grade-store';

/**
 * WebGL2 (GLSL ES 3.00) Fullscreen Vertex Shader for the Color Grading pass.
 */
export const PRIMARY_GRADE_VERTEX_SHADER = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * WebGL2 (GLSL ES 3.00) Primary, Wheels, Curves (256x1 LUT), .cube 3D LUT (sampler3D),
 * Tone Mapping (ACES / Filmic / AgX / Linear), and Finish (Vignette / Halation / Grain) Shader.
 */
export const PRIMARY_GRADE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
precision highp sampler3D;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D tDiffuse;
uniform sampler2D tCurves;
uniform sampler3D tLut3D;

uniform float uExposure;
uniform float uContrast;
uniform float uMidpoint;
uniform float uTemp;
uniform float uTint;
uniform float uSaturation;
uniform float uVibrance;
uniform int uWheelsEnabled;
uniform vec3 uLift;
uniform vec3 uGamma;
uniform vec3 uGain;
uniform int uCurvesEnabled;
uniform int uLutEnabled;
uniform float uLutMix;
uniform int uToneMapping; // 0=Linear, 1=ACES, 2=Filmic, 3=AgX
uniform float uVignette;
uniform float uHalation;
uniform float uGrain;
uniform float uTime;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec4 tex = texture(tDiffuse, vUv);
  vec3 col = tex.rgb;

  // 1. Exposure (stops)
  col *= pow(2.0, uExposure);

  // 2. Contrast around midpoint
  col = (col - uMidpoint) * uContrast + uMidpoint;

  // 3. Temperature & Tint
  col.r += uTemp * 0.18;
  col.b -= uTemp * 0.18;
  col.g += uTint * 0.12;

  // 4. 3-Way Color Wheels (Lift / Gamma / Gain)
  if (uWheelsEnabled == 1) {
    col = max(vec3(0.0), col * uGain + uLift);
    col = pow(col, 1.0 / max(vec3(0.05), uGamma));
  }

  // 5. Master Y + R/G/B Tone Curves (256x1 RGBA LUT: R, G, B, Master)
  if (uCurvesEnabled == 1) {
    vec3 c0 = clamp(col, 0.0, 1.0);
    float myR = texture(tCurves, vec2(c0.r, 0.5)).a;
    float myG = texture(tCurves, vec2(c0.g, 0.5)).a;
    float myB = texture(tCurves, vec2(c0.b, 0.5)).a;
    col.r = texture(tCurves, vec2(myR, 0.5)).r;
    col.g = texture(tCurves, vec2(myG, 0.5)).g;
    col.b = texture(tCurves, vec2(myB, 0.5)).b;
  }

  // 6. Saturation & Vibrance
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float maxC = max(col.r, max(col.g, col.b));
  float minC = min(col.r, min(col.g, col.b));
  float satMask = 1.0 - clamp(maxC - minC, 0.0, 1.0);
  float totalSat = max(0.0, uSaturation + uVibrance * satMask * 0.5);
  col = mix(vec3(luma), col, totalSat);

  // 7. .cube 3D LUT trilinear lookup
  if (uLutEnabled == 1 && uLutMix > 0.0) {
    vec3 lutColor = texture(tLut3D, clamp(col, 0.0, 1.0)).rgb;
    col = mix(col, lutColor, clamp(uLutMix, 0.0, 1.0));
  }

  // 8. Tone Mapping
  if (uToneMapping == 1) {
    col = acesToneMap(max(vec3(0.0), col));
  } else if (uToneMapping == 2) {
    vec3 cPos = max(vec3(0.0), col);
    col = cPos / (cPos + vec3(1.0));
  } else if (uToneMapping == 3) {
    col = pow(acesToneMap(max(vec3(0.0), col) * 0.92), vec3(0.96));
  }

  // 9. Finish: Halation, Vignette, Film Grain
  if (uHalation > 0.0) {
    float hi = smoothstep(0.65, 1.0, dot(col, vec3(0.2126, 0.7152, 0.0722)));
    col += vec3(0.24, 0.06, 0.02) * hi * uHalation;
  }
  if (uVignette > 0.0) {
    float dist = distance(vUv, vec2(0.5));
    float vig = smoothstep(0.38, 0.88, dist);
    col *= 1.0 - vig * 0.58 * uVignette;
  }
  if (uGrain > 0.0) {
    float n = (hash12(vUv * 512.0 + fract(uTime * 17.3)) - 0.5) * 0.09 * uGrain;
    col += vec3(n);
  }

  fragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
}
`;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function evalCurveChannel(x: number, pts: CurveChannelPoints): number {
  if (x <= 0.25) return (x / 0.25) * pts.shadows;
  if (x <= 0.5) return pts.shadows + ((x - 0.25) / 0.25) * (pts.midtones - pts.shadows);
  if (x <= 0.75) return pts.midtones + ((x - 0.5) / 0.25) * (pts.highlights - pts.midtones);
  return pts.highlights + ((x - 0.75) / 0.25) * (1 - pts.highlights);
}

/**
 * Builds a 256×1 RGBA Uint8Array encoding R, G, B, and Master Y tone curves for WebGL2 `tCurves`.
 */
export function buildCurvesLutData(curves: ColorGradeState['curves']): Uint8Array {
  const data = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    data[i * 4] = Math.round(clamp01(evalCurveChannel(x, curves.r)) * 255);
    data[i * 4 + 1] = Math.round(clamp01(evalCurveChannel(x, curves.g)) * 255);
    data[i * 4 + 2] = Math.round(clamp01(evalCurveChannel(x, curves.b)) * 255);
    data[i * 4 + 3] = Math.round(clamp01(evalCurveChannel(x, curves.master)) * 255);
  }
  return data;
}

function acesScalar(x: number): number {
  const a = 2.51;
  const b = 0.03;
  const c = 2.43;
  const d = 0.59;
  const e = 0.14;
  return clamp01((x * (a * x + b)) / (x * (c * x + d) + e));
}

/**
 * Evaluates the exact same Stage S13 color pipeline on CPU RGBA buffers for real-time Scopes.
 */
export function applyFullGradeToRgba(
  src: Uint8ClampedArray,
  grade: ColorGradeState,
  bypass: boolean,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  if (bypass) {
    out.set(src);
    return out;
  }

  const expMul = Math.pow(2, grade.exposure);
  const conMul = grade.contrast / 100;
  const mid = grade.contrastMidpoint / 100;
  const tempOff = (grade.temp / 100) * 0.18;
  const tintOff = (grade.tint / 100) * 0.12;
  const satMul = grade.saturation / 100;
  const vibMul = grade.vibrance / 100;

  const liftR = grade.wheelsEnabled
    ? grade.lift.x * 0.16 + (grade.lift.luma / 100) * 0.2 + grade.offset.x * 0.14 + (grade.offset.luma / 100) * 0.18
    : 0;
  const liftG = grade.wheelsEnabled
    ? -grade.lift.y * 0.16 + (grade.lift.luma / 100) * 0.2 - grade.offset.y * 0.14 + (grade.offset.luma / 100) * 0.18
    : 0;
  const liftB = grade.wheelsEnabled
    ? -grade.lift.x * 0.16 + (grade.lift.luma / 100) * 0.2 - grade.offset.x * 0.14 + (grade.offset.luma / 100) * 0.18
    : 0;

  const gammaR = grade.wheelsEnabled ? Math.max(0.2, 1 + grade.gamma.x * 0.35 + (grade.gamma.luma / 100) * 0.4) : 1;
  const gammaG = grade.wheelsEnabled ? Math.max(0.2, 1 - grade.gamma.y * 0.35 + (grade.gamma.luma / 100) * 0.4) : 1;
  const gammaB = grade.wheelsEnabled ? Math.max(0.2, 1 - grade.gamma.x * 0.35 + (grade.gamma.luma / 100) * 0.4) : 1;

  const gainR = grade.wheelsEnabled ? Math.max(0.1, 1 + grade.gain.x * 0.4 + (grade.gain.luma / 100) * 0.5) : 1;
  const gainG = grade.wheelsEnabled ? Math.max(0.1, 1 - grade.gain.y * 0.4 + (grade.gain.luma / 100) * 0.5) : 1;
  const gainB = grade.wheelsEnabled ? Math.max(0.1, 1 - grade.gain.x * 0.4 + (grade.gain.luma / 100) * 0.5) : 1;

  const useLut = grade.lutEnabled && grade.parsedLut !== null && grade.lutIntensity > 0;
  const lutMix = clamp01(grade.lutIntensity / 100);

  for (let i = 0; i < src.length; i += 4) {
    let r = (src[i] / 255) * expMul;
    let g = (src[i + 1] / 255) * expMul;
    let b = (src[i + 2] / 255) * expMul;

    r = (r - mid) * conMul + mid;
    g = (g - mid) * conMul + mid;
    b = (b - mid) * conMul + mid;

    r += tempOff;
    b -= tempOff;
    g += tintOff;

    if (grade.wheelsEnabled) {
      r = Math.pow(Math.max(0, r * gainR + liftR), 1 / gammaR);
      g = Math.pow(Math.max(0, g * gainG + liftG), 1 / gammaG);
      b = Math.pow(Math.max(0, b * gainB + liftB), 1 / gammaB);
    }

    if (grade.curvesEnabled) {
      r = evalCurveChannel(clamp01(evalCurveChannel(clamp01(r), grade.curves.master)), grade.curves.r);
      g = evalCurveChannel(clamp01(evalCurveChannel(clamp01(g), grade.curves.master)), grade.curves.g);
      b = evalCurveChannel(clamp01(evalCurveChannel(clamp01(b), grade.curves.master)), grade.curves.b);
    }

    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const satMask = 1 - Math.min(1, maxC - minC);
    const totalSat = Math.max(0, satMul + vibMul * satMask * 0.5);
    r = luma + (r - luma) * totalSat;
    g = luma + (g - luma) * totalSat;
    b = luma + (b - luma) * totalSat;

    if (useLut && grade.parsedLut) {
      const [lr, lg, lb] = sampleCubeLut(grade.parsedLut, clamp01(r), clamp01(g), clamp01(b));
      r = r + (lr - r) * lutMix;
      g = g + (lg - g) * lutMix;
      b = b + (lb - b) * lutMix;
    }

    if (grade.toneMapping === 'ACES' || grade.toneMapping === 'Auto') {
      r = acesScalar(Math.max(0, r));
      g = acesScalar(Math.max(0, g));
      b = acesScalar(Math.max(0, b));
    } else if (grade.toneMapping === 'Filmic' || grade.toneMapping === 'Soft highlights (DRT)') {
      r = Math.max(0, r) / (Math.max(0, r) + 1);
      g = Math.max(0, g) / (Math.max(0, g) + 1);
      b = Math.max(0, b) / (Math.max(0, b) + 1);
    } else if (grade.toneMapping === 'AgX' || grade.toneMapping === 'Film') {
      r = Math.pow(acesScalar(Math.max(0, r) * 0.92), 0.96);
      g = Math.pow(acesScalar(Math.max(0, g) * 0.92), 0.96);
      b = Math.pow(acesScalar(Math.max(0, b) * 0.92), 0.96);
    }

    out[i] = Math.round(clamp01(r) * 255);
    out[i + 1] = Math.round(clamp01(g) * 255);
    out[i + 2] = Math.round(clamp01(b) * 255);
    out[i + 3] = src[i + 3] ?? 255;
  }

  return out;
}
