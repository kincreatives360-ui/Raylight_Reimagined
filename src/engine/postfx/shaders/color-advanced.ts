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
uniform vec3 uColor0;
uniform vec3 uColor1;
`;

export const COLOR_ADVANCED_SHADERS: Partial<Record<PostEffectId, string>> = {
  'Color grade': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec3 c = base.rgb * pow(2.0, uP0);
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(lum), c, uP1 / 100.0);
  gl_FragColor = vec4(mix(base.rgb, c, uMix), base.a);
}`,
  Levels: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float b = uP0 / 100.0;
  float w = max(b + 0.01, uP1 / 100.0);
  vec3 c = clamp((base.rgb - b) / (w - b), 0.0, 1.0);
  c = pow(c, vec3(1.0 / max(0.1, uP2)));
  gl_FragColor = vec4(mix(base.rgb, c, uMix), base.a);
}`,
  'Gradient map': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float lum = clamp(dot(base.rgb, vec3(0.299, 0.587, 0.114)) * (uP2 / 100.0) + (uP1 / 100.0), 0.0, 1.0);
  vec3 mapped = mix(vec3(0.06, 0.08, 0.18), vec3(0.95, 0.65, 0.35), lum);
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, mapped, uP0 / 100.0), uMix), base.a);
}`,
  Tint: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float lum = dot(base.rgb, vec3(0.299, 0.587, 0.114));
  vec3 tinted = mix(uColor0, uColor1, lum);
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, tinted, uP0 / 100.0), uMix), base.a);
}`,
  Fill: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, uColor0, uP0 / 100.0), uMix), base.a);
}`,
  Channels: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  gl_FragColor = mix(base, vec4(base.r, base.g, base.b, base.a), uMix);
}`,
};
