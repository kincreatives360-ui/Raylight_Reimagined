import type { ClonerRuntimeState } from '@/engine/cloner/cloner-layout';
import type { AnimationBlock, ClonerArrangeConfig, ClonerArrangeType, LayerNode } from '@/model/project-document';

/**
 * Evaluates Cloner-specific AnimationBlocks (`arrange` and `sweep`) onto `target.cloner`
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
  if (!target.cloner) return;
  const end = block.startTime + Math.max(0.001, block.duration);
  // Future blocks must not overwrite earlier active or completed cloner blocks
  if (localTimeSec <= block.startTime) return;

  const v = block.values;

  if (block.property === 'arrange') {
    const base = target.cloner.arrange;
    const nextArrange: ClonerArrangeConfig = { ...base };

    if (typeof v.toType === 'string' && v.toType !== base.type) {
      nextArrange.type = v.toType as ClonerArrangeType;
    }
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
    runtime.morphT = block.direction === 'settle-into-rest' ? 1 - eased : eased;
    runtime.stagger = typeof v.stagger === 'number' ? v.stagger : 0;
    runtime.staggerOrder =
      v.staggerOrder === 'Reverse order' || v.staggerOrder === 'From edges'
        ? v.staggerOrder
        : 'In order';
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
