import { findGuideLayer, sampleGuidePath3D } from '@/engine/animation/follow-path';
import { findLayerById } from '@/lib/layer-tree-ops';
import type {
  ClonerArrangeConfig,
  ClonerArrangeType,
  ClonerConfig,
  ClonerEffector,
  ClonerFalloff,
  LayerNode,
} from '@/model/project-document';

export interface ClonerInstanceTransform {
  index: number;
  childIndex: number;
  x: number;
  y: number;
  z: number;
  rotation: number;
  tiltX: number;
  tiltY: number;
  scale: number;
  opacity: number;
}

export interface ClonerSweepOverlay {
  factor: number;
  angle: number;
  edge: number;
  lag: number;
  bounce: number;
  moveX: number;
  moveY: number;
  moveZ: number;
  rotation: number;
  tiltX: number;
  tiltY: number;
  scalePct: number;
  opacityPct: number;
}

export type ClonerStaggerOrder =
  | 'In order'
  | 'Reverse order'
  | 'From center'
  | 'From edges'
  | 'Left to right'
  | 'Top to bottom'
  | 'Random';

export interface ClonerRuntimeState {
  morphTo?: ClonerArrangeConfig;
  morphT?: number;
  stagger?: number;
  staggerOrder?: ClonerStaggerOrder;
  sweep?: ClonerSweepOverlay;
  effectorMix?: number;
  localTimeSec?: number;
}

