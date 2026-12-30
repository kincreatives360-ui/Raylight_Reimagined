import { GLSL_EDGE_SAMPLER } from '@/engine/postfx/blur-engine';
import type { PostEffectId } from '@/model/project-document';

const HDR = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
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

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

// Maps Raylight Edges combobox index [Mirror=0, Stretch edge=1, Repeat=2, Transparent=3] -> sampleEdge mode
float mapEdgesCombo(float idx) {
  if (idx < 0.5) return 2.0; // Mirror
  if (idx < 1.5) return 0.0; // Stretch edge (Clamp)
  if (idx < 2.5) return 3.0; // Repeat
  return 1.0; // Transparent
}

${GLSL_EDGE_SAMPLER}
`;

export const OPTICAL_LENS_SHADERS: Partial<Record<PostEffectId, string>> = {
  /**
   * Color split: Lens (radial fringe) vs Split (directional along Angle) + Softness multi-tap smoothing.
   * uMode0: 0=Lens, 1=Split; uP0=amount, uP1=softness(%), uP2=angle(°)
   */
  'Color split': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float amt = (uP0 / 100.0) * 0.035;
  vec2 dir;
  if (uMode0 < 0.5) {
    dir = (vUv - 0.5) * amt;
  } else {
    float rad = radians(uP2);
    dir = vec2(cos(rad), sin(rad)) * amt * 0.65;
  }
  float soft = clamp(uP1 / 100.0, 0.0, 1.0);
  vec3 acc = vec3(0.0);
  if (soft < 0.02) {
    acc = vec3(
      sampleEdge(tDiffuse, vUv + dir, 0.0).r,
      base.g,
      sampleEdge(tDiffuse, vUv - dir, 0.0).b
    );
  } else {
    float totalW = 0.0;
    for (int i = 0; i < 6; i++) {
      float f = (float(i) + 0.5) / 6.0;
      float w = 1.0 - abs(f - 0.5);
      vec2 stepD = dir * mix(1.0, f * 1.6, soft);
      acc.r += sampleEdge(tDiffuse, vUv + stepD, 0.0).r * w;
      acc.g += sampleEdge(tDiffuse, vUv + stepD * 0.15, 0.0).g * w;
      acc.b += sampleEdge(tDiffuse, vUv - stepD, 0.0).b * w;
      totalW += w;
    }
    acc /= max(0.0001, totalW);
  }
  gl_FragColor = vec4(mix(base.rgb, acc, uMix), base.a);
}`,
  /**
   * Edge fade with all 4 directional insets (Top=uP0, Bottom=uP1, Left=uP2, Right=uP3).
   */
  'Edge fade': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float topF = uP0 > 0.01 ? smoothstep(0.0, uP0 / 100.0, 1.0 - vUv.y) : 1.0;
  float botF = uP1 > 0.01 ? smoothstep(0.0, uP1 / 100.0, vUv.y) : 1.0;
  float leftF = uP2 > 0.01 ? smoothstep(0.0, uP2 / 100.0, vUv.x) : 1.0;
  float rightF = uP3 > 0.01 ? smoothstep(0.0, uP3 / 100.0, 1.0 - vUv.x) : 1.0;
  float mask = topF * botF * leftF * rightF;
  gl_FragColor = vec4(mix(base.rgb, mix(uColor0, base.rgb, mask), uMix), base.a);
}`,
  /**
   * Lens distortion: uMode0=0 (Pinch, k>0) vs uMode0=1 (Barrel, k<0).
   */
  'Lens distortion': `${HDR}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float signK = uMode0 < 0.5 ? 1.0 : -1.0;
  float k = signK * (uP0 / 180.0) * 0.42;
  vec2 uv = (p * (1.0 + k * dot(p, p))) * 0.5 + 0.5;
  vec4 base = texture2D(tDiffuse, vUv);
  vec4 warped = sampleEdge(tDiffuse, uv, 0.0);
  gl_FragColor = mix(base, warped, uMix);
}`,
  Fisheye: `${HDR}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float d = (uP0 / 100.0) * 0.65;
  vec2 uv = (p * (1.0 + d * r * r)) * 0.5 + 0.5;
  gl_FragColor = mix(texture2D(tDiffuse, vUv), sampleEdge(tDiffuse, uv, 0.0), uMix);
}`,
  /**
   * Fallback Glow shader (PostFXComposer executes the 5-level MultiPassBlurEngine pyramid directly).
   */
  Glow: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float thresh = uP0 / 100.0;
  vec2 invRes = 1.0 / max(vec2(1.0), uResolution);
  float angleOffset = ign(gl_FragCoord.xy) * 6.2831853;
  vec3 acc = vec3(0.0);
  float totalW = 0.0;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 16.0) * max(1.0, uP1 * 0.5);
    float theta = fi * 2.39996323 + angleOffset;
    vec3 c = sampleEdge(tDiffuse, vUv + vec2(cos(theta), sin(theta)) * r * invRes, 0.0).rgb;
    float w = exp(-0.08 * fi);
    acc += max(vec3(0.0), c - thresh) * w;
    totalW += w;
  }
  vec3 energy = (acc / max(0.0001, totalW)) * uColor0 * uP2;
  vec3 blended = uMode0 < 0.5
    ? 1.0 - (1.0 - clamp(base.rgb, 0.0, 1.0)) * (1.0 - clamp(energy, 0.0, 1.0))
    : base.rgb + energy;
  gl_FragColor = vec4(mix(base.rgb, blended, uMix), base.a);
}`,
  /**
   * Fallback Blur shader (PostFXComposer executes MultiPassBlurEngine.renderGaussianBlur directly).
   */
  Blur: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 invRes = 1.0 / max(vec2(1.0), uResolution);
  float angleOffset = ign(gl_FragCoord.xy) * 6.2831853;
  vec4 acc = vec4(0.0);
  float totalW = 0.0;
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 16.0) * max(0.5, uP0);
    float theta = fi * 2.39996323 + angleOffset;
    float w = exp(-1.5 * (fi / 16.0));
    acc += sampleEdge(tDiffuse, vUv + vec2(cos(theta), sin(theta)) * r * invRes, uMode0) * w;
    totalW += w;
  }
  gl_FragColor = mix(base, acc / max(0.0001, totalW), uMix);
}`,
  /**
   * 24-tap Gaussian-weighted smooth directional Streak Blur with Edges support.
   */
  'Streak blur': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  if (uP0 < 0.2) {
    gl_FragColor = base;
    return;
  }
  float rad = radians(uP1);
  vec2 dirUv = vec2(cos(rad), sin(rad)) * (uP0 / max(vec2(1.0), uResolution));
  float edgeMode = mapEdgesCombo(uMode0);
  float jitter = (ign(gl_FragCoord.xy) - 0.5) / 24.0;
  vec4 acc = vec4(0.0);
  float totalW = 0.0;
  for (int i = 0; i < 24; i++) {
    float t = ((float(i) + 0.5) / 24.0 - 0.5 + jitter) * 2.0; // -1..1
    float w = exp(-2.4 * t * t);
    acc += sampleEdge(tDiffuse, vUv + dirUv * t, edgeMode) * w;
    totalW += w;
  }
  gl_FragColor = mix(base, acc / max(0.0001, totalW), uMix);
}`,
};

