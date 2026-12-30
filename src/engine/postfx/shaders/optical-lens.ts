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

export const OPTICAL_LENS_SHADERS: Partial<Record<PostEffectId, string>> = {
  'Color split': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 dir = (vUv - 0.5) * (uP0 / 100.0) * 0.04;
  float r = texture2D(tDiffuse, vUv + dir).r;
  float g = base.g;
  float b = texture2D(tDiffuse, vUv - dir).b;
  gl_FragColor = vec4(mix(base.rgb, vec3(r, g, b), uMix), base.a);
}`,
  'Edge fade': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float topF = smoothstep(0.0, max(0.001, uP0 / 100.0), 1.0 - vUv.y);
  float botF = smoothstep(0.0, max(0.001, uP1 / 100.0), vUv.y);
  float mask = topF * botF;
  gl_FragColor = vec4(mix(base.rgb, mix(uColor0, base.rgb, mask), uMix), base.a);
}`,
  'Lens distortion': `${HDR}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float k = (uP0 / 180.0) * 0.35;
  vec2 uv = (p * (1.0 + k * dot(p, p))) * 0.5 + 0.5;
  vec4 base = texture2D(tDiffuse, vUv);
  vec4 warped = texture2D(tDiffuse, clamp(uv, 0.0, 1.0));
  gl_FragColor = mix(base, warped, uMix);
}`,
  Fisheye: `${HDR}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float d = (uP0 / 100.0) * 0.65;
  vec2 uv = (p * (1.0 + d * r * r)) * 0.5 + 0.5;
  gl_FragColor = mix(texture2D(tDiffuse, vUv), texture2D(tDiffuse, clamp(uv, 0.0, 1.0)), uMix);
}`,
  Glow: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float thresh = uP0 / 100.0;
  vec2 px = (uP1 / 12.0) / max(vec2(1.0), uResolution);
  vec3 acc = vec3(0.0);
  for (int i = -2; i <= 2; i++) {
    vec3 c = texture2D(tDiffuse, vUv + vec2(float(i) * px.x, float(i) * px.y)).rgb;
    acc += max(vec3(0.0), c - thresh);
  }
  gl_FragColor = vec4(mix(base.rgb, base.rgb + (acc / 5.0) * uP2, uMix), base.a);
}`,
  Blur: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 px = (uP0 * 0.35) / max(vec2(1.0), uResolution);
  vec4 acc = base * 0.2;
  acc += texture2D(tDiffuse, vUv + vec2(px.x, 0.0)) * 0.2;
  acc += texture2D(tDiffuse, vUv - vec2(px.x, 0.0)) * 0.2;
  acc += texture2D(tDiffuse, vUv + vec2(0.0, px.y)) * 0.2;
  acc += texture2D(tDiffuse, vUv - vec2(0.0, px.y)) * 0.2;
  gl_FragColor = mix(base, acc, uMix);
}`,
  'Streak blur': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float rad = radians(uP1);
  vec2 dir = vec2(cos(rad), sin(rad)) * (uP0 / max(1.0, uResolution.x));
  vec4 acc = vec4(0.0);
  for (int i = -3; i <= 3; i++) {
    acc += texture2D(tDiffuse, vUv + dir * float(i) * 0.4);
  }
  gl_FragColor = mix(base, acc / 7.0, uMix);
}`,
};
