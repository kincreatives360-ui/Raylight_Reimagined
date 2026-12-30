import { GLSL_EDGE_SAMPLER } from '@/engine/postfx/blur-engine';
import type { PostEffectId } from '@/model/project-document';

const HDR = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uTime;
uniform float uMix;
uniform float uP0;
uniform float uP1;
uniform float uP2;
uniform float uP3;
uniform float uP4;
uniform float uP5;
uniform float uMode0;
uniform float uMode1;
uniform float uFlag0;
uniform vec3 uColor0;
uniform vec3 uColor1;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uFocusDistPx;
uniform float uLensMm;
uniform float uSceneSizeCm;
uniform float uHighlightsAbove;
uniform float uShowDofGuide;

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

float linearizeDepthPx(float rawDepth) {
  float zNdc = rawDepth * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) / max(0.0001, (uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear)));
}

${GLSL_EDGE_SAMPLER}
`;

export const OPTICAL_CORE_SHADERS: Partial<Record<PostEffectId, string>> = {
  /**
   * True Depth-Aware & Object-Aware 32-tap Golden-Angle Vogel-Disk Bokeh Depth of Field.
   * Uses hardware DepthTexture (`tDepth`) + physically-based thin-lens CoC from:
   * - `uFocusDistPx` (resolved from `Depth D` or tracked 3D layer distance)
   * - `uP0` (Aperture f-stop), `uLensMm`, `uSceneSizeCm` (Scene size H cm)
   * - `uMode1` (Spherical / Anamorphic / Vintage / Portrait bokeh)
   * - `uP4` (Highlights Boost %) & `uHighlightsAbove` (Above %)
   * - `uShowDofGuide` (draws live green focal-plane intersection contour lines on 3D geometry!)
   */
  'Depth of field': `${HDR}
float computeCocPx(float rawDepth) {
  float zPx = linearizeDepthPx(rawDepth);
  float metersPerPx = (max(10.0, uSceneSizeCm) / 100.0) / max(1.0, uResolution.y);
  float zM = zPx * metersPerPx;
  float focusM = max(0.05, uFocusDistPx * metersPerPx);
  float fM = max(0.012, uLensMm / 1000.0);
  float aperture = max(0.15, uP0);
  // Thin-lens physical Circle of Confusion scaled into screen pixels
  float cocMeters = abs(zM - focusM) / max(0.05, zM) * (fM * fM) / (aperture * max(0.04, focusM - fM));
  // Sensor height = 24mm (full-frame 35mm cinema)
  float cocPx = (cocMeters / 0.024) * uResolution.y;
  return clamp(cocPx, 0.0, 48.0);
}

