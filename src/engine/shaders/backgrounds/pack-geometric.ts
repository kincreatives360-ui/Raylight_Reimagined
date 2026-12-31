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
vec2 rotateUv(vec2 uv, float deg) {
  float r = radians(deg);
  float c = cos(r), s = sin(r);
  vec2 p = uv - 0.5;
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + 0.5;
}
`;

export const GEOMETRIC_SHADERS: BackgroundShaderDefinition[] = [
  {
    id: 'Mosaic',
    defaultColor: 'E9EDF9',
    defaultAccent: 'E8502A',
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'tiles', label: 'Tiles', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'frost', label: 'Frost', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'glow', label: 'Glow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'rim', label: 'Rim', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  float count = max(3.0, 12.0 * (uP0 / 100.0));
  float frost = clamp(uP1 / 100.0, 0.0, 2.0);
  vec2 tileUv = vUv * count;
  vec2 id = floor(tileUv);
  vec2 f = fract(tileUv);
  float h = sin(hash(id) * 6.28 + uTime * 0.8) * 0.5 + 0.5;
  float frostNoise = (hash(floor(vUv * uResolution * 0.5)) - 0.5) * 0.14 * frost;
  vec3 col = mix(uColor, uAccent, clamp((h + frostNoise) * (uP2 / 100.0), 0.0, 1.0));
  float bevelStart = max(0.25, 0.42 - frost * 0.07);
  float rim = smoothstep(bevelStart, 0.5, max(abs(f.x - 0.5), abs(f.y - 0.5)));
  col -= rim * 0.15 * (uP3 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Shift',
    defaultPalette: ['0A0A0F', '1D4ED8', '3B82F6', '93C5FD', '0A0A0F'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'blocks', label: 'Blocks', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'offset', label: 'Offset', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'glow', label: 'Glow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'soft', label: 'Soft', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  float cols = max(2.0, 8.0 * (uP0 / 100.0));
  float colCoord = vUv.x * cols;
  float idx = floor(colCoord);
  float fracX = fract(colCoord);
  float soft = clamp(uP3 / 100.0, 0.0, 2.0);
  float shiftCurr = sin(idx * 1.7 + uTime * 0.7) * 0.25 * (uP1 / 100.0);
  float shiftNext = sin((idx + 1.0) * 1.7 + uTime * 0.7) * 0.25 * (uP1 / 100.0);
  float edgeBlend = soft > 0.01 ? smoothstep(1.0 - min(0.5, soft * 0.25), 1.0, fracX) : 0.0;
  float shift = mix(shiftCurr, shiftNext, edgeBlend);
  float v = clamp(vUv.y + shift, 0.0, 1.0);
  vec3 col = mix(uPalette[0], uPalette[1], v);
  float glowStart = mix(0.62, 0.32, clamp(soft * 0.5, 0.0, 1.0));
  col = mix(col, uPalette[2], smoothstep(glowStart, 1.0, v) * (uP2 / 100.0));
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Line Screen',
    defaultColor: 'F5B82E',
    defaultAccent: 'E8336B',
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'scale', label: 'Scale', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'lines', label: 'Lines', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'sheen', label: 'Sheen', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'angle', label: 'Angle', unit: '°', defaultValue: 28, min: -180, max: 180 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  float sc = max(0.2, uP0 / 100.0);
  vec2 uv = (rotateUv(vUv, uAngle) - 0.5) / sc + 0.5;
  float freq = max(4.0, 32.0 * (uP1 / 100.0));
  float stripe = smoothstep(0.35, 0.65, sin(uv.y * freq + uTime * 1.2) * 0.5 + 0.5);
  vec3 col = mix(uColor, uAccent, stripe);
  col += 0.15 * (uP2 / 100.0) * sin(uv.x * 4.0 - uTime);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Dot Matrix',
    defaultColor: '0B1F24',
    defaultAccent: '6EE7D8',
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'grid', label: 'Grid', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'dots', label: 'Dots', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'beams', label: 'Beams', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'angle', label: 'Angle', unit: '°', defaultValue: 28, min: -180, max: 180 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 uv = rotateUv(vUv, uAngle);
  float g = max(4.0, 24.0 * (uP0 / 100.0));
  vec2 cell = fract(uv * g) - 0.5;
  vec2 id = floor(uv * g);
  float pulse = sin(id.x * 0.35 + id.y * 0.25 - uTime * 2.0) * 0.5 + 0.5;
  float r = 0.28 * (uP1 / 100.0) * (0.4 + 0.6 * pulse);
  float dotMask = smoothstep(r, r - 0.06, length(cell));
  vec3 col = mix(uColor, uAccent, dotMask * (0.5 + 0.5 * (uP2 / 100.0)));
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Voxels',
    defaultColor: '0A0A0B',
    defaultAccent: 'ECEAE3',
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'rows', label: 'Rows', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'scale', label: 'Scale', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'shading', label: 'Shading', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  float rows = max(3.0, 14.0 * (uP0 / 100.0));
  float sc = max(0.2, uP1 / 100.0);
  vec2 gridUv = ((vUv - 0.5) / sc + 0.5) * rows;
  vec2 id = floor(gridUv);
  vec2 f = fract(gridUv);
  float h = sin(id.x * 0.6 + id.y * 0.4 + uTime) * 0.5 + 0.5;
  float shade = mix(1.0, (f.x * 0.4 + f.y * 0.6), uP2 / 100.0);
  vec3 col = mix(uColor, uAccent, h * shade);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Stipple',
    looks: ['Blush', 'Moss', 'Citrus'],
    defaultLook: 'Blush',
    defaultColor: 'FCCBC0',
    defaultAccent: 'C89BD0',
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'scale', label: 'Scale', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'contrast', label: 'Contrast', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'balance', label: 'Balance', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'grain', label: 'Grain', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'angle', label: 'Angle', unit: '°', defaultValue: 0, min: -180, max: 180 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 uv = rotateUv(vUv, uAngle);
  float grad = clamp(uv.y * (uP2 / 100.0) + sin(uv.x * 3.0 + uTime * 0.5) * 0.15, 0.0, 1.0);
  float dither = hash(floor(vUv * uResolution * 0.5 * max(0.2, uP0 / 100.0)));
  float grainAmt = clamp(uP3 / 100.0, 0.0, 2.0);
  float stippled = smoothstep(dither - 0.15, dither + 0.15, grad * (uP1 / 100.0));
  float mask = mix(clamp(grad * (uP1 / 100.0), 0.0, 1.0), stippled, clamp(grainAmt, 0.0, 1.0));
  vec3 col = mix(uColor, uAccent, mask);
  col += (dither - 0.5) * 0.05 * max(0.0, grainAmt - 0.5);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
];
