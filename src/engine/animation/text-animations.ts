import type { AnimationBlock, LayerNode } from '@/model/project-document';

/**
 * Evaluates Raylight Text-specific animations:
 * `shimmer`, `emphasis`, `counter`, `changeText`, and `text`.
 */
export function applyTextAnimationBlock(
  target: LayerNode,
  block: AnimationBlock,
  eased: number,
): void {
  if (!target.typography) return;
  const v = block.values;

  if (block.property === 'counter') {
    const from = typeof v.from === 'number' ? v.from : 0;
    const to = typeof v.to === 'number' ? v.to : 100;
    const val = Math.round(from + (to - from) * eased);
    target.typography.text = String(val);
    return;
  }

  if (block.property === 'changeText') {
    const nextText = typeof v.text === 'string' ? v.text : target.typography.text;
    if (eased >= 0.5) target.typography.text = nextText;
    return;
  }

  if (block.property === 'emphasis') {
    const pulse = Math.sin(Math.min(1, Math.max(0, eased)) * Math.PI);
    target.transform.scale = target.transform.scale * (1 + 0.14 * pulse);
    return;
  }

  if (block.property === 'shimmer') {
    // Shimmer highlight band modulates specular/opacity brightness cleanly
    const pulse = Math.sin(Math.min(1, Math.max(0, eased)) * Math.PI);
    target.opacity = Math.min(100, target.opacity + pulse * 15);
    return;
  }

  if (block.property === 'text') {
    // Progressive character reveal (Typewriter / staggered text animation)
    const full = target.typography.text;
    const clamped = Math.min(1, Math.max(0, eased));
    const count = Math.round(full.length * clamped);
    target.typography.text = full.slice(0, count);
  }
}
