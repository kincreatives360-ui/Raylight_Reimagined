import type { BackgroundShaderDefinition } from '@/engine/shaders/backgrounds/types';

const COMMON_HEADER = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uColor;
uniform vec3 uAccent;
uniform vec3 uPalette[5];
uniform float uP0;
uniform float uP1;
uniform float uP2;
uniform float uP3;
uniform float uAngle;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
vec2 rotateUv(vec2 uv, float deg) {
  float r = radians(deg);
  float c = cos(r), s = sin(r);
  vec2 p = uv - 0.5;
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + 0.5;
}
`;

export const OPTICAL_SHADERS: BackgroundShaderDefinition[] = [
  {
    id: 'Undertones',
    defaultColor: '050506',
    defaultAccent: '4A7DFF',
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'slats', label: 'Slats', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'frost', label: 'Frost', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'glow', label: 'Glow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'fringe', label: 'Fringe', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'angle', label: 'Angle', unit: '°', defaultValue: 28, min: -180, max: 180 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 uv = rotateUv(vUv, uAngle);
  float slats = max(2.0, 18.0 * (uP0 / 100.0));
  float s = fract(uv.x * slats);
  float refracted = uv.y + (s - 0.5) * 0.08 * (uP1 / 100.0);
  float wave = sin(refracted * 4.0 + uTime * 0.6) * 0.5 + 0.5;
  vec3 col = mix(uColor, uAccent, wave * (uP2 / 100.0));
  col.r += 0.08 * (uP3 / 100.0) * smoothstep(0.85, 1.0, s);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Prism',
    defaultColor: '040406',
    defaultPalette: ['3B82F6', '8B5CF6', 'EC4899', 'F59E0B', '10B981'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'rays', label: 'Rays', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'spread', label: 'Spread', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'glow', label: 'Glow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'angle', label: 'Angle', unit: '°', defaultValue: 28, min: -180, max: 180 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 uv = rotateUv(vUv, uAngle) - 0.5;
  float rays = max(1.0, 6.0 * (uP0 / 100.0));
  float beam = exp(-abs(uv.y) * (8.0 / max(0.2, uP1 / 100.0)));
  float spectrum = fract(uv.x * rays * 0.25 + uTime * 0.12);
  vec3 spec = mix(uPalette[0], uPalette[2], spectrum);
  spec = mix(spec, uPalette[4], smoothstep(0.5, 1.0, spectrum));
  vec3 col = uColor + spec * beam * (uP2 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Halo',
    defaultColor: 'F7F4FB',
    defaultPalette: ['7C3AED', '3B82F6', 'EC4899', 'F59E0B', 'F7F4FB'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'size', label: 'Size', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'soft', label: 'Soft', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'glow', label: 'Glow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'grain', label: 'Grain', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 p = vUv - 0.5;
  float r = length(p);
  float targetR = 0.3 * (uP0 / 100.0);
  float ring = exp(-pow((r - targetR) / max(0.05, 0.18 * (uP1 / 100.0)), 2.0));
  float ang = atan(p.y, p.x) / 6.28318 + 0.5 + uTime * 0.08;
  vec3 ringCol = mix(uPalette[0], uPalette[1], sin(ang * 6.28318) * 0.5 + 0.5);
  vec3 col = mix(uColor, ringCol, clamp(ring * (uP2 / 100.0), 0.0, 1.0));
  col += (hash(vUv * uResolution + uTime) - 0.5) * 0.03 * (uP3 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Veil',
    looks: ['Dusk', 'Ember', 'Jade', 'Silver'],
    defaultLook: 'Dusk',
    defaultColor: '050601',
    defaultPalette: ['1E1B4B', '4338CA', '6366F1', 'A5B4FC', '050601'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'scale', label: 'Scale', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'flow', label: 'Flow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'glow', label: 'Glow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'grain', label: 'Grain', unit: '%', defaultValue: 0, min: 0, max: 200 },
      { key: 'angle', label: 'Angle', unit: '°', defaultValue: 0, min: -180, max: 180 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 uv = rotateUv(vUv, uAngle);
  float n = noise(uv * 3.5 * (uP0 / 100.0) + vec2(0.0, uTime * 0.3 * (uP1 / 100.0)));
  vec3 col = mix(uColor, uPalette[1], smoothstep(0.2, 0.85, n) * (uP2 / 100.0));
  col += uPalette[2] * smoothstep(0.6, 1.0, n) * 0.35;
  col += (hash(vUv * uResolution) - 0.5) * 0.04 * (uP3 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Acrylic',
    looks: ['Ember', 'Coral', 'Rust', 'Opal', 'Umber'],
    defaultLook: 'Ember',
    defaultPalette: ['1A0B08', '9A3412', 'EA580C', 'FB923C', 'FED7AA'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'scale', label: 'Scale', unit: '%', defaultValue: 25, min: 5, max: 200 },
      { key: 'flow', label: 'Flow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'layout', label: 'Layout', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'grain', label: 'Grain', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  float sc = max(0.1, (uP0 / 25.0) * 2.5);
  float n = noise(vUv * sc + vec2(uTime * 0.2 * (uP1 / 100.0), 0.0));
  float n2 = noise(vUv * sc * 1.8 - n * (uP2 / 100.0));
  vec3 col = mix(uPalette[0], uPalette[1], smoothstep(0.15, 0.7, n));
  col = mix(col, uPalette[2], smoothstep(0.35, 0.85, n2));
  col += (hash(vUv * uResolution) - 0.5) * 0.04 * (uP3 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Geode',
    defaultPalette: ['0B0A12', '4C1D95', '0EA5E9', 'FDE047', '0B0A12'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'facets', label: 'Facets', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'blur', label: 'Blur', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'light', label: 'Light', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'veins', label: 'Veins', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 p = vUv * (4.0 * max(0.2, uP0 / 100.0));
  float blurAmt = clamp(uP1 / 100.0, 0.0, 2.0);
  float n = noise(p + uTime * 0.15);
  if (blurAmt > 0.05) {
    float spread = blurAmt * 0.22;
    n = (n * 2.0 + noise(p + vec2(spread, 0.0) + uTime * 0.15) + noise(p - vec2(spread, 0.0) + uTime * 0.15)
        + noise(p + vec2(0.0, spread) + uTime * 0.15) + noise(p - vec2(0.0, spread) + uTime * 0.15)) / 6.0;
  }
  float band = sin(n * 18.0 * (uP3 / 100.0)) * 0.5 + 0.5;
  vec3 col = mix(uPalette[0], uPalette[1], n);
  col = mix(col, uPalette[2], band * 0.5 * (uP2 / 100.0));
  float veinEdge = mix(0.94, 0.72, clamp(blurAmt * 0.5, 0.0, 1.0));
  col += uPalette[3] * smoothstep(veinEdge, 1.0, band) * 0.4;
  gl_FragColor = vec4(col, 1.0);
}`,
  },
];
