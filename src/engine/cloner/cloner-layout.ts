import { findGuideLayer, sampleGuidePath3D } from '@/engine/animation/follow-path';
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

export interface ClonerRuntimeState {
  morphTo?: ClonerArrangeConfig;
  morphT?: number;
  stagger?: number;
  staggerOrder?: 'In order' | 'Reverse order' | 'From edges';
  sweep?: ClonerSweepOverlay;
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
    // Fibonacci sphere distribution with configurable Front # bias
    const n = Math.max(1, count);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const yNorm = 1 - ((index + 0.5) / n) * 2;
    const rAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const theta = goldenAngle * index + (Math.max(0, arrange.frontCount - 1) * 0.45);
    const x = Math.cos(theta) * rAtY * arrange.radius;
    const y = yNorm * arrange.radius;
    const z = Math.sin(theta) * rAtY * arrange.radius;
    return { x, y, z, rotation: 0, tiltX: 0, tiltY: 0 };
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
  const x = count > 1 ? ((index / denom) - 0.5) * arrange.radius * 2 * (arrange.spread / 100) : 0;
  return { x, y: 0, z: 0, rotation: 0, tiltX: 0, tiltY: 0 };
}

function computeFalloffWeight(
  falloff: ClonerFalloff,
  index: number,
  count: number,
  yPos: number,
  minY: number,
  maxY: number,
): number {
  const denom = Math.max(1, count - 1);
  const u = count > 1 ? index / denom : 1;
  switch (falloff) {
    case 'In order':
      return u;
    case 'Reverse order':
      return 1 - u;
    case 'From edges':
      return Math.abs(u * 2 - 1);
    case 'Top to bottom': {
      const span = Math.max(1e-4, maxY - minY);
      return clamp01(1 - (yPos - minY) / span);
    }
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
  minY: number,
  maxY: number,
): void {
  if (!eff.enabled) return;
  const w = computeFalloffWeight(eff.falloff, inst.index, count, inst.y, minY, maxY);

  if (eff.type === 'Scatter') {
    const spread = eff.scatter ?? 0;
    const zSpread = eff.z ?? 0;
    const rotSpread = eff.rotation ?? 0;
    inst.x += (hash01(seed, inst.index, 1) * 2 - 1) * spread * w;
    inst.y += (hash01(seed, inst.index, 2) * 2 - 1) * spread * w;
    inst.z += (hash01(seed, inst.index, 3) * 2 - 1) * zSpread * w;
    inst.rotation += (hash01(seed, inst.index, 4) * 2 - 1) * rotSpread * w;
    return;
  }

  if (eff.type === 'Depth') {
    inst.z += (eff.z ?? 0) * w;
    return;
  }

  if (eff.type === 'Scale') {
    const targetScale = Math.max(0, (eff.size ?? 100) / 100);
    inst.scale *= lerp(1, targetScale, w);
    return;
  }

  if (eff.type === 'Sweep in') {
    const edge = clamp01((eff.edge ?? 60) / 100);
    const denom = Math.max(1, count - 1);
    const u = count > 1 ? inst.index / denom : 0;
    const sweepAmt = clamp01((1 - u) * (1 - edge * 0.5));
    const targetScale = Math.max(0, (eff.size ?? 0) / 100);
    const targetOpacity = clamp01((eff.opacity ?? 0) / 100);
    inst.scale *= lerp(1, targetScale, sweepAmt * w);
    inst.opacity *= lerp(1, targetOpacity, sweepAmt * w);
  }
}

export function computeClonerInstances(
  clonerLayer: LayerNode,
  shotLayers?: LayerNode[],
  runtime?: ClonerRuntimeState,
): ClonerInstanceTransform[] {
  const cfg: ClonerConfig | undefined = clonerLayer.cloner;
  if (!cfg) return [];

  const children = clonerLayer.children ?? [];
  const childCount = children.length;
  const count = Math.max(1, Math.min(200, Math.round(cfg.arrange.count)));
  const origin = {
    x: clonerLayer.transform.x,
    y: clonerLayer.transform.y,
    z: clonerLayer.transform.z,
  };

  const instances: ClonerInstanceTransform[] = [];
  for (let i = 0; i < count; i++) {
    const orderIdx =
      cfg.arrange.order === 'Reverse order'
        ? count - 1 - i
        : cfg.arrange.order === 'Random'
          ? Math.floor(hash01(cfg.seed, i, 9) * count)
          : i;

    const basePose = computeArrangePose(cfg.arrange, orderIdx, count, origin, shotLayers);
    let pose = basePose;

    if (runtime?.morphTo && typeof runtime.morphT === 'number') {
      const targetPose = computeArrangePose(runtime.morphTo, orderIdx, count, origin, shotLayers);
      let t = runtime.morphT;
      if (runtime.stagger && runtime.stagger > 0 && count > 1) {
        const stagFrac = clamp01(runtime.stagger / 100) * 0.75;
        const u =
          runtime.staggerOrder === 'Reverse order'
            ? (count - 1 - i) / (count - 1)
            : runtime.staggerOrder === 'From edges'
              ? Math.abs((i / (count - 1)) * 2 - 1)
              : i / (count - 1);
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

  let minY = Infinity;
  let maxY = -Infinity;
  for (const inst of instances) {
    if (inst.y < minY) minY = inst.y;
    if (inst.y > maxY) maxY = inst.y;
  }

  for (const eff of cfg.effectors) {
    for (const inst of instances) {
      applyEffector(inst, eff, count, cfg.seed, minY, maxY);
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
