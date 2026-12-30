import type { PerLayerEffectId } from '@/model/project-document';

export interface PerLayerEffectSpec {
  id: PerLayerEffectId;
  defaults: Record<string, number | string | boolean>;
}

/**
 * Complete registry of all 14 empirically observed Raylight per-layer effects
 * (`Liquid glass` + the 13 `sidebar.effects.add` entries).
 */
export const PER_LAYER_EFFECTS: readonly PerLayerEffectSpec[] = [
  { id: 'Liquid glass', defaults: { frost: 27, refract: 50, disperse: 40, shine: 100 } },
  { id: 'Shadow', defaults: { x: 0, y: 12, blur: 24, spread: 0, color: '000000', opacity: 50 } },
  { id: 'Glow', defaults: { radius: 24, intensity: 1, color: '3B82F6' } },
  { id: 'Bloom', defaults: { intensity: 1, threshold: 75 } },
  { id: 'Backdrop blur', defaults: { radius: 16 } },
  { id: 'Backdrop filters', defaults: { brightness: 100, contrast: 100, saturate: 120 } },
  { id: 'Layer blur', defaults: { radius: 12 } },
  { id: 'Warp', defaults: { amount: 25, frequency: 2 } },
  { id: 'Fabric', defaults: { folds: 6, depth: 30, speed: 1 } },
  { id: 'Screen', defaults: { pixelSize: 4, scanlines: 40 } },
  { id: 'Agent glow', defaults: { intensity: 80, speed: 1, color: '6366F1' } },
  { id: 'Filters', defaults: { brightness: 100, contrast: 100, saturate: 100 } },
  { id: 'Spectrum', defaults: { spread: 50, shift: 0 } },
  { id: 'Trails', defaults: { count: 6, decay: 65, offset: 8 } },
] as const;

export const PER_LAYER_EFFECT_MAP: Record<PerLayerEffectId, PerLayerEffectSpec> = Object.fromEntries(
  PER_LAYER_EFFECTS.map((fx) => [fx.id, fx]),
) as Record<PerLayerEffectId, PerLayerEffectSpec>;
