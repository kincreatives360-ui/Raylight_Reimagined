import { sampleCubeLut } from '@/engine/postfx/lut-parser';
import type { ColorGradeState, CurveChannelPoints, HueCurveMode } from '@/stores/video-grade-store';

export function hueCurveModeToIndex(mode: HueCurveMode): number {
  switch (mode) {
    case 'Shift one color':
      return 0;
    case 'Saturate one color':
      return 1;
    case 'Brighten one color':
      return 2;
    case 'Saturation by brightness':
      return 3;
    case 'Saturation by saturation':
      return 4;
  }
}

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
uniform int uHueCurveEnabled;
uniform int uHueCurveMode; // 0=Shift, 1=Saturate, 2=Brighten, 3=SatByLuma, 4=SatBySat
uniform float uHueCurvePts[6];
uniform int uLutEnabled;
uniform float uLutMix;
uniform int uToneMapping; // 0=Linear, 1=ACES, 2=Filmic, 3=AgX
uniform float uVignette;
uniform float uHalation;
uniform float uGrain;
uniform float uTime;
uniform vec2 uTexelSize;
uniform vec3 uDenoise; // luma strength, chroma strength, detail retention
uniform float uMaskColorEnabled;
uniform vec4 uMaskHsl; // hue 0..1, hue half-width, saturation min/max
uniform vec2 uMaskLuma;
uniform float uMaskLumaEnabled;
uniform vec4 uFilmTiming; // RGB timing offsets, density
uniform vec2 uFilmFinish; // exposure stops, bleach amount
uniform vec2 uFilmStock; // warm/cool, contrast
uniform float uFilmPrint;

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

vec3 rgb2hsl(vec3 c) {
  float maxC = max(c.r, max(c.g, c.b));
  float minC = min(c.r, min(c.g, c.b));
  float l = 0.5 * (maxC + minC);
  float d = maxC - minC;
  float s = d < 1e-5 ? 0.0 : d / max(1e-5, 1.0 - abs(2.0 * l - 1.0));
  float h = 0.0;
  if (d >= 1e-5) {
    if (maxC == c.r) h = mod((c.g - c.b) / d, 6.0) / 6.0;
    else if (maxC == c.g) h = ((c.b - c.r) / d + 2.0) / 6.0;
    else h = ((c.r - c.g) / d + 4.0) / 6.0;
    if (h < 0.0) h += 1.0;
  }
  return vec3(h, clamp(s, 0.0, 1.0), clamp(l, 0.0, 1.0));
}

float hue2rgb(float p, float q, float t) {
  float tt = fract(t);
  if (tt < 1.0 / 6.0) return p + (q - p) * 6.0 * tt;
  if (tt < 0.5) return q;
  if (tt < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - tt) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  if (hsl.y < 1e-5) return vec3(hsl.z);
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(
    hue2rgb(p, q, hsl.x + 1.0 / 3.0),
    hue2rgb(p, q, hsl.x),
    hue2rgb(p, q, hsl.x - 1.0 / 3.0)
  );
}

float sampleHueCurve6(float x, bool wrap) {
  float pos = wrap ? fract(x) * 6.0 : clamp(x, 0.0, 1.0) * 5.0;
  int i0 = clamp(int(floor(pos)), 0, 5);
  float f = fract(pos);
  int i1 = wrap ? ((i0 + 1) % 6) : min(5, i0 + 1);
  return mix(uHueCurvePts[i0], uHueCurvePts[i1], f);
}

