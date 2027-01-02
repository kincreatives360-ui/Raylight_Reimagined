import { applyClonerAnimationBlock } from '@/engine/animation/cloner-animations';
import { applyCorePropertyBlock } from '@/engine/animation/core-properties';
import { evaluateEasing } from '@/engine/animation/easing';
import { applyPresetAnimation } from '@/engine/animation/presets';
import { applyProceduralBlock } from '@/engine/animation/procedural';
import { applyTextAnimationBlock } from '@/engine/animation/text-animations';
import { computeClonerInstances, type ClonerRuntimeState } from '@/engine/cloner/cloner-layout';
import { solveAutoLayoutFrame } from '@/engine/layout/auto-layout';
import { isArrangeActive } from '@/lib/layer-tree-ops';
import type { LayerNode } from '@/model/project-document';

/**
 * Pure declarative frame evaluator matching Raylight's Animation Block architecture:
 * - Clones Design rest state
 * - Applies Entrance (`In`) & Exit (`Out`) presets
 * - Composes all `AnimationBlock`s using `Settle into rest (offset -> rest)` vs
 *   `Move away from rest (rest -> offset)` and `Relative` vs `Pinned`.
 */
export function evaluateLayerAtTime(
  layer: LayerNode,
  localTimeSec: number,
  shotLayers?: LayerNode[],
): LayerNode {
  const outsideClip = localTimeSec < layer.clipStart || localTimeSec > layer.clipStart + layer.clipDuration;
  const arrangeOn = isArrangeActive(layer);
  const autoLayoutOn = layer.type === 'frame' && Boolean(layer.autoLayout?.enabled);
  if (!layer.entrance && !layer.exit && layer.animations.length === 0 && !layer.children?.length && !arrangeOn && !autoLayoutOn) {
    return outsideClip ? { ...layer, visible: false } : layer;
  }
  const evaluated: LayerNode = structuredClone(layer);
  const sourceText = layer.typography?.text ?? '';
  const clonerRuntime: ClonerRuntimeState = { localTimeSec };

  // Clip active window check
  if (outsideClip) {
    evaluated.visible = false;
    return evaluated;
  }

  // 1. Entrance & Exit Presets
  if (layer.entrance) {
    applyPresetAnimation(evaluated, layer.entrance, 'in', localTimeSec);
  }
  if (layer.exit) {
    applyPresetAnimation(evaluated, layer.exit, 'out', localTimeSec);
  }

  // 2. Composable Animation Blocks
  for (const block of layer.animations) {
    const end = block.startTime + Math.max(0.001, block.duration);
    let rawProgress: number;
    if (localTimeSec <= block.startTime) rawProgress = 0;
    else if (localTimeSec >= end) rawProgress = 1;
    else rawProgress = (localTimeSec - block.startTime) / Math.max(0.001, block.duration);

    const eased = evaluateEasing(block.easing, rawProgress, block.duration);
    // Settle into rest: starts at rest + offset (factor=1) and settles to rest (factor=0)
    // Move away from rest: starts at rest (factor=0) and moves to rest + offset (factor=1)
    const factor = block.direction === 'settle-into-rest' ? 1 - eased : eased;

    if (
      block.property === 'arrange' ||
      block.property === 'effectors' ||
      block.property === 'sweep'
    ) {
      applyClonerAnimationBlock(evaluated, block, eased, factor, clonerRuntime, localTimeSec);
    } else if (
      block.property === 'wiggle' ||
      block.property === 'followPath' ||
      block.property === 'morphInto'
    ) {
      applyProceduralBlock(evaluated, block, localTimeSec, eased, shotLayers);
    } else if (
      block.property === 'shimmer' ||
      block.property === 'emphasis' ||
      block.property === 'counter' ||
      block.property === 'changeText' ||
      block.property === 'text'
    ) {
      applyTextAnimationBlock(evaluated, block, eased, factor, sourceText);
    } else {
      applyCorePropertyBlock(evaluated, block, factor, eased);
    }
  }

  // Recursively evaluate Group / Frame / Cloner children
  if (evaluated.children) {
    const membersFollow =
      evaluated.type === 'frame'
        ? evaluated.membersFollowAnimation !== false && evaluated.cloner?.membersFollowAnimation !== false
        : evaluated.type === 'cloner'
          ? evaluated.cloner?.membersFollowAnimation !== false
          : true;
    const childTime = !membersFollow ? evaluated.clipStart : localTimeSec;
    evaluated.children = evaluated.children.map((child) => evaluateLayerAtTime(child, childTime, shotLayers));
  }

  if (isArrangeActive(evaluated) && evaluated.cloner) {
    evaluated.clonerInstances = computeClonerInstances(evaluated, shotLayers, clonerRuntime);
  } else if (evaluated.type === 'frame' && evaluated.autoLayout?.enabled) {
    solveAutoLayoutFrame(evaluated);
  }

  return evaluated;
}
