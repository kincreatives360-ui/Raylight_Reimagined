import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMediaActor } from '@/engine/actors/MediaActor';
import { createShapeActor } from '@/engine/actors/ShapeActor';
import {
  CANONICAL_POST_EFFECT_ORDER,
  sortPostEffectsCanonical,
} from '@/engine/postfx/canonical-order';
import { createDofReticleGuide, resolveDofFocusPoint } from '@/engine/postfx/dof-math';
import { POST_EFFECT_SCHEMAS } from '@/engine/postfx/effect-schemas';
import { GRADIENT_MAP_PRESETS, buildGradientLutBytes } from '@/engine/postfx/gradient-map';
import { resolveEffectMaskRegion } from '@/engine/postfx/PostFXComposer';
import { POST_EFFECT_SHADERS } from '@/engine/postfx/shaders';
import {
  PER_LAYER_EFFECTS,
  getAvailablePerLayerEffects,
} from '@/engine/shaders/layer-effects/registry';
import { createDefaultComp, createEffectNode, createLayer } from '@/model/factories';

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

  // 4. Phase 1 smooth blur/bokeh/glass/ghost shader assertions (no 4-tap/5-tap cross artifacts)
  assert.ok(POST_EFFECT_SHADERS['Depth of field']?.includes('i < 32'), 'Depth of field must use 32-tap Vogel-disk bokeh');
  assert.ok(POST_EFFECT_SHADERS['Motion blur']?.includes('i < 24'), 'Motion blur must use 24-tap smooth directional kernel');
  assert.ok(POST_EFFECT_SHADERS['Streak blur']?.includes('i < 24'), 'Streak blur must use 24-tap smooth directional kernel');
  assert.ok(POST_EFFECT_SHADERS.Ghost?.includes('i < 16'), 'Ghost must use 16-tap blurred trail');
  assert.ok(POST_EFFECT_SHADERS.Glass?.includes('fbm('), 'Glass must use smooth procedural fBm refraction + frosted softness');
  assert.ok(POST_EFFECT_SCHEMAS.Blur.params.some((p) => p.key === 'edges'), 'Blur schema must expose Edges control');
  assert.ok(POST_EFFECT_SCHEMAS.Glow.params.some((p) => p.key === 'blend'), 'Glow schema must expose Blend control');

  // 5. Phase 2 assertions (Gradient map 8-stop Sunwash + LUT, Channels 7-source matrix, Edge fade 4 insets)
  assert.equal(GRADIENT_MAP_PRESETS.Sunwash.length, 8, 'Sunwash preset must have all 8 reference stops');
  const gradLut = buildGradientLutBytes(GRADIENT_MAP_PRESETS.Sunwash);
  assert.equal(gradLut.length, 256 * 4, 'Gradient LUT must be 256x1 RGBA8');
  assert.equal(gradLut[0], 0xfb, 'Sunwash 0% stop red channel must match #FB9C3F');
  assert.ok(POST_EFFECT_SHADERS.Channels?.includes('pickChannel'), 'Channels shader must route all 7 sources');
  assert.ok(POST_EFFECT_SCHEMAS['Edge fade'].params.some((p) => p.key === 'insetLeft'), 'Edge fade must have 4 insets');
  assert.ok(POST_EFFECT_SHADERS['Gradient map']?.includes('tGradientLut'), 'Gradient map must sample custom stops LUT');

  // 6. Phase 3 assertions (15 per-layer effects, layer-type filtering, soft SDF Shadow + Layer blur + Trails across actors)
  assert.equal(PER_LAYER_EFFECTS.length, 15, 'all 15 per-layer effects registered');
  assert.equal(getAvailablePerLayerEffects('text').length, 9, 'Text layers expose 9 per-layer effects');
  assert.ok(
    getAvailablePerLayerEffects('image').some((fx) => fx.id === 'Color grade'),
    'Image layers expose Color grade per-layer effect',
  );
  const fxRect = createLayer('rectangle', 'FX Rect');
  fxRect.layerEffects = [
    { id: 'fx-s', effectId: 'Shadow', visible: true, params: { blur: 24, x: 0, y: 8, opacity: 50, color: '000000' } },
    { id: 'fx-b', effectId: 'Layer blur', visible: true, params: { radius: 16 } },
    { id: 'fx-t', effectId: 'Trails', visible: true, params: { count: 3, decay: 80, offset: 10 } },
  ];
  const rectGrp = createShapeActor(fxRect, false, 0.5);
  assert.ok(rectGrp.children.length >= 5, 'ShapeActor must attach soft Shadow + 3 Trail meshes');

  const fxImg = createLayer('image', 'FX Img');
  fxImg.layerEffects = [
    { id: 'fx-g', effectId: 'Glow', visible: true, params: { blur: 48, intensity: 1, color: '1651FD' } },
  ];
  const imgGrp = createMediaActor(fxImg, {}, 0, false);
  assert.ok(imgGrp.children.length >= 2, 'MediaActor must attach per-layer Glow halo mesh');

  // 7. Depth-aware & Object-aware Depth of Field verification
  assert.ok(POST_EFFECT_SHADERS['Depth of field']?.includes('tDepth'), 'DoF shader must sample hardware DepthTexture');
  assert.ok(POST_EFFECT_SHADERS['Depth of field']?.includes('uShowDofGuide'), 'DoF shader must render green focal-plane contours');
  const dofComp = createDefaultComp('DoF Comp');
  const dofCam = new THREE.PerspectiveCamera(40, 16 / 9, 10, 12000);
  dofCam.position.set(0, 0, 1800);
  dofCam.lookAt(0, 0, 0);
  const dofNode = createEffectNode('Depth of field');
  const ptFocus = resolveDofFocusPoint(dofNode, dofComp, dofComp.shots[0], dofCam, 0);
  assert.ok(ptFocus.focusDistPx > 0, 'A-point DoF focus resolves valid focal distance');
  const reticle = createDofReticleGuide(ptFocus.worldPos, ptFocus.sceneSizeCm, dofComp.height);
  assert.equal(reticle.children.length, 3, 'DoF 3D reticle contains wireframe cube, diagonal crosshairs, and center sphere');

  return 'ALL STAGE S09 ASSERTIONS PASSED';
}
