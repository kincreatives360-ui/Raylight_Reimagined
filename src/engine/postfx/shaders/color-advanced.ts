import type { PostEffectId } from '@/model/project-document';

const HDR = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform sampler2D tGradientLut;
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
uniform float uMode2;
uniform float uMode3;
uniform float uFlag0;
uniform vec3 uColor0;
uniform vec3 uColor1;
`;

export const COLOR_ADVANCED_SHADERS: Partial<Record<PostEffectId, string>> = {
  /**
   * Color grade with full Look preset adjustments:
   * uP0=exposure, uP1=saturation(%), uP2=lookContrast, uP3=lookTemp, uP4=lookTint, uP5=lookSatMul
   */
  'Color grade': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec3 c = base.rgb * pow(2.0, uP0);
  c = (c - 0.5) * max(0.05, uP2) + 0.5;
  c.r += uP3 * 0.18;
  c.b -= uP3 * 0.18;
  c.g += uP4 * 0.12;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(lum), c, max(0.0, (uP1 / 100.0) * uP5));
  gl_FragColor = vec4(mix(base.rgb, clamp(c, 0.0, 2.0), uMix), base.a);
}`,

  /**
   * Full Levels: input Black/White/Midtones + Output Black/White + Channel (Color/R/G/B).
   * uP0=black%, uP1=white%, uP2=midtones, uP3=outputBlack%, uP4=outputWhite%, uMode0=channel
   */
  Levels: `${HDR}
float evalLevel(float v, float b, float w, float gamma, float ob, float ow) {
  float n = clamp((v - b) / max(0.005, w - b), 0.0, 1.0);
  n = pow(n, 1.0 / max(0.05, gamma));
  return mix(ob, ow, n);
}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float b = uP0 / 100.0;
  float w = max(b + 0.01, uP1 / 100.0);
  float ob = uP3 / 100.0;
  float ow = uP4 / 100.0;
  vec3 c = base.rgb;
  if (uMode0 < 0.5) {
    c.r = evalLevel(c.r, b, w, uP2, ob, ow);
    c.g = evalLevel(c.g, b, w, uP2, ob, ow);
    c.b = evalLevel(c.b, b, w, uP2, ob, ow);
  } else if (uMode0 < 1.5) {
    c.r = evalLevel(c.r, b, w, uP2, ob, ow);
  } else if (uMode0 < 2.5) {
    c.g = evalLevel(c.g, b, w, uP2, ob, ow);
  } else {
    c.b = evalLevel(c.b, b, w, uP2, ob, ow);
  }
  gl_FragColor = vec4(mix(base.rgb, c, uMix), base.a);
}`,

  /**
   * Custom multi-stop Gradient Map sampling a 256×1 RGBA8 LUT (`tGradientLut`).
   * uP0=blend(%), uP1=shift(%), uP2=spread(%)
   */
  'Gradient map': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float lum = dot(base.rgb, vec3(0.2126, 0.7152, 0.0722));
  float spread = max(0.1, uP2 / 100.0);
  float t = clamp((lum - 0.5) / spread + 0.5 + (uP1 / 100.0), 0.0, 1.0);
  vec4 lut = texture2D(tGradientLut, vec2(t, 0.5));
  float blendAmt = clamp((uP0 / 100.0) * lut.a, 0.0, 1.0);
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, lut.rgb, blendAmt), uMix), base.a);
}`,

  Tint: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float lum = dot(base.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 tinted = mix(uColor0, uColor1, lum);
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, tinted, uP0 / 100.0), uMix), base.a);
}`,

  Fill: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, uColor0, uP0 / 100.0), uMix), base.a);
}`,

  /**
   * Full 7-source Channels router per output channel (R=uMode0, G=uMode1, B=uMode2, A=uMode3).
   * Options: 0=Red, 1=Green, 2=Blue, 3=Alpha, 4=Brightness, 5=Full(1.0), 6=Off(0.0)
   */
  Channels: `${HDR}
float pickChannel(vec4 src, float mode) {
  if (mode < 0.5) return src.r;
  if (mode < 1.5) return src.g;
  if (mode < 2.5) return src.b;
  if (mode < 3.5) return src.a;
  if (mode < 4.5) return dot(src.rgb, vec3(0.2126, 0.7152, 0.0722));
  if (mode < 5.5) return 1.0;
  return 0.0;
}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec4 routed = vec4(
    pickChannel(base, uMode0),
    pickChannel(base, uMode1),
    pickChannel(base, uMode2),
    pickChannel(base, uMode3)
  );
  gl_FragColor = mix(base, routed, uMix);
}`,
};

