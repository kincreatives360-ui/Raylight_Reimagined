import type { PostEffectId } from '@/model/project-document';

const HDR = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform float uMix;
uniform float uP0;
`;

export const COLOR_ADJUSTMENT_SHADERS: Partial<Record<PostEffectId, string>> = {
  Brightness: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  gl_FragColor = vec4(mix(base.rgb, base.rgb * (uP0 / 100.0), uMix), base.a);
}`,
  Contrast: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec3 c = (base.rgb - 0.5) * (uP0 / 100.0) + 0.5;
  gl_FragColor = vec4(mix(base.rgb, c, uMix), base.a);
}`,
  Grayscale: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float g = dot(base.rgb, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, vec3(g), uP0 / 100.0), uMix), base.a);
}`,
  'Hue rotate': `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float a = radians(uP0);
  float c = cos(a), s = sin(a);
  vec3 k = vec3(0.57735);
  vec3 rotated = base.rgb * c + cross(k, base.rgb) * s + k * dot(k, base.rgb) * (1.0 - c);
  gl_FragColor = vec4(mix(base.rgb, rotated, uMix), base.a);
}`,
  Invert: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, 1.0 - base.rgb, uP0 / 100.0), uMix), base.a);
}`,
  Saturate: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float g = dot(base.rgb, vec3(0.299, 0.587, 0.114));
  vec3 s = mix(vec3(g), base.rgb, uP0 / 100.0);
  gl_FragColor = vec4(mix(base.rgb, s, uMix), base.a);
}`,
  Sepia: `${HDR}
void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec3 sep = vec3(
    dot(base.rgb, vec3(0.393, 0.769, 0.189)),
    dot(base.rgb, vec3(0.349, 0.686, 0.168)),
    dot(base.rgb, vec3(0.272, 0.534, 0.131))
  );
  gl_FragColor = vec4(mix(base.rgb, mix(base.rgb, sep, uP0 / 100.0), uMix), base.a);
}`,
};
