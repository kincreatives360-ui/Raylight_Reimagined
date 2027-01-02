import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDeviceFrameActor } from '@/engine/actors/DeviceFrameActor';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { ALL_STAGING_PRESETS, createStagingActor } from '@/engine/actors/StagingActor';
import { ALL_DEVICE_FRAME_MODELS } from '@/engine/assets/devices/device-specs';
import { createThreeLight, evaluateLightAtTime, kelvinToColor, removeLightFromShot } from '@/engine/lighting/LightActor';
import { ALL_ROOM_ENVIRONMENTS, evaluateRoomAtTime } from '@/engine/lighting/RoomEnvironment';
import {
  createLiquidGlassBackdropMaterial,
  createLiquidGlassMaterial,
} from '@/engine/shaders/layer-effects/LiquidGlass';
import { PER_LAYER_EFFECTS } from '@/engine/shaders/layer-effects/registry';
import { formatTypographyText } from '@/engine/text/TextLayoutEngine';
import { ALL_BLEND_MODES, applyBlendMode } from '@/engine/webgl/BlendModes';
import { buildShotTrackRows } from '@/components/timeline/TrackGutter';
import { buildShotScene, updateShotScene } from '@/engine/webgl/SceneGraphBuilder';
import { groupLayersInShot, ungroupLayerInShot } from '@/lib/layer-tree-ops';
import { nativeEffect } from '@/engine/webgpu/native-effects';
import { createNativeBlur } from '@/engine/webgpu/native-blur';
import { nativeGrade } from '@/engine/webgpu/native-grade';
import { POST_EFFECT_SCHEMAS } from '@/engine/postfx/effect-schemas';
import { createAnimationBlock, createDefaultComp, createDefaultLight, createEffectNode, createLayer } from '@/model/factories';
import type { PostEffectId } from '@/model/project-document';
import { createDefaultGrade, type HueCurveMode } from '@/stores/video-grade-store';
import { parseCubeLut } from '@/engine/postfx/lut-parser';
import type { rtt } from 'three/tsl';
import { float, uniform, vec2, vec4 } from 'three/tsl';
import { verifyMilestoneBVector10 } from '@/tests/verify-milestone-b';
import { verifyMilestoneCPaint10 } from '@/tests/verify-milestone-c';
import { verifyMilestoneDTypographyAndImage } from '@/tests/verify-milestone-d';
import { verifyMilestoneELayoutEngine } from '@/tests/verify-milestone-e';

