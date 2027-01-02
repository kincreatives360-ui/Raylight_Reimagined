import type { ClonerRuntimeState, ClonerStaggerOrder } from '@/engine/cloner/cloner-layout';
import type { AnimationBlock, ClonerArrangeConfig, ClonerArrangeType, LayerNode } from '@/model/project-document';

const VALID_STAGGER_ORDERS = new Set<ClonerStaggerOrder>([
  'In order',
  'Reverse order',
  'From center',
  'From edges',
  'Left to right',
  'Top to bottom',
  'Random',
]);

/**
 * Evaluates Arrange / Effector / Sweep AnimationBlocks onto `target.cloner`
 * and attaches runtime morph/sweep state for `computeClonerInstances`.
 */
export function applyClonerAnimationBlock(
  target: LayerNode,
  block: AnimationBlock,
  eased: number,
  factor: number,
  runtime: ClonerRuntimeState,
  localTimeSec: number,
): void {
  if (!target.cloner || target.cloner.enabled === false) return;
  const end = block.startTime + Math.max(0.001, block.duration);
  // Move-away-from-rest blocks have zero effect before startTime;
  // settle-into-rest blocks begin at the offset state (factor = 1) before startTime.
  if (localTimeSec <= block.startTime && block.direction !== 'settle-into-rest') return;

  const v = block.values;

  if (block.property === 'arrange') {
    const base = target.cloner.arrange;
    const nextArrange: ClonerArrangeConfig = { ...base };

    if (typeof v.toType === 'string' && v.toType !== base.type) {
      nextArrange.type = v.toType as ClonerArrangeType;
    }
    if (typeof v.count === 'number') nextArrange.count = v.count;
    if (typeof v.spacingX === 'number') nextArrange.spacingX = v.spacingX;
    if (typeof v.spacingY === 'number') nextArrange.spacingY = v.spacingY;
    if (typeof v.radius === 'number') nextArrange.radius = v.radius;
    if (typeof v.spread === 'number') nextArrange.spread = v.spread;
    if (typeof v.slide === 'number') nextArrange.slide = v.slide;
    if (typeof v.start === 'number') nextArrange.start = v.start;
    if (typeof v.arc === 'number') nextArrange.arc = v.arc;

    if (localTimeSec >= end) {
      if (block.direction !== 'settle-into-rest') {
        target.cloner.arrange = nextArrange;
      }
      runtime.morphTo = undefined;
      runtime.morphT = undefined;
      return;
    }

    runtime.morphTo = nextArrange;
    runtime.morphT = localTimeSec <= block.startTime ? 1 : block.direction === 'settle-into-rest' ? 1 - eased : eased;
    runtime.stagger = typeof v.stagger === 'number' ? v.stagger : 0;
    const orderStr = typeof v.staggerOrder === 'string' ? (v.staggerOrder as ClonerStaggerOrder) : 'In order';
    runtime.staggerOrder = VALID_STAGGER_ORDERS.has(orderStr) ? orderStr : 'In order';
    return;
  }

  if (block.property === 'effectors') {
    const targetMix = Math.max(0, Math.min(2, Number(v.mix ?? 0) / 100));
    const effectiveFactor = localTimeSec <= block.startTime ? 1 : factor;
    runtime.effectorMix = 1 + (targetMix - 1) * effectiveFactor;
    return;
  }

  if (block.property === 'sweep') {
    if (localTimeSec >= end && factor <= 0.001) {
      runtime.sweep = undefined;
      return;
    }
    runtime.sweep = {
      factor,
      angle: Number(v.angle ?? 0),
      edge: Number(v.edge ?? 60),
      lag: Number(v.lag ?? 35),
      bounce: Number(v.bounce ?? 45),
      moveX: Number(v.moveX ?? 0),
      moveY: Number(v.moveY ?? 0),
      moveZ: Number(v.moveZ ?? 0),
      rotation: Number(v.rotation ?? 0),
      tiltX: Number(v.tiltX ?? 0),
      tiltY: Number(v.tiltY ?? 0),
      scalePct: Number(v.scale ?? 0),
      opacityPct: Number(v.opacity ?? 0),
    };
  }
}
