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
  if (preset.enabled === false) return;
  const clipStart = target.clipStart;
  const clipEnd = target.clipStart + target.clipDuration;
  const dur = Math.max(0.05, preset.duration);
  const start = clipStart + (kind === 'in' ? (preset.delay ?? 0) : 0);
  const typewriterDuration = preset.preset === 'Typewriter' && target.typography
    ? Math.max(dur, (target.typography.text.length * Math.max(1, preset.speed ?? 55)) / 1000)
    : dur;
  const activeDuration = typewriterDuration;

  let rawT = 1;
  if (kind === 'in') {
    if (localTimeSec >= start + activeDuration) return;
    rawT = localTimeSec < start ? 0 : (localTimeSec - start) / activeDuration;
  } else {
    if (localTimeSec <= clipEnd - activeDuration) return;
    rawT = 1 - (localTimeSec - (clipEnd - activeDuration)) / activeDuration;
  }

  const p = evaluateEasing(preset.easing, Math.min(1, Math.max(0, rawT)), activeDuration);
  const inv = 1 - p;
  const distance = (preset.distance ?? 1) * 120;

  switch (preset.preset) {
    case 'Fade':
      target.opacity *= p;
      return;
    case 'Slide':
      target.opacity *= p;
      if (preset.direction === 'Slide down') target.transform.y -= distance * inv;
      else if (preset.direction === 'Slide left') target.transform.x += distance * inv;
      else if (preset.direction === 'Slide right') target.transform.x -= distance * inv;
      else target.transform.y += distance * inv;
      return;
    case 'Float':
      target.opacity *= p;
      target.transform.y += 48 * (preset.distance ?? 1) * inv;
      target.transform.scale *= (preset.scale ?? 94) / 100 + (1 - (preset.scale ?? 94) / 100) * p;
      return;
    case 'Wipe':
      target.opacity *= Math.min(1, p * 1.4);
      return;
    case 'Scale':
      target.opacity *= p;
      target.transform.scale *= (preset.scale ?? 92) / 100 + (1 - (preset.scale ?? 92) / 100) * p;
      return;
    case 'Rack Focus':
    case 'Blur':
    case 'Focus':
      target.opacity *= p;
      target.transform.scale *= (preset.scale ?? 92) / 100 + (1 - (preset.scale ?? 92) / 100) * p;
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
