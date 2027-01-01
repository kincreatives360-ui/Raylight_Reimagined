import type { AnimationBlock, LayerNode } from '@/model/project-document';

/**
 * Evaluates Raylight Text-specific animations:
 * `shimmer`, `emphasis`, `counter`, `changeText`, and `text`.
 */
export function applyTextAnimationBlock(
  target: LayerNode,
  block: AnimationBlock,
  eased: number,
  factor: number,
  sourceText = target.typography?.text ?? '',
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
    const nextText = typeof v.text === 'string' ? v.text : sourceText;
    const progress = block.direction === 'settle-into-rest' ? factor : eased;
    if (progress >= 0.5) target.typography.text = nextText;
    else target.typography.text = sourceText;
    return;
  }

  if (block.property === 'emphasis') {
    const pulse = Math.sin(Math.min(1, Math.max(0, eased)) * Math.PI);
    const strength = Math.max(0, Number(v.strength ?? 100)) / 100;
    const style = String(v.style ?? 'Shake');
    if (style === 'Shake') target.transform.x += Math.sin(eased * Math.PI * 8) * 8 * strength * pulse;
    else if (style === 'Pulse') target.transform.scale *= 1 + 0.14 * strength * pulse;
    else if (style === 'Bounce') target.transform.y -= Math.abs(Math.sin(eased * Math.PI * 2)) * 24 * strength * pulse;
    else if (style === 'Flash') target.opacity = Math.min(100, target.opacity + 35 * strength * pulse);
    return;
  }

  if (block.property === 'shimmer') {
    const intensity = Math.max(0, Number(v.intensity ?? 100)) / 100;
    const phase = Math.min(1, Math.max(0, block.direction === 'settle-into-rest' ? factor : eased));
    target.textShimmer = { phase, intensity };
    return;
  }

  if (block.property === 'text') {
    // Progressive character reveal (Typewriter / staggered text animation)
    const full = sourceText;
    const clamped = Math.min(1, Math.max(0, block.direction === 'settle-into-rest' ? factor : eased));
    const count = Math.round(full.length * clamped);
    target.typography.text = full.slice(0, count);
  }
}
