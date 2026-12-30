import { evaluateEasing } from '@/engine/animation/easing';
import type { LayerNode, PresetAnimation } from '@/model/project-document';

/**
 * Evaluates Raylight Entrance (`In`) & Exit (`Out`) presets:
 * `Fade`, `Slide`, `Float`, `Wipe`, `Rack Focus`, `Blur`, `Focus`, `Typewriter`.
 */
export function applyPresetAnimation(
  target: LayerNode,
  preset: PresetAnimation,
  kind: 'in' | 'out',
  localTimeSec: number,
): void {
  const clipStart = target.clipStart;
  const clipEnd = target.clipStart + target.clipDuration;
  const dur = Math.max(0.05, preset.duration);

  let rawT = 1;
  if (kind === 'in') {
    if (localTimeSec >= clipStart + dur) return;
    rawT = (localTimeSec - clipStart) / dur;
  } else {
    if (localTimeSec <= clipEnd - dur) return;
    rawT = 1 - (localTimeSec - (clipEnd - dur)) / dur;
  }

  const p = evaluateEasing(preset.easing, Math.min(1, Math.max(0, rawT)));
  const inv = 1 - p;

  switch (preset.preset) {
    case 'Fade':
      target.opacity *= p;
      return;
    case 'Slide':
      target.opacity *= p;
      target.transform.y += 120 * inv;
      return;
    case 'Float':
      target.opacity *= p;
      target.transform.y += 48 * inv;
      target.transform.scale *= 0.94 + 0.06 * p;
      return;
    case 'Wipe':
      target.opacity *= Math.min(1, p * 1.4);
      return;
    case 'Rack Focus':
    case 'Blur':
    case 'Focus':
      target.opacity *= p;
      target.transform.z -= 180 * inv;
      return;
    case 'Typewriter':
      if (target.typography) {
        const full = target.typography.text;
        const count = Math.round(full.length * p);
        target.typography.text = full.slice(0, count);
      }
      return;
  }
}
