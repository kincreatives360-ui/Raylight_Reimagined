export interface SimpleSpringParams {
  bounce: number; // 0..100 %
  bounces: number; // 1..8
  travel: number; // 0..200 %
  takeoff: number; // 0..100 %
  where: 'start' | 'end' | 'both';
}

export interface PhysicsSpringParams {
  stiffness: number; // e.g. 180
  damping: number; // e.g. 18
  mass: number; // e.g. 1
  velocity: number; // e.g. 0
}

export const DEFAULT_SIMPLE_SPRING: SimpleSpringParams = {
  bounce: 35,
  bounces: 2,
  travel: 100,
  takeoff: 0,
  where: 'end',
};

export const DEFAULT_PHYSICS_SPRING: PhysicsSpringParams = {
  stiffness: 220,
  damping: 18,
  mass: 1,
  velocity: 0,
};

/**
 * Converts Raylight `Simple` spring parameters into `Physics` (stiffness, damping, mass, velocity).
 */
export function simpleSpringToPhysics(simple: SimpleSpringParams): PhysicsSpringParams {
  const b = Math.min(100, Math.max(0, simple.bounce)) / 100;
  const bounces = Math.max(1, simple.bounces);
  const stiffness = Math.round(90 + bounces * 95 + b * 120);
  const zeta = Math.max(0.12, 1.0 - b * 0.78); // damping ratio
  const mass = 1;
  const damping = Math.round(2 * zeta * Math.sqrt(stiffness * mass) * 10) / 10;
  const velocity = Math.round((simple.takeoff / 100) * 12 * 10) / 10;
  return { stiffness, damping, mass, velocity };
}

/**
 * Inverse conversion from `Physics` spring parameters back to `Simple` mode.
 */
export function physicsToSimpleSpring(
  phys: PhysicsSpringParams,
  previous: Pick<SimpleSpringParams, 'travel' | 'where'> = DEFAULT_SIMPLE_SPRING,
): SimpleSpringParams {
  const mass = Math.max(0.1, phys.mass);
  const stiffness = Math.max(10, phys.stiffness);
  const zeta = phys.damping / (2 * Math.sqrt(stiffness * mass));
  const bounce = Math.round(Math.min(100, Math.max(0, ((1.0 - zeta) / 0.78) * 100)));
  const bounces = Math.max(1, Math.min(8, Math.round((stiffness - 90 - (bounce / 100) * 120) / 95)));
  const takeoff = Math.round(Math.min(100, Math.max(0, (phys.velocity / 12) * 100)));
  return { bounce, bounces, travel: previous.travel, takeoff, where: previous.where };
}

/**
 * Analytical damped harmonic oscillator solver for normalized progress t in [0, 1].
 * Returns displacement approaching 1.0 (can overshoot > 1.0 when underdamped).
 */
export function evaluatePhysicsSpring(
  progress: number,
  params: PhysicsSpringParams,
  durationSec = 1.0,
): number {
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;

  const t = progress * Math.max(0.15, durationSec);
  const m = Math.max(0.1, params.mass);
  const k = Math.max(1, params.stiffness);
  const c = Math.max(0.1, params.damping);
  const v0 = params.velocity;

  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  const x0 = -1; // starts at -1 relative to target 0

  if (zeta < 1) {
    // Underdamped (bouncy)
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const A = x0;
    const B = (zeta * w0 * x0 + v0) / wd;
    const displacement = Math.exp(-zeta * w0 * t) * (A * Math.cos(wd * t) + B * Math.sin(wd * t));
    return 1 + displacement;
  }

  if (Math.abs(zeta - 1) < 1e-4) {
    // Critically damped
    const displacement = Math.exp(-w0 * t) * (x0 + (v0 + w0 * x0) * t);
    return 1 + displacement;
  }

  // Overdamped
  const s = Math.sqrt(zeta * zeta - 1);
  const r1 = -w0 * (zeta - s);
  const r2 = -w0 * (zeta + s);
  const c2 = (v0 - r1 * x0) / (r2 - r1);
  const c1 = x0 - c2;
  return 1 + (c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t));
}

export function evaluateSimpleSpring(
  progress: number,
  params: SimpleSpringParams,
  durationSec = 1.0,
): number {
  if (progress <= 0) return 0;
  if (progress >= 1) return params.travel / 100;
  const phys = simpleSpringToPhysics(params);
  let p: number;
  if (params.where === 'start') {
    p = 1 - evaluatePhysicsSpring(1 - progress, phys, durationSec);
  } else if (params.where === 'both') {
    if (progress < 0.5) {
      p = 0.5 * (1 - evaluatePhysicsSpring(1 - progress * 2, phys, durationSec * 0.5));
    } else {
      p = 0.5 + 0.5 * evaluatePhysicsSpring((progress - 0.5) * 2, phys, durationSec * 0.5);
    }
  } else {
    p = evaluatePhysicsSpring(progress, phys, durationSec);
  }
  return p * (params.travel / 100);
}
