import type { BackgroundShaderId, CompBackground } from '@/model/project-document';

export interface ShaderParamSpec {
  key: string;
  label: string;
  unit: string;
  defaultValue: number;
  min: number;
  max: number;
  step?: number;
}

export interface BackgroundShaderDefinition {
  id: BackgroundShaderId;
  defaultColor?: string;
  defaultAccent?: string;
  defaultPalette?: string[];
  params: ShaderParamSpec[];
  fragmentShader: string;
}

/** Fallback 5-stop palette shared by WebGL2 and WebGPU/TSL background hosts. */
export const DEFAULT_BG_PALETTE: readonly string[] = [
  '000102',
  '2E6BE6',
  '7C3AED',
  'EC4899',
  '06B6D4',
];

const HEX_RGB_RE = /^([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Normalizes a hex color string to `#RGB`/`#RRGGBB`, falling back on nullish/empty/invalid input. */
export function normalizeBgHex(hex: string | undefined, fallback = '000102'): string {
  const clean = (hex ?? '').replace(/^#/, '').trim();
  const fb = fallback.replace(/^#/, '').trim();
  return `#${HEX_RGB_RE.test(clean) ? clean : HEX_RGB_RE.test(fb) ? fb : '000102'}`;
}

export interface ResolvedBgShaderUniforms {
  speed: number;
  color: string;
  accent: string;
  palette: [string, string, string, string, string];
  params: [number, number, number, number];
  angle: number;
}

function finiteOr(raw: unknown, fallback: number): number {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === 'string' && raw.trim().length === 0) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Single source of truth for syncing background shader uniforms on both WebGL2 and WebGPU/TSL hosts.
 * Always resolves every color, palette slot, numeric param, speed, and angle back to shader defaults
 * whenever values are cleared, empty, or non-finite so the GPU never keeps stale uniforms.
 */
export function resolveBgShaderUniforms(
  def: BackgroundShaderDefinition,
  background: Extract<CompBackground, { type: 'shader' }>,
): ResolvedBgShaderUniforms {
  const params = background.params ?? {};
  const colorRaw = typeof params.color === 'string' ? params.color : undefined;
  const accentRaw = typeof params.accent === 'string' ? params.accent : undefined;
  const activePalette =
    background.palette && background.palette.length > 0
      ? background.palette
      : (def.defaultPalette ?? DEFAULT_BG_PALETTE);
  const lastPaletteHex = activePalette[activePalette.length - 1];

  const palette: [string, string, string, string, string] = [
    normalizeBgHex(activePalette[0] ?? lastPaletteHex, def.defaultPalette?.[0] ?? DEFAULT_BG_PALETTE[0]),
    normalizeBgHex(activePalette[1] ?? lastPaletteHex, def.defaultPalette?.[1] ?? DEFAULT_BG_PALETTE[1]),
    normalizeBgHex(activePalette[2] ?? lastPaletteHex, def.defaultPalette?.[2] ?? DEFAULT_BG_PALETTE[2]),
    normalizeBgHex(activePalette[3] ?? lastPaletteHex, def.defaultPalette?.[3] ?? DEFAULT_BG_PALETTE[3]),
    normalizeBgHex(activePalette[4] ?? lastPaletteHex, def.defaultPalette?.[4] ?? DEFAULT_BG_PALETTE[4]),
  ];

  const resolvedParams: [number, number, number, number] = [100, 100, 100, 100];
  let slot = 0;
  let angleDefault = 0;
  for (let i = 0; i < def.params.length; i++) {
    const p = def.params[i];
    if (p.key === 'speed') continue;
    if (p.key === 'angle') {
      angleDefault = Number(p.defaultValue ?? 0);
      continue;
    }
    if (slot < 4) {
      const defVal = Number(p.defaultValue ?? 100);
      resolvedParams[slot] = finiteOr(params[p.key] ?? defVal, defVal);
      slot++;
    }
  }

  return {
    speed: finiteOr(params.speed ?? 1, 1),
    color: normalizeBgHex(colorRaw, def.defaultColor ?? '000102'),
    accent: normalizeBgHex(accentRaw, def.defaultAccent ?? '2E6BE6'),
    palette,
    params: resolvedParams,
    angle: finiteOr(params.angle ?? angleDefault, angleDefault),
  };
}

/** Shared GLSL header (uniforms + noise/rotation helpers) for all 18 background shaders. */
export const COMMON_BG_FRAGMENT_HEADER = /* glsl */ `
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
vec2 rotateAspect(vec2 uv, float deg) {
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  float r = radians(deg);
  float c = cos(r), s = sin(r);
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
}
`;

/** Shared fullscreen quad vertex shader for all 18 Raylight background shaders. */
export const FULLSCREEN_QUAD_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
