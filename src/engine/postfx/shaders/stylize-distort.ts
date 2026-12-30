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

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
`;

export const STYLIZE_DISTORT_SHADERS: Partial<Record<PostEffectId, string>> = {
  'Film grain': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float grain = (hash(floor(vUv * uResolution / max(0.5, uP1)) + fract(uTime)) - 0.5) * 0.18 * (uP0 / 100.0);
  gl_FragColor = vec4(mix(base.rgb, base.rgb + grain, uMix), base.a);
}`,
  Atmosphere: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float haze = clamp((uP0 / 100.0) * (uP1 / 100.0) * 0.45, 0.0, 0.85);
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, uColor0 + 0.15, haze), uMix), base.a);
}`,
  Glitch: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float band = floor(vUv.y * 24.0);
  float n = hash(vec2(band, floor(uTime * max(1.0, uP1) * 8.0)));
  float shift = (n - 0.5) * 0.04 * (uP0 / 100.0) * step(0.75, n);
  vec3 c = vec3(
    texture2D(tDiffuse, vUv + vec2(shift, 0.0)).r,
    base.g,
    texture2D(tDiffuse, vUv - vec2(shift, 0.0)).b
  );
  gl_FragColor = vec4(mix(base.rgb, c, uMix), base.a);
}`,
  Ghost: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 off = vec2(uP1 / max(1.0, uResolution.x), 0.0);
  vec4 trail = texture2D(tDiffuse, vUv - off);
  gl_FragColor = mix(base, mix(base, trail, (uP0 / 100.0)), uMix);
}`,
  'Stop motion': `${HDR}
void main() {
  gl_FragColor = texture2D(tDiffuse, vUv);
}`,
  Displace: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float rad = radians(uP1);
  float n = hash(floor(vUv * 40.0)) - 0.5;
  vec2 off = vec2(cos(rad), sin(rad)) * n * (uP0 / max(1.0, uResolution.x));
  gl_FragColor = mix(base, texture2D(tDiffuse, clamp(vUv + off, 0.0, 1.0)), uMix);
}`,
  Glass: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec2 wave = vec2(sin(vUv.y * 30.0), cos(vUv.x * 30.0)) * (uP0 / max(1.0, uResolution.x)) * 0.4;
  vec4 bent = texture2D(tDiffuse, clamp(vUv + wave, 0.0, 1.0));
  bent.rgb += 0.08 * uP2;
  gl_FragColor = mix(base, bent, uMix);
}`,
  Transform: `${HDR}
void main() {
  vec2 p = vUv - 0.5;
  float a = radians(-uP3);
  float c = cos(a), s = sin(a);
  p = mat2(c, -s, s, c) * p / max(0.05, uP2);
  p -= vec2(uP0, -uP1) / max(vec2(1.0), uResolution);
  gl_FragColor = mix(texture2D(tDiffuse, vUv), texture2D(tDiffuse, clamp(p + 0.5, 0.0, 1.0)), uMix);
}`,
  'RGB split': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float rad = radians(uP1);
  vec2 off = vec2(cos(rad), sin(rad)) * (uP0 / max(1.0, uResolution.x));
  vec3 c = vec3(
    texture2D(tDiffuse, vUv + off).r,
    base.g,
    texture2D(tDiffuse, vUv - off).b
  );
  gl_FragColor = vec4(mix(base.rgb, c, uMix), base.a);
}`,
  'Gradient wipe': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float comp = uP0 / 100.0;
  float soft = max(0.01, uP1 / 100.0);
  float alpha = smoothstep(comp - soft, comp + soft, vUv.x);
  gl_FragColor = vec4(base.rgb * mix(1.0, alpha, uMix), base.a);
}`,
};
