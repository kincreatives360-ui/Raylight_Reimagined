import { DEFAULT_PHYSICS_SPRING, evaluatePhysicsSpring, evaluateSimpleSpring } from '@/engine/animation/spring';
import type { EasingConfig, EasingPresetName } from '@/model/project-document';

export function selectEasingByName(name: EasingPresetName): EasingConfig {
  if (name === 'Custom bezier') {
    return { kind: 'bezier', x1: 0.33, y1: 1, x2: 0.68, y2: 1, cut: 1 };
  }
  if (name === 'Custom spring') {
    return { kind: 'spring-physics', ...DEFAULT_PHYSICS_SPRING };
  }
  return { kind: 'preset', name };
}

/**
 * All 11 empirically observed Raylight Cubic Bezier Presets.
 */
export const RAYLIGHT_CURVE_PRESETS: ReadonlyArray<{
  name: EasingPresetName;
  bezier: [number, number, number, number];
}> = [
  { name: 'Linear', bezier: [0, 0, 1, 1] },
  { name: 'Ease in', bezier: [0.32, 0, 0.67, 0] },
  { name: 'Ease out', bezier: [0.33, 1, 0.68, 1] },
  { name: 'Ease in and out', bezier: [0.65, 0, 0.35, 1] },
  { name: 'Ease in expo', bezier: [0.7, 0, 0.84, 0] },
  { name: 'Ease out expo', bezier: [0.16, 1, 0.3, 1] },
  { name: 'Ease in back', bezier: [0.36, 0, 0.66, -0.5] },
  { name: 'Ease out back', bezier: [0.34, 1.5, 0.64, 1] },
  { name: 'Ease in and out back', bezier: [0.68, -0.5, 0.32, 1.5] },
  { name: 'Hold', bezier: [1, 0, 1, 0] },
  { name: 'Cut through', bezier: [0.35, 0, 0.65, 1] },
];

export const PRESET_BEZIERS: Partial<Record<EasingPresetName, [number, number, number, number]>> =
  Object.fromEntries(RAYLIGHT_CURVE_PRESETS.map((p) => [p.name, p.bezier]));

export const PRESET_SPRINGS: Partial<
  Record<EasingPresetName, { stiffness: number; damping: number; mass: number; velocity: number }>
> = {
  Gentle: { stiffness: 120, damping: 18, mass: 1, velocity: 0 },
  Quick: { stiffness: 320, damping: 24, mass: 1, velocity: 0 },
  Bouncy: { stiffness: 260, damping: 11, mass: 1, velocity: 0 },
  Slow: { stiffness: 70, damping: 16, mass: 1.2, velocity: 0 },
};

function sampleBezier(u: number, p1: number, p2: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u;
}

function sampleBezierDerivative(u: number, p1: number, p2: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * p1 + 6 * inv * u * (p2 - p1) + 3 * u * u * (1 - p2);
}

function solveBezierY(targetX: number, x1: number, y1: number, x2: number, y2: number): number {
  let u = targetX;
  for (let i = 0; i < 6; i++) {
    const err = sampleBezier(u, x1, x2) - targetX;
    if (Math.abs(err) < 1e-6) break;
    const d = sampleBezierDerivative(u, x1, x2);
    if (Math.abs(d) < 1e-6) break;
    u = Math.min(1, Math.max(0, u - err / d));
  }
  return sampleBezier(u, y1, y2);
}

/**
 * Newton-Raphson Cubic Bezier solver matching Raylight's `Cut` (`0.05..1`, where `1` = full curve,
 * `0.5` = crops at 50% progress and re-normalizes `[0, 0.5]` across `[0, 1]`).
 * Legacy `cut <= 0` is treated as `1.0` (uncut).
 */