function hash01(seed: number, index: number, channel: number): number {
  const n = Math.sin(seed * 127.1 + index * 311.7 + channel * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function buildShuffledOrder(count: number, seed: number): number[] {
  const arr = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(hash01(seed, i, 29) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function computeArrangePose(
  arrange: ClonerArrangeConfig,
  index: number,
  count: number,
  clonerOrigin: { x: number; y: number; z: number },
  shotLayers?: LayerNode[],
): { x: number; y: number; z: number; rotation: number; tiltX: number; tiltY: number } {
  const type: ClonerArrangeType = arrange.type;

  if (type === 'Columns' || type === 'Grid') {
    const cols = Math.max(1, Math.round(arrange.columns || 4));
    const rows = Math.max(1, Math.ceil(count / cols));
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = (col - (cols - 1) / 2) * arrange.spacingX;
    const y = (row - (rows - 1) / 2) * arrange.spacingY;
    return { x, y, z: 0, rotation: 0, tiltX: 0, tiltY: 0 };
  }

  if (type === 'Circle') {
    const perRing = Math.max(1, Math.round(arrange.perRing || count));
    const ringIdx = Math.floor(index / perRing);
    const inRingIdx = index % perRing;
    const itemsInThisRing = Math.min(perRing, count - ringIdx * perRing);
    const arcRad = (arrange.arc * Math.PI) / 180;
    const startRad = ((arrange.start + ringIdx * arrange.twist) * Math.PI) / 180;
    const denom = arrange.arc >= 359.5 ? Math.max(1, itemsInThisRing) : Math.max(1, itemsInThisRing - 1);
    const theta = startRad + (inRingIdx / denom) * arcRad;
    const r = arrange.radius + ringIdx * arrange.gap;
    const x = Math.cos(theta) * r;
    const y = Math.sin(theta) * r;
    const rotDeg = arrange.facing === 'Point out' ? (theta * 180) / Math.PI + 90 : 0;
    return { x, y, z: 0, rotation: rotDeg, tiltX: 0, tiltY: 0 };
  }

  if (type === 'Sphere') {
    const n = Math.max(1, count);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const yNorm = 1 - ((index + 0.5) / n) * 2;
    const rAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const theta = goldenAngle * index + Math.max(0, arrange.frontCount - 1) * 0.45;
    const x = Math.cos(theta) * rAtY * arrange.radius;
    const y = yNorm * arrange.radius;
    const z = Math.sin(theta) * rAtY * arrange.radius;
    let tiltX = 0;
    let tiltY = 0;
    if (arrange.facing === 'Face out' || arrange.facing === 'Face in') {
      const sign = arrange.facing === 'Face in' ? -1 : 1;
      tiltY = ((Math.atan2(x, Math.max(1e-4, Math.abs(z) + 0.001)) * 180) / Math.PI) * sign;
      tiltX = ((-Math.asin(Math.max(-1, Math.min(1, yNorm))) * 180) / Math.PI) * sign;
    }
    return { x, y, z, rotation: 0, tiltX, tiltY };
  }

  // Path mode: sample target guide layer
  if (arrange.pathLayerId && shotLayers && shotLayers.length > 0) {
    const guide = findGuideLayer(shotLayers, arrange.pathLayerId);
    if (guide) {
      const denom = Math.max(1, count - 1);
      const spreadFrac = arrange.spread / 100;
      const slideFrac = arrange.slide / 100;
      const tNorm = slideFrac + (count > 1 ? (index / denom) * spreadFrac : 0);
      const sample = sampleGuidePath3D(guide, tNorm * 100);
      const rotDeg = arrange.facing === 'Along path' ? sample.rotationDeg : 0;
      return {
        x: sample.x - clonerOrigin.x,
        y: sample.y - clonerOrigin.y,
        z: sample.z - clonerOrigin.z,
        rotation: rotDeg,
        tiltX: 0,
        tiltY: 0,
      };
    }
  }

  // Fallback horizontal spread if no guide is linked yet
  const denom = Math.max(1, count - 1);
  const x = count > 1 ? (index / denom - 0.5) * arrange.radius * 2 * (arrange.spread / 100) : 0;
  return { x, y: 0, z: 0, rotation: 0, tiltX: 0, tiltY: 0 };
}

function computeStaggerU(
  order: ClonerStaggerOrder,
  index: number,
  count: number,
  pose: { x: number; y: number },
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  seed: number,
): number {
  const denom = Math.max(1, count - 1);
  const u = count > 1 ? index / denom : 0;
  switch (order) {
    case 'Reverse order':
      return 1 - u;
    case 'From center':
      return Math.abs(u * 2 - 1);
    case 'From edges':
      return 1 - Math.abs(u * 2 - 1);
    case 'Left to right': {
      const spanX = Math.max(1e-4, bounds.maxX - bounds.minX);
      return clamp01((pose.x - bounds.minX) / spanX);
    }
    case 'Top to bottom': {
      const spanY = Math.max(1e-4, bounds.maxY - bounds.minY);
      return clamp01((pose.y - bounds.minY) / spanY);
    }
    case 'Random':
      return hash01(seed, index, 43);
    case 'In order':
    default:
      return u;
  }
}

function computeFalloffWeight(
  falloff: ClonerFalloff,
  index: number,
  count: number,
  xPos: number,
  yPos: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  seed: number,
): number {
  const denom = Math.max(1, count - 1);
  const u = count > 1 ? index / denom : 1;
  switch (falloff) {
    case 'In order':
      return u;
    case 'Reverse order':
      return 1 - u;
    case 'From center':
      return 1 - Math.abs(u * 2 - 1);
    case 'From edges':
      return Math.abs(u * 2 - 1);
    case 'Left to right': {
      const spanX = Math.max(1e-4, bounds.maxX - bounds.minX);
      return clamp01((xPos - bounds.minX) / spanX);
    }
    case 'Top to bottom': {
      const spanY = Math.max(1e-4, bounds.maxY - bounds.minY);
      return clamp01(1 - (yPos - bounds.minY) / spanY);
    }
    case 'Random':
      return hash01(seed, index, 53);
    case 'All equally':
    default:
      return 1;
  }
}

function applyEffector(
  inst: ClonerInstanceTransform,
  eff: ClonerEffector,
  count: number,
  seed: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  localTimeSec: number,
  mix: number,
  clonerOrigin: { x: number; y: number; z: number },
  shotLayers?: LayerNode[],
): void {
  if (!eff.enabled || mix <= 0.0001) return;
  const w = computeFalloffWeight(eff.falloff, inst.index, count, inst.x, inst.y, bounds, seed) * mix;

  switch (eff.type) {
    case 'Scatter': {
      const spread = eff.scatter ?? 0;
      const zSpread = eff.z ?? 0;
      const rotSpread = eff.rotation ?? 0;
      inst.x += (hash01(seed, inst.index, 1) * 2 - 1) * spread * w;
      inst.y += (hash01(seed, inst.index, 2) * 2 - 1) * spread * w;
      inst.z += (hash01(seed, inst.index, 3) * 2 - 1) * zSpread * w;
      inst.rotation += (hash01(seed, inst.index, 4) * 2 - 1) * rotSpread * w;
      return;
    }
    case 'Twist': {
      inst.rotation += (eff.rotation ?? 45) * w;
      inst.tiltY += (eff.tilt ?? 15) * w;
      return;
    }
    case 'Depth': {
      inst.z += (eff.z ?? 0) * w;
      return;
    }
    case 'Scale': {
      const targetScale = Math.max(0, (eff.size ?? 100) / 100);
      inst.scale *= lerp(1, targetScale, w);
      return;
    }
    case 'Fade': {
      const targetOpacity = clamp01((eff.opacity ?? 20) / 100);
      inst.opacity *= lerp(1, targetOpacity, w);
      return;
    }
    case 'Wave': {
      const amp = eff.amplitude ?? 48;
      const freq = eff.frequency ?? 1.5;
      const spd = eff.speed ?? 1;
      const rad = ((eff.angle ?? 0) * Math.PI) / 180;
      const phase = (inst.x * Math.cos(rad) + inst.y * Math.sin(rad)) * 0.01 * freq + localTimeSec * spd * Math.PI * 2;
      const offset = Math.sin(phase) * amp * w;
      inst.y += offset * Math.cos(rad);
      inst.x -= offset * Math.sin(rad);
      return;
    }
    case 'Depth wave': {
      const zAmp = eff.z ?? 120;
      const freq = eff.frequency ?? 1.5;
      const spd = eff.speed ?? 1;
      const phase = (inst.x + inst.y) * 0.01 * freq + localTimeSec * spd * Math.PI * 2;
      inst.z += Math.sin(phase) * zAmp * w;
      return;
    }
    case 'Ripple': {
      const amp = eff.amplitude ?? 42;
      const freq = eff.frequency ?? 2;
      const spd = eff.speed ?? 1.2;
      const dist = Math.hypot(inst.x, inst.y);
      const wave = Math.sin(dist * 0.015 * freq - localTimeSec * spd * Math.PI * 2);
      inst.z += wave * amp * w;
      inst.scale *= 1 + wave * 0.08 * w;
      return;
    }
    case 'Wander': {
      const spread = eff.scatter ?? 36;
      const rotAmt = eff.rotation ?? 10;
      const spd = eff.speed ?? 1;
      const p1 = hash01(seed, inst.index, 11) * Math.PI * 2 + localTimeSec * spd * 1.9;
      const p2 = hash01(seed, inst.index, 12) * Math.PI * 2 + localTimeSec * spd * 1.5;
      inst.x += Math.sin(p1) * spread * w;
      inst.y += Math.cos(p2) * spread * w;
      inst.rotation += Math.sin(p1 * 0.7 + p2 * 0.5) * rotAmt * w;
      return;
    }
    case 'Sweep in': {
      const edge = clamp01((eff.edge ?? 60) / 100);
      const denom = Math.max(1, count - 1);
      const u = count > 1 ? inst.index / denom : 0;
      const sweepAmt = clamp01((1 - u) * (1 - edge * 0.5));
      const targetScale = Math.max(0, (eff.size ?? 0) / 100);
      const targetOpacity = clamp01((eff.opacity ?? 0) / 100);
      inst.scale *= lerp(1, targetScale, sweepAmt * w);
      inst.opacity *= lerp(1, targetOpacity, sweepAmt * w);
      return;
    }
    case 'Push forward': {
      const radius = Math.max(16, eff.radius ?? 220);
      const dist = Math.hypot(inst.x, inst.y);
      const proximity = clamp01(1 - dist / radius);
      inst.z += (eff.z ?? 140) * proximity * w;
      return;
    }
    case 'Follow a layer': {
      const target = eff.targetLayerId && shotLayers ? findLayerById(shotLayers, eff.targetLayerId) : null;
      const tx = target ? target.transform.x - clonerOrigin.x : 0;
      const ty = target ? target.transform.y - clonerOrigin.y : 0;
      const radius = Math.max(16, eff.radius ?? 260);
      const dist = Math.hypot(inst.x - tx, inst.y - ty);
      const proximity = clamp01(1 - dist / radius);
      inst.z += (eff.z ?? 90) * proximity * w;
      const targetScale = Math.max(0.1, (eff.size ?? 125) / 100);
      inst.scale *= lerp(1, targetScale, proximity * w);
      return;
    }
  }
}

export function computeClonerInstances(
  clonerLayer: LayerNode,
  shotLayers?: LayerNode[],
  runtime?: ClonerRuntimeState,
): ClonerInstanceTransform[] {
  const cfg: ClonerConfig | undefined = clonerLayer.cloner;
  if (!cfg || cfg.enabled === false) return [];

  const children = clonerLayer.children ?? [];
  const childCount = children.length;
  const count = Math.max(1, Math.min(200, Math.round(cfg.arrange.count)));
  const origin = {
    x: clonerLayer.transform.x,
    y: clonerLayer.transform.y,
    z: clonerLayer.transform.z,
  };
  const shuffled = cfg.arrange.order === 'Shuffled' ? buildShuffledOrder(count, cfg.seed) : null;

  // Precompute base poses so spatial stagger orders (Left to right, Top to bottom) have exact bounds
  const basePoses = Array.from({ length: count }, (_, i) => {
    const orderIdx =
      cfg.arrange.order === 'Reverse order'
        ? count - 1 - i
        : cfg.arrange.order === 'Shuffled' && shuffled
          ? shuffled[i]
          : cfg.arrange.order === 'Random'
            ? Math.floor(hash01(cfg.seed, i, 9) * count)
            : i;
    return {
      orderIdx,
      pose: computeArrangePose(cfg.arrange, orderIdx, count, origin, shotLayers),
    };
  });

  const baseBounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const bp of basePoses) {
    if (bp.pose.x < baseBounds.minX) baseBounds.minX = bp.pose.x;
    if (bp.pose.x > baseBounds.maxX) baseBounds.maxX = bp.pose.x;
    if (bp.pose.y < baseBounds.minY) baseBounds.minY = bp.pose.y;
    if (bp.pose.y > baseBounds.maxY) baseBounds.maxY = bp.pose.y;
  }

  const instances: ClonerInstanceTransform[] = [];
  for (let i = 0; i < count; i++) {
    const { orderIdx, pose: basePose } = basePoses[i];
    let pose = basePose;

    if (runtime?.morphTo && typeof runtime.morphT === 'number') {
      const targetPose = computeArrangePose(runtime.morphTo, orderIdx, count, origin, shotLayers);
      let t = runtime.morphT;
      if (runtime.stagger && runtime.stagger > 0 && count > 1) {
        const stagFrac = clamp01(runtime.stagger / 100) * 0.75;
        const u = computeStaggerU(
          runtime.staggerOrder ?? 'In order',
          i,
          count,
          basePose,
          baseBounds,
          cfg.seed,
        );
        const start = u * stagFrac;
        const span = Math.max(0.05, 1 - stagFrac);
        t = clamp01((runtime.morphT - start) / span);
      }
      pose = {
        x: lerp(basePose.x, targetPose.x, t),
        y: lerp(basePose.y, targetPose.y, t),
        z: lerp(basePose.z, targetPose.z, t),
        rotation: lerp(basePose.rotation, targetPose.rotation, t),
        tiltX: lerp(basePose.tiltX, targetPose.tiltX, t),
        tiltY: lerp(basePose.tiltY, targetPose.tiltY, t),
      };
    }

    const childIndex =
      childCount === 0
        ? 0
        : cfg.pick === 'Random'
          ? Math.floor(hash01(cfg.seed, i, 17) * childCount) % childCount
          : i % childCount;

    instances.push({
      index: i,
      childIndex,
      x: pose.x,
      y: pose.y,
      z: pose.z,
      rotation: pose.rotation,
      tiltX: pose.tiltX,
      tiltY: pose.tiltY,
      scale: 1,
      opacity: 1,
    });
  }

  const instBounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const inst of instances) {
    if (inst.x < instBounds.minX) instBounds.minX = inst.x;
    if (inst.x > instBounds.maxX) instBounds.maxX = inst.x;
    if (inst.y < instBounds.minY) instBounds.minY = inst.y;
    if (inst.y > instBounds.maxY) instBounds.maxY = inst.y;
  }

  const effectorMix = runtime?.effectorMix ?? 1;
  const localTimeSec = runtime?.localTimeSec ?? 0;

  for (const eff of cfg.effectors) {
    for (const inst of instances) {
      applyEffector(inst, eff, count, cfg.seed, instBounds, localTimeSec, effectorMix, origin, shotLayers);
    }
  }

  // Apply Sweep animation block if present
  if (runtime?.sweep) {
    const sw = runtime.sweep;
    const rad = (sw.angle * Math.PI) / 180;
    const dirX = Math.cos(rad);
    const dirY = Math.sin(rad);
    let minProj = Infinity;
    let maxProj = -Infinity;
    const projs = instances.map((inst) => {
      const p = inst.x * dirX + inst.y * dirY;
      if (p < minProj) minProj = p;
      if (p > maxProj) maxProj = p;
      return p;
    });
    const span = Math.max(1e-4, maxProj - minProj);
    const edge = Math.max(0.05, clamp01(sw.edge / 100));
    for (let i = 0; i < instances.length; i++) {
      const normP = (projs[i] - minProj) / span;
      const localW = clamp01((sw.factor - normP * (1 - edge)) / edge);
      const inst = instances[i];
      inst.x += sw.moveX * localW;
      inst.y += sw.moveY * localW;
      inst.z += sw.moveZ * localW;
      inst.rotation += sw.rotation * localW;
      inst.tiltX += sw.tiltX * localW;
      inst.tiltY += sw.tiltY * localW;
      inst.scale *= lerp(1, sw.scalePct / 100, localW);
      inst.opacity *= lerp(1, clamp01(sw.opacityPct / 100), localW);
    }
  }

  return instances;
}
