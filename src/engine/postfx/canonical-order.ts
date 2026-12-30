import type { PostEffectId, PostEffectNode } from '@/model/project-document';

/**
 * Empirically observed canonical post-processing render order in Raylight:
 * Color grade -> Depth of field -> Bloom -> Motion blur -> Vignette -> Color split -> ... -> Edge fade.
 */
export const CANONICAL_POST_EFFECT_ORDER: readonly PostEffectId[] = [
  'Stop motion',
  'Transform',
  'Displace',
  'Glass',
  'Lens distortion',
  'Fisheye',
  'Color grade',
  'Levels',
  'Brightness',
  'Contrast',
  'Saturate',
  'Hue rotate',
  'Grayscale',
  'Sepia',
  'Invert',
  'Tint',
  'Fill',
  'Channels',
  'Gradient map',
  'Atmosphere',
  'Depth of field',
  'Blur',
  'Streak blur',
  'Bloom',
  'Glow',
  'Motion blur',
  'Ghost',
  'Glitch',
  'RGB split',
  'Vignette',
  'Color split',
  'Film grain',
  'Gradient wipe',
  'Edge fade',
] as const;

const ORDER_INDEX = new Map<PostEffectId, number>(
  CANONICAL_POST_EFFECT_ORDER.map((id, idx) => [id, idx]),
);

export function getCanonicalEffectPriority(effectId: PostEffectId): number {
  return ORDER_INDEX.get(effectId) ?? 999;
}

/**
 * Returns a canonically sorted copy of an Effects adjustment layer's effect nodes.
 */
export function sortPostEffectsCanonical(nodes: PostEffectNode[]): PostEffectNode[] {
  return [...nodes].sort(
    (a, b) => getCanonicalEffectPriority(a.effectId) - getCanonicalEffectPriority(b.effectId),
  );
}
