import assert from 'node:assert/strict';
import {
  CANONICAL_POST_EFFECT_ORDER,
  sortPostEffectsCanonical,
} from '@/engine/postfx/canonical-order';
import { POST_EFFECT_SCHEMAS } from '@/engine/postfx/effect-schemas';
import { resolveEffectMaskRegion } from '@/engine/postfx/PostFXComposer';
import { POST_EFFECT_SHADERS } from '@/engine/postfx/shaders';
import { createEffectNode, createLayer } from '@/model/factories';

export function runStageS09Verification() {
  // 1. All 34 Post-FX registered in canonical order, schemas, and GLSL shaders
  assert.equal(CANONICAL_POST_EFFECT_ORDER.length, 34, 'all 34 observed Raylight post-FX present');
  for (const id of CANONICAL_POST_EFFECT_ORDER) {
    assert.ok(POST_EFFECT_SCHEMAS[id], `schema missing for ${id}`);
    assert.ok(POST_EFFECT_SHADERS[id]?.includes('void main()'), `GLSL shader missing for ${id}`);
  }

  // 2. Canonical auto-sort matches observed Raylight insertion order
  const unsorted = [
    createEffectNode('Edge fade'),
    createEffectNode('Vignette'),
    createEffectNode('Motion blur'),
    createEffectNode('Bloom'),
    createEffectNode('Color grade'),
  ];
  const sortedIds = sortPostEffectsCanonical(unsorted).map((e) => e.effectId);
  assert.deepEqual(sortedIds, ['Color grade', 'Bloom', 'Motion blur', 'Vignette', 'Edge fade']);

  // 3. Per-effect maskSource resolution (Everywhere / Center / Edges / Layer)
  assert.equal(resolveEffectMaskRegion('Everywhere', [], 1920, 1080), null);
  assert.equal(resolveEffectMaskRegion('Center', [], 1920, 1080)?.mode, 2);
  assert.equal(resolveEffectMaskRegion('Edges', [], 1920, 1080)?.mode, 3);
  const maskLayer = createLayer('rectangle', 'Mask Rect');
  const layerMask = resolveEffectMaskRegion(maskLayer.id, [maskLayer], 1920, 1080);
  assert.equal(layerMask?.mode, 1);

  return 'ALL STAGE S09 ASSERTIONS PASSED';
}
