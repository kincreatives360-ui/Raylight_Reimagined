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
import { nativeEffect } from '@/engine/webgpu/native-effects';
import { createNativeBlur } from '@/engine/webgpu/native-blur';
import { nativeGrade } from '@/engine/webgpu/native-grade';
import { POST_EFFECT_SCHEMAS } from '@/engine/postfx/effect-schemas';
import { createDefaultComp, createDefaultLight, createEffectNode, createLayer } from '@/model/factories';
import type { PostEffectId } from '@/model/project-document';
import { createDefaultGrade, type HueCurveMode } from '@/stores/video-grade-store';
import { parseCubeLut } from '@/engine/postfx/lut-parser';
import type { rtt } from 'three/tsl';
import { float, uniform, vec2, vec4 } from 'three/tsl';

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

  // Every authored effect must be able to construct its native node graph.
  const input = vec4(0.4, 0.5, 0.6, 1);
  for (const id of Object.keys(POST_EFFECT_SCHEMAS) as PostEffectId[]) {
    const textures: THREE.Texture[] = [];
    const result = nativeEffect(createEffectNode(id), {
      input, sample: () => input, texel: vec2(1 / 1920, 1 / 1080), time: uniform(0),
      source: () => input, blur: createNativeBlur(() => () => input, vec2(1 / 1920, 1 / 1080)),
      textures, depth: float(100), sampleDepth: () => float(100),
      near: 10, far: 12000, focus: float(100), lens: 39, sceneSize: 423.04, height: 1080, pixelRatio: 1,
    });
    assert.ok(result, `Native node graph for ${id}`);
    textures.forEach((texture) => texture.dispose());
  }

  // Exercise every selector option and the full grading path, including owned GPU resources.
  for (const id of Object.keys(POST_EFFECT_SCHEMAS) as PostEffectId[]) {
    for (const control of POST_EFFECT_SCHEMAS[id].params) {
      if (control.kind !== 'select') continue;
      for (const option of control.options) {
        const fx = createEffectNode(id);
        fx.params[control.key] = option;
        const textures: THREE.Texture[] = [];
        const texel = vec2(1 / 1920, 1 / 1080);
        assert.ok(nativeEffect(fx, {
          input, sample: () => input, source: () => input,
          blur: createNativeBlur(() => () => input, texel), texel, time: uniform(0),
          textures, depth: float(100), sampleDepth: () => float(100),
          near: 10, far: 12000, focus: float(100), lens: 39, sceneSize: 423.04, height: 1080, pixelRatio: 2,
        }), `${id}: ${option}`);
        textures.forEach((texture) => texture.dispose());
      }
    }
  }
  const lut = parseCubeLut('LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1');
  const modes: HueCurveMode[] = ['Shift one color', 'Saturate one color', 'Brighten one color', 'Saturation by brightness', 'Saturation by saturation'];
  for (const hueCurveMode of modes) {
    const grade = {
      ...createDefaultGrade(), wheelsEnabled: true, curvesEnabled: true, hueCurveMode,
      hueCurvePoints: [0.4, 0.6, 0.5, 0.7, 0.3, 0.5], denoiseLuma: 30, denoiseColor: 20,
      lutEnabled: true, parsedLut: lut, filmEnabled: true, maskEnabled: true,
      maskColorEnabled: true, maskLumaEnabled: true, finishEffects: ['Vignette', 'Film Grain', 'Halation'],
    };
    const textures: THREE.Texture[] = [];
    const targets: ReturnType<typeof rtt>[] = [];
    assert.ok(nativeGrade(input, grade, vec2(1 / 1920, 1 / 1080), uniform(1), textures, targets));
    textures.forEach((texture) => texture.dispose());
    targets.forEach((target) => target.dispose());
  }

  return 'ALL STAGE S04 ASSERTIONS PASSED';
}