void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float centerRawDepth = texture2D(tDepth, vUv).r;
  float centerZPx = linearizeDepthPx(centerRawDepth);
  float centerCocPx = computeCocPx(centerRawDepth);

  // Depth-aware green focal-plane intersection contour line on 3D geometry when editing DoF
  float greenContour = 0.0;
  if (uShowDofGuide > 0.5 && centerRawDepth < 0.9995) {
    float zDiff = abs(centerZPx - uFocusDistPx);
    float bandPx = max(6.0, uFocusDistPx * 0.008);
    greenContour = 1.0 - smoothstep(0.0, bandPx, zDiff);
  }

  vec3 finalRgb = base.rgb;
  if (centerCocPx >= 0.35) {
    vec2 invRes = 1.0 / max(vec2(1.0), uResolution);
    vec2 bokehScale = vec2(1.0);
    if (uMode1 > 0.5 && uMode1 < 1.5) {
      bokehScale = vec2(0.55, 1.45); // Anamorphic vertical oval bokeh
    } else if (uMode1 >= 1.5 && uMode1 < 2.5) {
      float edgeDist = length(vUv - 0.5);
      bokehScale = vec2(1.0 + edgeDist * 0.4, 1.0 - edgeDist * 0.28); // Vintage cat's-eye swirl
    } else if (uMode1 >= 2.5) {
      bokehScale = vec2(1.06, 1.06); // Portrait creamy circular bokeh
    }

    float angleOffset = ign(gl_FragCoord.xy) * 6.2831853;
    const float GOLDEN_ANGLE = 2.39996323;
    float boostAmt = (uP4 / 100.0) * 3.0;
    float aboveThresh = clamp(uHighlightsAbove / 100.0, 0.0, 0.99);

    vec3 acc = vec3(0.0);
    float totalW = 0.0;
    for (int i = 0; i < 32; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 32.0);
      float theta = fi * GOLDEN_ANGLE + angleOffset;
      vec2 sampleUv = vUv + vec2(cos(theta), sin(theta)) * r * centerCocPx * bokehScale * invRes;
      vec2 clampedUv = clamp(sampleUv, 0.0005, 0.9995);

      float sRawDepth = texture2D(tDepth, clampedUv).r;
      float sCocPx = computeCocPx(sRawDepth);
      vec3 sCol = texture2D(tDiffuse, clampedUv).rgb;

      // Depth-aware occlusion weighting: prevent sharp foreground edges from leaking onto blurred background
      float isBgSample = step(centerRawDepth - 0.0004, sRawDepth);
      float depthWeight = mix(clamp(sCocPx / max(0.5, centerCocPx), 0.15, 1.0), 1.0, isBgSample);

      float lum = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
      float highlightW = 1.0 + smoothstep(aboveThresh, 1.0, lum) * boostAmt;
      float w = depthWeight * mix(1.0, 1.0 - r * 0.4, uMode1 >= 2.5 ? 0.65 : 0.2) * highlightW;

      acc += sCol * w;
      totalW += w;
    }

    vec3 blurred = acc / max(0.0001, totalW);
    finalRgb = mix(base.rgb, blurred, uMix);
  }

  if (greenContour > 0.01) {
    finalRgb = mix(finalRgb, vec3(0.14, 0.92, 0.36), greenContour * 0.85);
  }

  gl_FragColor = vec4(finalRgb, base.a);
}`,

  /**
   * Fallback Bloom shader (PostFXComposer executes the 5-level MultiPassBlurEngine pyramid directly).
   */
  Bloom: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float thresh = uP1 / 100.0;
  vec2 invRes = 1.0 / max(vec2(1.0), uResolution);
  float angleOffset = ign(gl_FragCoord.xy) * 6.2831853;
  vec3 glow = vec3(0.0);
  float totalW = 0.0;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 16.0) * (uMode0 > 0.5 ? 24.0 : 14.0);
    float theta = fi * 2.39996323 + angleOffset;
    vec3 c = sampleEdge(tDiffuse, vUv + vec2(cos(theta), sin(theta)) * r * invRes, 0.0).rgb;
    float lum = max(c.r, max(c.g, c.b));
    float w = exp(-0.08 * fi);
    glow += c * smoothstep(thresh, thresh + 0.25, lum) * w;
    totalW += w;
  }
  vec3 outCol = base.rgb + (glow / max(0.0001, totalW)) * uP0;
  gl_FragColor = vec4(mix(base.rgb, outCol, uMix), base.a);
}`,

  /**
   * 24-tap smooth jittered directional Motion Blur driven by Shutter (°) & Samples.
   */
  'Motion blur': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float shutterNorm = clamp(uP0 / 360.0, 0.0, 1.0);
  float blurPx = shutterNorm * 28.0;
  if (blurPx < 0.2) {
    gl_FragColor = base;
    return;
  }
  float jitter = (ign(gl_FragCoord.xy) - 0.5) / 24.0;
  vec2 stepUv = vec2(blurPx / max(1.0, uResolution.x), 0.0);
  vec4 acc = vec4(0.0);
  float totalW = 0.0;
  for (int i = 0; i < 24; i++) {
    float t = ((float(i) + 0.5) / 24.0 - 0.5 + jitter) * 2.0; // -1..1
    float w = exp(-2.2 * t * t);
    acc += sampleEdge(tDiffuse, vUv + stepUv * t, 0.0) * w;
    totalW += w;
  }
  gl_FragColor = mix(base, acc / max(0.0001, totalW), uMix);
}`,

  Vignette: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float d = length((vUv - 0.5) * vec2(1.35, 1.0));
  float vig = smoothstep(0.95, 0.25, d * (0.6 + (uP0 / 100.0) * 0.85));
  gl_FragColor = vec4(mix(base.rgb, base.rgb * vig, uMix), base.a);
}`,
};