export function evaluateCubicBezier(
  rawT: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cut = 1,
): number {
  if (rawT <= 0) return 0;
  if (rawT >= 1) return 1;

  // Hold curve
  if (x1 >= 0.99 && y1 === 0 && x2 >= 0.99 && y2 === 0) return 0;

  const effectiveCut = cut <= 0 ? 1 : Math.min(1, Math.max(0.05, cut));
  const targetX = rawT * effectiveCut;
  const y = solveBezierY(targetX, x1, y1, x2, y2);

  if (effectiveCut >= 0.999) return y;
  const endY = solveBezierY(effectiveCut, x1, y1, x2, y2);
  return Math.abs(endY) > 1e-5 ? y / endY : y;
}

/**
 * Evaluates any Raylight EasingConfig (all 17 presets + Custom Bezier + Simple/Physics Springs).
 */
export function evaluateEasing(
  config: EasingConfig,
  rawProgress: number,
  durationSec = 1.0,
): number {
  const t = Math.min(1, Math.max(0, rawProgress));
  if (t <= 0) return 0;
  if (config.kind === 'spring-simple') {
    return evaluateSimpleSpring(t, config, durationSec);
  }
  if (t >= 1) return 1;

  if (config.kind === 'bezier') {
    return evaluateCubicBezier(t, config.x1, config.y1, config.x2, config.y2, config.cut);
  }
  if (config.kind === 'spring-physics') {
    return evaluatePhysicsSpring(t, config, durationSec);
  }

  if (config.name === 'Hold') return 0;
  if (config.name === 'Cut through') {
    // Mid-block jump discontinuity (0..0.5 -> 0..0.25, then jumps 0.25 -> 0.75..1.0)
    const eased = evaluateCubicBezier(t, 0.35, 0, 0.65, 1, 1);
    return t < 0.5 ? eased * 0.5 : 0.5 + eased * 0.5;
  }

  const spring = PRESET_SPRINGS[config.name];
  if (spring) return evaluatePhysicsSpring(t, spring, durationSec);

  const bez = PRESET_BEZIERS[config.name];
  if (bez) {
    return evaluateCubicBezier(t, bez[0], bez[1], bez[2], bez[3], 1);
  }

  return t;
}

/**
 * Generates Raylight's normalized `viewBox="0 0 100 100"` SVG path string for timeline blocks:
 * - Always plots progress `0 -> 1` (`y: 100 -> 0`) independent of `Direction`
 * - Auto-scales overshoot (e.g. `Bouncy` spring / `Back` curves) so peak overshoot lands cleanly inside `[0, 100]`
 * - Emits vertical mid-block jump (`L50 75 L50 25`) for `Cut through`.
 */
export function buildNormalizedEasingPath(
  easing: EasingConfig,
  durationSec = 1,
  samples = 48,
): string {
  if (easing.kind === 'preset' && easing.name === 'Cut through') {
    const pts: string[] = [];
    const half = Math.floor(samples / 2);
    for (let i = 0; i <= half; i++) {
      const u = (i / half) * 0.5;
      const e = evaluateCubicBezier(u, 0.35, 0, 0.65, 1, 1);
      const x = (u * 100).toFixed(2);
      const y = (100 - e * 50).toFixed(2);
      pts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);
    }
    pts.push('L50,25');
    for (let i = 1; i <= half; i++) {
      const u = 0.5 + (i / half) * 0.5;
      const e = evaluateCubicBezier(u, 0.35, 0, 0.65, 1, 1);
      const x = (u * 100).toFixed(2);
      const y = (50 - e * 50).toFixed(2);
      pts.push(`L${x},${y}`);
    }
    return pts.join(' ');
  }

  const values: number[] = [];
  let minY = 0;
  let maxY = 1;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const v = evaluateEasing(easing, u, durationSec);
    values.push(v);
    if (v < minY) minY = v;
    if (v > maxY) maxY = v;
  }

  const span = Math.max(1e-4, maxY - minY);
  return values
    .map((v, i) => {
      const x = ((i / samples) * 100).toFixed(2);
      const norm = (v - minY) / span;
      const y = (100 - norm * 100).toFixed(2);
      return `${i === 0 ? 'M' : 'L'}${x},${y}`;
    })
    .join(' ');
}
