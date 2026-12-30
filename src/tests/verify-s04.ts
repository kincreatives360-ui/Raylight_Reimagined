import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDeviceFrameActor } from '@/engine/actors/DeviceFrameActor';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { ALL_STAGING_PRESETS, createStagingActor } from '@/engine/actors/StagingActor';
import { ALL_DEVICE_FRAME_MODELS } from '@/engine/assets/devices/device-specs';
import { createThreeLight, kelvinToColor } from '@/engine/lighting/LightActor';
import { ALL_ROOM_ENVIRONMENTS } from '@/engine/lighting/RoomEnvironment';
import { createLiquidGlassMaterial } from '@/engine/shaders/layer-effects/LiquidGlass';
import { PER_LAYER_EFFECTS } from '@/engine/shaders/layer-effects/registry';
import { formatTypographyText } from '@/engine/text/TextLayoutEngine';
import { ALL_BLEND_MODES, applyBlendMode } from '@/engine/webgl/BlendModes';
import { buildShotScene } from '@/engine/webgl/SceneGraphBuilder';
import { createDefaultComp, createDefaultLight, createLayer } from '@/model/factories';

export function runStageS04Verification() {
  // 1. Extruded 3D Shape Geometry (F-029)
  const flatRect = buildShapeGeometry('rectangle', 100, 100, 100, 0);
  const extrudedRect = buildShapeGeometry('rectangle', 100, 100, 100, 24);
  assert.ok(extrudedRect.attributes.position.count > flatRect.attributes.position.count, 'Depth D > 0 extrudes 3D geometry');

  // 2. Typography formatting (F-030)
  const textLayer = createLayer('text');
  assert.ok(textLayer.typography);
  textLayer.typography.text = 'hello world\nsecond line';
  textLayer.typography.textCase = 'Title case';
  textLayer.typography.listStyle = 'Numbered list';
  assert.equal(formatTypographyText(textLayer.typography), '1. Hello World\n2. Second Line');

  // 3. All 8 Device Frames (F-032)
  assert.equal(ALL_DEVICE_FRAME_MODELS.length, 8);
  const imgLayer = createLayer('image');
  if (imgLayer.deviceFrame) {
    imgLayer.deviceFrame.enabled = true;
    imgLayer.deviceFrame.model = 'MacBook';
  }
  const macbook = createDeviceFrameActor(imgLayer, {});
  assert.ok(macbook.children.length >= 3, 'MacBook has chassis + screen + keyboard base');

  // 4. Staging (3), Room (6 HDRIs), Kelvin & 4 Lights (F-033, F-034)
  assert.equal(ALL_STAGING_PRESETS.length, 3);
  assert.equal(ALL_ROOM_ENVIRONMENTS.length, 6);
  for (const preset of ALL_STAGING_PRESETS) {
    assert.ok(createStagingActor(preset).children.length > 0);
  }
  const warm = kelvinToColor(3000);
  const cool = kelvinToColor(10000);
  assert.ok(warm.r > warm.b, '3000K is warm red/amber');
  assert.ok(cool.b >= cool.r, '10000K is cool blue');
  for (const lightType of ['Spot', 'Point', 'Area', 'Sun'] as const) {
    assert.ok(createThreeLight(createDefaultLight(lightType)) !== null);
  }

  // 5. All 7 Blend Modes & 15 Per-Layer Effects incl. Liquid Glass & Image Color Grade (F-036, F-037)
  assert.equal(ALL_BLEND_MODES.length, 7);
  const testMat = new THREE.MeshBasicMaterial();
  for (const mode of ALL_BLEND_MODES) applyBlendMode(testMat, mode);
  assert.equal(PER_LAYER_EFFECTS.length, 15);
  const lg = createLiquidGlassMaterial({ frost: 27, refract: 50, disperse: 40, shine: 100 });
  assert.ok(lg.transmission > 0.7 && lg.dispersion > 1, 'Liquid glass physical transmission & dispersion configured');

  // 6. Full Shot 1 Scene Graph (iPhone + Liquid Glass + Spot Light + Room Studio)
  const comp = createDefaultComp('Comp 1');
  const scene = buildShotScene(comp, 0, {});
  assert.ok(scene.children.length >= 4, 'Scene contains Room lights, Spot light, and Shot 1 layers');

  return 'ALL STAGE S04 ASSERTIONS PASSED';
}
