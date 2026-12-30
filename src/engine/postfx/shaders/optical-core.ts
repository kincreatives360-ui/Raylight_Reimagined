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

export const OPTICAL_CORE_SHADERS: Partial<Record<PostEffectId, string>> = {
  'Depth of field': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float dist = length(vUv - 0.5);
  float coc = clamp(dist * (2.2 / max(0.2, uP0)), 0.0, 1.0) * 0.012;
  vec4 acc = base;
  acc += texture2D(tDiffuse, vUv + vec2(coc, 0.0));
  acc += texture2D(tDiffuse, vUv - vec2(coc, 0.0));
  acc += texture2D(tDiffuse, vUv + vec2(0.0, coc));
  acc += texture2D(tDiffuse, vUv - vec2(0.0, coc));
  gl_FragColor = mix(base, acc * 0.2, uMix);
}`,
  Bloom: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float thresh = uP1 / 100.0;
  vec3 glow = vec3(0.0);
  vec2 px = 4.0 / max(vec2(1.0), uResolution);
  for (int x = -2; x <= 2; x++) {
    for (int y = -2; y <= 2; y++) {
      vec3 c = texture2D(tDiffuse, vUv + vec2(float(x), float(y)) * px).rgb;
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      glow += c * smoothstep(thresh, thresh + 0.25, lum);
    }
  }
  vec3 outCol = base.rgb + (glow / 25.0) * uP0 * 1.4;
  gl_FragColor = vec4(mix(base.rgb, outCol, uMix), base.a);
}`,
  'Motion blur': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float blur = (uP0 / 360.0) * 0.015;
  vec4 acc = vec4(0.0);
  for (int i = -3; i <= 3; i++) {
    acc += texture2D(tDiffuse, vUv + vec2(float(i) * blur * 0.3, 0.0));
  }
  gl_FragColor = mix(base, acc / 7.0, uMix);
}`,
  Vignette: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float d = length((vUv - 0.5) * vec2(1.35, 1.0));
  float vig = smoothstep(0.95, 0.25, d * (0.6 + (uP0 / 100.0) * 0.85));
  gl_FragColor = vec4(mix(base.rgb, base.rgb * vig, uMix), base.a);
}`,
};