void main() {
  vec4 tex = texture(tDiffuse, vUv);
  vec3 col = tex.rgb;

  // Small spatial bilateral denoise: color similarity protects edges while detail controls blend.
  float denoiseStrength = max(uDenoise.x, uDenoise.y);
  if (denoiseStrength > 0.0) {
    vec3 center = col;
    vec3 total = center;
    float weightSum = 1.0;
    vec2 offsets[8] = vec2[8](
      vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0),
      vec2(0.707, 0.707), vec2(-0.707, 0.707), vec2(0.707, -0.707), vec2(-0.707, -0.707)
    );
    for (int i = 0; i < 8; i++) {
      vec3 sampleColor = texture(tDiffuse, vUv + offsets[i] * uTexelSize * 1.5).rgb;
      vec3 chromaDifference = (sampleColor - center) - vec3(dot(sampleColor - center, vec3(0.2126, 0.7152, 0.0722)));
      float lumaDifference = abs(dot(sampleColor - center, vec3(0.2126, 0.7152, 0.0722)));
      float weight = exp(-lumaDifference * (8.0 + (1.0 - uDenoise.x) * 32.0) - length(chromaDifference) * (8.0 + (1.0 - uDenoise.y) * 32.0));
      total += sampleColor * weight;
      weightSum += weight;
    }
    vec3 smoothColor = total / weightSum;
    col = mix(center, smoothColor, denoiseStrength * (1.0 - uDenoise.z * 0.85));
  }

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

  // 5b. Color (Hue-vs-Hue / Hue-vs-Sat / Hue-vs-Luma / Luma-vs-Sat / Sat-vs-Sat) Curves
  if (uHueCurveEnabled == 1) {
    vec3 hsl = rgb2hsl(clamp(col, 0.0, 1.0));
    bool byHue = uHueCurveMode <= 2;
    float axis = byHue ? hsl.x : (uHueCurveMode == 3 ? hsl.z : hsl.y);
    float delta = sampleHueCurve6(axis, byHue) - 0.5;
    if (uHueCurveMode == 0) {
      hsl.x = fract(hsl.x + delta * 0.5);
    } else if (uHueCurveMode == 2) {
      hsl.z = clamp(hsl.z + delta * 0.5, 0.0, 1.0);
    } else {
      hsl.y = clamp(hsl.y * (1.0 + delta * 2.0), 0.0, 1.0);
    }
    col = hsl2rgb(hsl);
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

  // Film stock, print, and print timing are applied before the finish effects.
  if (uFilmPrint > 0.0) {
    col *= exp2(uFilmFinish.x);
    col *= vec3(1.0) + uFilmTiming.xyz * 0.01;
    col *= vec3(1.0) - uFilmTiming.w * 0.01;
    col *= vec3(1.0 + uFilmStock.x * 0.08, 1.0, 1.0 - uFilmStock.x * 0.08);
    col = (col - 0.5) * max(0.2, 1.0 + uFilmStock.y * 0.15) + 0.5;
    float printMix = uFilmPrint;
    col = mix(col, vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), uFilmFinish.y * 0.75 * printMix);
  }

  // HSL key is a soft grade mask; keyed pixels retain the source color.
  if (uMaskColorEnabled > 0.5) {
    vec3 hsl = rgb2hsl(clamp(tex.rgb, 0.0, 1.0));
    float hueDistance = abs(fract(hsl.x - uMaskHsl.x + 0.5) - 0.5);
    float key = 1.0 - smoothstep(uMaskHsl.y * 0.72, uMaskHsl.y, hueDistance);
    key *= smoothstep(uMaskHsl.z, min(1.0, uMaskHsl.z + 0.08), hsl.y);
    key *= 1.0 - smoothstep(max(0.0, uMaskHsl.w - 0.08), uMaskHsl.w, hsl.y);
    if (uMaskLumaEnabled > 0.5) {
      float luma = dot(tex.rgb, vec3(0.2126, 0.7152, 0.0722));
      key *= smoothstep(uMaskLuma.x, uMaskLuma.x + 0.04, luma);
      key *= 1.0 - smoothstep(uMaskLuma.y - 0.04, uMaskLuma.y, luma);
    }
    col = mix(tex.rgb, col, key);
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

function rgbToHslCpu(r: number, g: number, b: number): [number, number, number] {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const l = 0.5 * (maxC + minC);
  const d = maxC - minC;
  const s = d < 1e-5 ? 0 : d / Math.max(1e-5, 1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d >= 1e-5) {
    if (maxC === r) h = (((g - b) / d) % 6) / 6;
    else if (maxC === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
    if (h < 0) h += 1;
  }
  return [h, clamp01(s), clamp01(l)];
}

function hueToRgbCpu(p: number, q: number, t: number): number {
  const tt = ((t % 1) + 1) % 1;
  if (tt < 1 / 6) return p + (q - p) * 6 * tt;
  if (tt < 0.5) return q;
  if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
  return p;
}

function hslToRgbCpu(h: number, s: number, l: number): [number, number, number] {
  if (s < 1e-5) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hueToRgbCpu(p, q, h + 1 / 3), hueToRgbCpu(p, q, h), hueToRgbCpu(p, q, h - 1 / 3)];
}

function sampleHueCurveCpu(x: number, pts: number[], wrap: boolean): number {
  const pos = wrap ? (((x % 1) + 1) % 1) * 6 : clamp01(x) * 5;
  const i0 = Math.floor(pos) % 6;
  const f = pos - Math.floor(pos);
  const i1 = wrap ? (i0 + 1) % 6 : Math.min(5, i0 + 1);
  const v0 = pts[i0] ?? 0.5;
  const v1 = pts[i1] ?? 0.5;
  return v0 + (v1 - v0) * f;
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
  const huePts = grade.hueCurvePoints;
  const useHueCurve = grade.curvesEnabled && huePts.some((v) => Math.abs(v - 0.5) > 0.005);
  const hueModeIdx = hueCurveModeToIndex(grade.hueCurveMode);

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

    if (useHueCurve) {
      let [h, s, l] = rgbToHslCpu(clamp01(r), clamp01(g), clamp01(b));
      const byHue = hueModeIdx <= 2;
      const axis = byHue ? h : hueModeIdx === 3 ? l : s;
      const delta = sampleHueCurveCpu(axis, huePts, byHue) - 0.5;
      if (hueModeIdx === 0) h = (((h + delta * 0.5) % 1) + 1) % 1;
      else if (hueModeIdx === 2) l = clamp01(l + delta * 0.5);
      else s = clamp01(s * (1 + delta * 2));
      [r, g, b] = hslToRgbCpu(h, s, l);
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
