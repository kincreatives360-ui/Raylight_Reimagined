import {
  COMMON_BG_FRAGMENT_HEADER as COMMON_HEADER,
  type BackgroundShaderDefinition,
} from '@/engine/shaders/backgrounds/types';

export const ORGANIC_SHADERS: BackgroundShaderDefinition[] = [
  {
    id: 'Silk',
    defaultColor: '000102',
    defaultAccent: '2E6BE6',
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'waves', label: 'Waves', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'focus', label: 'Focus', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'glow', label: 'Glow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'shine', label: 'Shine', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float waves = max(0.1, uP0 / 100.0);
  float focus = max(0.1, uP1 / 100.0);
  float glow = uP2 / 100.0;
  float shine = uP3 / 100.0;
  float w = sin(p.x * 3.0 * waves + uTime * 0.7 + cos(p.y * 2.4 * waves - uTime * 0.5));
  float ribbon = exp(-abs(p.y * 1.4 - w * 0.45) * (2.5 * focus));
  vec3 col = mix(uColor, uAccent, clamp(ribbon * glow, 0.0, 1.0));
  col += pow(ribbon, 4.0) * 0.35 * shine;
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Mesh Gradient',
    defaultPalette: ['0D1117', '2E6BE6', '7C3AED', 'EC4899', '06B6D4'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'swirl', label: 'Swirl', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'warp', label: 'Warp', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'glow', label: 'Glow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'grain', label: 'Grain', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 uv = vUv;
  float swirl = uP0 / 100.0;
  float warp = uP1 / 100.0;
  uv += 0.15 * warp * vec2(sin(uv.y * 4.0 * swirl + uTime), cos(uv.x * 4.0 * swirl - uTime * 0.8));
  vec3 c1 = mix(uPalette[0], uPalette[1], smoothstep(0.0, 1.0, uv.x));
  vec3 c2 = mix(uPalette[2], uPalette[3], smoothstep(0.0, 1.0, uv.x));
  vec3 col = mix(c1, c2, smoothstep(0.0, 1.0, uv.y));
  col = mix(col, uPalette[4], 0.35 * (uP2 / 100.0) * noise(uv * 3.0 + uTime * 0.3));
  col += (hash(vUv * uResolution + uTime) - 0.5) * 0.04 * (uP3 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Warp',
    defaultPalette: ['09090B', '2563EB', '9333EA', 'F43F5E', '09090B'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'swirl', label: 'Swirl', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'distort', label: 'Distort', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'glow', label: 'Glow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'blend', label: 'Blend', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = vec2((vUv.x - 0.5) * 2.0 * aspect, (vUv.y - 0.5) * 2.0);
  float r = length(p);
  float a = atan(p.y, p.x) + r * 2.5 * (uP0 / 100.0) + uTime * 0.5;
  vec2 q = vec2(cos(a), sin(a)) * r * (1.0 + 0.35 * (uP1 / 100.0) * sin(r * 6.0 - uTime));
  float n = noise(q * 2.5 + uTime * 0.25);
  vec3 col = mix(uPalette[0], uPalette[1], smoothstep(0.2, 0.8, n));
  col = mix(col, uPalette[2], smoothstep(0.4, 0.9, sin(q.x * 3.0) * 0.5 + 0.5) * (uP3 / 100.0));
  col += uPalette[3] * exp(-r * 2.5) * 0.4 * (uP2 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Grain Gradient',
    defaultColor: '08080E',
    defaultPalette: ['1E3A8A', '6D28D9', 'DB2777', 'F59E0B', '08080E'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'scale', label: 'Scale', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'blend', label: 'Blend', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'bleed', label: 'Bleed', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'grain', label: 'Grain', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  float sc = max(0.2, uP0 / 100.0);
  float n = noise(vUv * 2.5 * sc + vec2(uTime * 0.2, -uTime * 0.15));
  vec3 g = mix(uPalette[0], uPalette[1], smoothstep(0.0, 1.0, vUv.x + n * 0.3 * (uP2 / 100.0)));
  g = mix(g, uPalette[2], smoothstep(0.0, 1.0, vUv.y));
  vec3 col = mix(uColor, g, clamp(uP1 / 100.0, 0.0, 1.0));
  col += (hash(vUv * uResolution + fract(uTime)) - 0.5) * 0.08 * (uP3 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Watercolor',
    defaultColor: 'F4EFE6',
    defaultPalette: ['D97757', '6A9BCC', '788C5D', 'C89BD0', 'F4EFE6'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'scale', label: 'Scale', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'bleed', label: 'Bleed', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'pigment', label: 'Pigment', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'paper', label: 'Paper', unit: '%', defaultValue: 100, min: 0, max: 200 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  float sc = max(0.2, uP0 / 100.0);
  float n1 = noise(vUv * 4.0 * sc + uTime * 0.1);
  float n2 = noise(vUv * 8.0 * sc - uTime * 0.08 + n1 * (uP1 / 100.0));
  vec3 wash = mix(uPalette[0], uPalette[1], n1);
  wash = mix(wash, uPalette[2], n2 * 0.6);
  vec3 col = mix(uColor, wash, clamp(0.65 * (uP2 / 100.0), 0.0, 1.0));
  col -= (hash(vUv * uResolution * 0.5) * 0.05) * (uP3 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
  {
    id: 'Flow Light',
    defaultPalette: ['090616', '5B21B6', '8B5CF6', 'C084FC', 'F5D0FE'],
    params: [
      { key: 'speed', label: 'Speed', unit: 'x', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { key: 'scale', label: 'Scale', unit: '%', defaultValue: 100, min: 10, max: 200 },
      { key: 'flow', label: 'Flow', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'layout', label: 'Layout', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'grain', label: 'Grain', unit: '%', defaultValue: 100, min: 0, max: 200 },
      { key: 'angle', label: 'Angle', unit: '°', defaultValue: 28, min: -180, max: 180 },
    ],
    fragmentShader: `${COMMON_HEADER}
void main() {
  vec2 uv = rotateUv(vUv, uAngle);
  float sc = max(0.2, uP0 / 100.0);
  float f = sin(uv.x * 5.0 * sc + uTime * 0.6 * (uP1 / 100.0) + noise(uv * 3.0) * 2.0);
  float band = smoothstep(-0.6, 0.8, f * (uP2 / 100.0));
  vec3 col = mix(uPalette[0], uPalette[1], band);
  col = mix(col, uPalette[2], pow(band, 2.0) * 0.8);
  col += uPalette[3] * pow(band, 5.0) * 0.4;
  col += (hash(vUv * uResolution + uTime) - 0.5) * 0.04 * (uP3 / 100.0);
  gl_FragColor = vec4(col, 1.0);
}`,
  },
];