export function runStageS04Verification() {
  verifyMilestoneBVector10();
  verifyMilestoneCPaint10();
  verifyMilestoneDTypographyAndImage();
  verifyMilestoneELayoutEngine();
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
  const keyLight = createDefaultLight('Key light');
  assert.equal(keyLight.name, 'Light');
  assert.equal(keyLight.isKeyLight, true);
  assert.equal(keyLight.type, 'Sun');
  assert.equal(keyLight.intensity, 2.6);
  assert.equal(keyLight.angle, 49);
  assert.ok(createThreeLight(keyLight) !== null);

  for (const lightType of ['Spot', 'Point', 'Area', 'Sun'] as const) {
    const actor = createDefaultLight(lightType);
    actor.shadows = { enabled: true, strength: 35, soft: 50 };
    const lightObj = createThreeLight(actor);
    assert.ok(lightObj !== null);
    if (lightType === 'Spot') {
      const spot = (lightObj as THREE.Group).children[0] as THREE.SpotLight;
      assert.equal(spot.shadow.intensity, 0.35);
      assert.equal(spot.shadow.radius, 4);
    } else if (lightType === 'Point' || lightType === 'Sun') {
      const light = lightObj as THREE.PointLight | THREE.DirectionalLight;
      assert.equal(light.shadow.intensity, 0.35);
      assert.equal(light.shadow.radius, 4);
    } else if (lightType === 'Area') {
      const area = lightObj as THREE.RectAreaLight;
      assert.equal(area.width, 4 * 120);
      assert.equal(area.height, 6 * 120);
    }
  }

  // 5. All 7 Blend Modes & 15 Per-Layer Effects incl. Liquid Glass & Image Color Grade (F-036, F-037)
  assert.equal(ALL_BLEND_MODES.length, 7);
  const testMat = new THREE.MeshBasicMaterial();
  for (const mode of ALL_BLEND_MODES) applyBlendMode(testMat, mode);
  assert.equal(PER_LAYER_EFFECTS.length, 18);
  const lg = createLiquidGlassMaterial({ frost: 27, refract: 50, disperse: 40, shine: 100 });
  assert.ok(lg.transmission > 0.7 && lg.dispersion > 1, 'Liquid glass physical transmission & dispersion configured');
  const lgBackdrop = createLiquidGlassBackdropMaterial(
    {
      frost: 27,
      refract: 50,
      disperse: 40,
      shine: 100,
      sheenThickness: 4.5,
      specular: 1.8,
      depth: 65,
      curvature: 45,
      bend: 70,
      bendWidth: 25,
      sheenAngle: -30,
      glow: 30,
      veil: 10,
    },
    { opacity: 0.9, depth: 24, width: 320, height: 200, cornerRadiusPct: 18 },
  );
  assert.equal(lgBackdrop.userData.isLiquidGlass, true, 'Liquid glass backdrop material tagged');
  assert.equal(lgBackdrop.uniforms.uRefract.value, 50);
  assert.equal(lgBackdrop.uniforms.uDisperse.value, 40);
  assert.equal(lgBackdrop.uniforms.uSheenThickness.value, 4.5);
  assert.equal(lgBackdrop.uniforms.uSpecular.value, 1.8);
  assert.equal(lgBackdrop.uniforms.uLensDepth.value, 65);
  assert.equal(lgBackdrop.uniforms.uCurvature.value, 45);
  assert.equal(lgBackdrop.uniforms.uBend.value, 70);
  assert.equal(lgBackdrop.uniforms.uBendWidth.value, 25);
  assert.equal(lgBackdrop.uniforms.uSheenAngle.value, -30);
  assert.equal(lgBackdrop.uniforms.uGlow.value, 30);
  assert.equal(lgBackdrop.uniforms.uVeil.value, 10);
  assert.equal(lgBackdrop.uniforms.uFlatRim.value, 0.0, '3D extruded glass uses geometry bevel normals');
  const lgFlat = createLiquidGlassBackdropMaterial(
    { frost: 15, refract: 65, disperse: 55, shine: 90 },
    { depth: 0, width: 240, height: 140, cornerRadiusPct: 24 },
  );
  assert.equal(lgFlat.uniforms.uFlatRim.value, 1.0, 'Flat 2D glass enables analytical SDF rim curvature');
  const lgBevelGeom = buildShapeGeometry('rectangle', 240, 140, 20, 24, 3, undefined, true, true);
  assert.ok(lgBevelGeom.attributes.normal.count > 0, '3D glass bevel geometry has vertex normals');
  lgBevelGeom.dispose();
  lgBackdrop.dispose();
  lgFlat.dispose();

  // 6. Full Shot 1 Scene Graph (iPhone + Liquid Glass + Spot Light + Room Studio)
  const comp = createDefaultComp('Comp 1');
  const scene = buildShotScene(comp, 0, {});
  assert.ok(scene.children.length >= 4, 'Scene contains Room lights, Spot light, and Shot 1 layers');
  assert.equal(
    scene.children.some((c) => Boolean(c.userData.isBackgroundBackdrop)),
    false,
    'Backgrounds remain unlit and do not receive cast shadows',
  );

  // 6b. Room & Light Animations (Ambience, Position, Power, Temp) + In-Place updateShotScene
  const animComp = createDefaultComp('Anim Comp');
  const animShot = animComp.shots[0];
  animShot.room.ambience = 100;
  const roomAnim = createAnimationBlock('ambience', 0, 1);
  roomAnim.direction = 'move-away-from-rest';
  roomAnim.easing = { kind: 'preset', name: 'Linear' };
  roomAnim.values = { ambience: 20 };
  animShot.room.animations = [roomAnim];
  assert.equal(evaluateRoomAtTime(animShot.room, 0).ambience, 100);
  assert.equal(evaluateRoomAtTime(animShot.room, 0.5).ambience, 60);
  assert.equal(evaluateRoomAtTime(animShot.room, 1).ambience, 20);

  roomAnim.direction = 'settle-into-rest';
  assert.equal(evaluateRoomAtTime(animShot.room, 0).ambience, 20);
  assert.equal(evaluateRoomAtTime(animShot.room, 1).ambience, 100);
  roomAnim.direction = 'move-away-from-rest';

  const spotLight = animShot.lights[0];
  spotLight.position = { x: 0, y: 0, z: 1 };
  spotLight.intensity = 2;
  spotLight.temperature = 6500;
  const posAnim = createAnimationBlock('position', 0, 1);
  posAnim.direction = 'move-away-from-rest';
  posAnim.easing = { kind: 'preset', name: 'Linear' };
  posAnim.values = { x: 4, y: -2, z: 3 };
  const pwrAnim = createAnimationBlock('power', 0, 1);
  pwrAnim.direction = 'move-away-from-rest';
  pwrAnim.easing = { kind: 'preset', name: 'Linear' };
  pwrAnim.values = { power: 6 };
  const tmpAnim = createAnimationBlock('temp', 0, 1);
  tmpAnim.direction = 'move-away-from-rest';
  tmpAnim.easing = { kind: 'preset', name: 'Linear' };
  tmpAnim.values = { temp: 2500 };
  spotLight.animations = [posAnim, pwrAnim, tmpAnim];

  const evalMid = evaluateLightAtTime(spotLight, 0.5);
  assert.equal(evalMid.position.x, 2);
  assert.equal(evalMid.position.y, -1);
  assert.equal(evalMid.position.z, 2);
  assert.equal(evalMid.intensity, 4);
  assert.equal(evalMid.temperature, 4500);

  const emptyAssets = {};
  const animScene = buildShotScene(animComp, 0, emptyAssets);
  const hemiBefore = animScene.children.find((c) => c.userData.isRoomLight === 'hemi') as THREE.HemisphereLight;
  const lightGroup = animScene.children.find((c) => c.userData.lightId === spotLight.id) as THREE.Group;
  const spotObj = lightGroup.children[0] as THREE.SpotLight;
  const hemiStartIntensity = hemiBefore.intensity;
  const spotStartIntensity = spotObj.intensity;
  const spotStartX = spotObj.position.x;

  assert.equal(updateShotScene(animScene, animComp, 1, emptyAssets), true, 'updateShotScene updates Room & Light in place');
  assert.ok(hemiBefore.intensity < hemiStartIntensity * 0.3, 'Room ambience animation updates HemisphereLight in place');
  assert.ok(spotObj.intensity > spotStartIntensity * 2.5, 'Light power animation updates SpotLight intensity in place');
  assert.equal(spotObj.position.x, 4 * 120, 'Light position animation updates SpotLight position in place');
  assert.notEqual(spotObj.position.x, spotStartX);

  const trackRows = buildShotTrackRows(animShot);
  assert.ok(
    trackRows.some((r) => r.kind === 'animation' && r.ownerKind === 'room' && r.id === roomAnim.id),
    'buildShotTrackRows emits sub-row for Room animation',
  );
  assert.ok(
    trackRows.some((r) => r.kind === 'animation' && r.ownerKind === 'light' && r.lightId === spotLight.id && r.id === posAnim.id),
    'buildShotTrackRows emits sub-rows for Light animations',
  );

  const extraLight = createDefaultLight('Point');
  animShot.lights.push(extraLight);
  animShot.room.enabled = true;
  removeLightFromShot(animShot, extraLight.id);
  assert.equal(animShot.room.enabled, true, 'Room stays enabled while at least one light remains');
  removeLightFromShot(animShot, spotLight.id);
  assert.equal(animShot.lights.length, 0);
  assert.equal(animShot.room.enabled, false, 'Room auto-disables when last light is removed');

  // 6c. Grouping bounds, ungrouping transform preservation & Group clip masking
  const rectA = createLayer('rectangle', 'Rect A');
  rectA.transform.x = 100;
  rectA.transform.y = 50;
  rectA.transform.width = 100;
  rectA.transform.height = 100;
  const rectB = createLayer('rectangle', 'Rect B');
  rectB.transform.x = 300;
  rectB.transform.y = 50;
  rectB.transform.width = 100;
  rectB.transform.height = 100;
  animShot.layers.push(rectA, rectB);
  const grouped = groupLayersInShot(animShot, [rectA.id, rectB.id]);
  assert.ok(grouped, 'groupLayersInShot creates Group');
  assert.equal(grouped!.transform.x, 200);
  assert.equal(grouped!.transform.width, 300);
  assert.equal(rectA.transform.x, -100);
  assert.equal(rectB.transform.x, 100);
  grouped!.mask.enabled = true;
  grouped!.mask.visible = true;
  const maskedGroupScene = buildShotScene(animComp, 0, emptyAssets);
  const builtGroup = maskedGroupScene.children.find((c) => c.userData.layerId === grouped!.id);
  let hasClipPlanes = false;
  builtGroup?.traverse((node) => {
    const m = (node as THREE.Mesh).material;
    if (m && !Array.isArray(m) && m.clippingPlanes && m.clippingPlanes.length === 4) {
      hasClipPlanes = true;
    }
  });
  assert.equal(hasClipPlanes, true, 'Masked Group applies 4 clipping planes to children');
  grouped!.transform.x = 250;
  assert.equal(ungroupLayerInShot(animShot, grouped!.id), true);
  assert.equal(rectA.transform.x, 150, 'ungroupLayerInShot preserves parent group offset');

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
