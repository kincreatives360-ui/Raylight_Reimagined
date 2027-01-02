import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createDeviceFrameActor } from '@/engine/actors/DeviceFrameActor';
import { createMediaActor } from '@/engine/actors/MediaActor';
import { createTextActor } from '@/engine/actors/TextActor';
import {
  adaptCropForReplacedImage,
  computeAspectCropRect,
  computeMediaUvRect,
  normalizeImageCrop,
} from '@/engine/media/image-crop';
import { layoutText } from '@/engine/text/measure-text';
import { computeTextOnPathGlyphs } from '@/engine/text/text-on-path';
import {
  buildFontFeatureSettings,
  buildFontVariationSettings,
  getVariableFontDescriptor,
  resolveEffectiveFontWeight,
} from '@/engine/text/variable-fonts';
import { buildShotScene, disposeObjectTree, disposeScene, updateShotScene } from '@/engine/webgl/SceneGraphBuilder';
import { coerceProjectDocument } from '@/model/coerce';
import { createDefaultComp, createLayer, createProjectDocument } from '@/model/factories';
import type { TypographyConfig, VectorGeometry } from '@/model/project-document';

function makeBaseTypo(overrides?: Partial<TypographyConfig>): TypographyConfig {
  return {
    text: 'The quick brown fox jumps over the lazy dog in Raylight Studio',
    fontFamily: 'Manrope Variable',
    weight: 'Regular',
    fontSize: 24,
    letterSpacing: 0,
    lineHeight: 1.25,
    alignH: 'left',
    alignV: 'middle',
    resize: 'Fixed',
    decoration: 'none',
    textCase: 'As typed',
    verticalTrim: 'Standard',
    listStyle: 'None',
    paragraphSpacing: 0,
    truncate: false,
    wrapStyle: 'Auto',
    ...overrides,
  };
}

export function verifyMilestoneDTypographyAndImage(): void {
  // 1. Word wrapping, wrap styles (Auto / Balance / Pretty), and measured truncation
  const autoNoWrap = layoutText(makeBaseTypo({ resize: 'Auto' }), 220, 200);
  assert.equal(autoNoWrap.lines.length, 1, 'Auto resize keeps single paragraph on 1 line');
  assert.ok(autoNoWrap.boundsWidth > 220, 'Auto resize reports true intrinsic width');

  const fixedWrap = layoutText(makeBaseTypo({ resize: 'Fixed', wrapStyle: 'Auto' }), 220, 240);
  assert.ok(fixedWrap.lines.length >= 3, 'Fixed width wraps long sentence into multiple lines');
  for (const line of fixedWrap.lines) {
    assert.ok(line.width <= fixedWrap.contentMaxWidth + 1, 'Wrapped lines respect box width');
  }

  const heading = makeBaseTypo({
    text: 'Design motion graphics with crisp vector tools',
    resize: 'Auto height',
    wrapStyle: 'Auto',
  });
  const greedyHeading = layoutText(heading, 340, 200);
  const balancedHeading = layoutText({ ...heading, wrapStyle: 'Balance' }, 340, 200);
  assert.equal(balancedHeading.lines.length, greedyHeading.lines.length, 'Balance preserves minimum line count');
  const greedySpread =
    Math.max(...greedyHeading.lines.map((l) => l.width)) - Math.min(...greedyHeading.lines.map((l) => l.width));
  const balanceSpread =
    Math.max(...balancedHeading.lines.map((l) => l.width)) - Math.min(...balancedHeading.lines.map((l) => l.width));
  assert.ok(balanceSpread <= greedySpread + 1, 'Balance reduces line width spread');

  const orphanCandidate = makeBaseTypo({
    text: 'Build clean layout flow ok',
    resize: 'Auto height',
    wrapStyle: 'Auto',
  });
  const prettyLayout = layoutText({ ...orphanCandidate, wrapStyle: 'Pretty' }, 255, 200);
  if (prettyLayout.lines.length >= 2) {
    assert.ok(
      prettyLayout.lines[prettyLayout.lines.length - 1].words.length >= 2,
      'Pretty wrap avoids single short orphan word when slack exists',
    );
  }

  const truncated = layoutText(
    makeBaseTypo({ resize: 'Fixed', truncate: true }),
    200,
    58, // fits at most 1-2 lines at 24 * 1.25 = 30px line height
  );
  assert.ok(truncated.lines.length <= 2, 'Truncate in Fixed mode clips overflowing lines');
  assert.ok(
    truncated.lines[truncated.lines.length - 1].text.endsWith('…'),
    'Last visible truncated line ends with ellipsis',
  );

  // 2. True justify word spacing distribution
  const justified = layoutText(makeBaseTypo({ alignH: 'justify', resize: 'Fixed' }), 240, 300);
  assert.ok(justified.lines.length >= 3);
  const firstLine = justified.lines[0];
  const lastLine = justified.lines[justified.lines.length - 1];
  assert.equal(firstLine.isJustified, true, 'Non-final line of paragraph is justified');
  assert.equal(lastLine.isJustified, false, 'Final line of paragraph stays left-aligned');
  const firstWord = firstLine.words[0];
  const endWord = firstLine.words[firstLine.words.length - 1];
  assert.ok(
    Math.abs(endWord.x + endWord.width - (firstWord.x + justified.contentMaxWidth)) < 1.5,
    'Justified line spans full content width from left to right edge',
  );

  // 3. Variable fonts & OpenType feature persistence
  const manropeDesc = getVariableFontDescriptor('Manrope Variable');
  const interDesc = getVariableFontDescriptor('Inter');
  const poppinsDesc = getVariableFontDescriptor('Poppins');
  assert.ok(manropeDesc && manropeDesc.axes.some((a) => a.tag === 'wght'));
  assert.ok(interDesc && interDesc.axes.some((a) => a.tag === 'slnt'));
  assert.equal(poppinsDesc, null, 'Static font Poppins reports no variable axes');

  const varTypo = makeBaseTypo({
    fontFamily: 'Inter',
    weight: 'Regular',
    variableAxes: { wght: 642, slnt: -6, opsz: 24 },
    openTypeFeatures: { liga: true, tnum: true, zero: true },
  });
  assert.equal(resolveEffectiveFontWeight(varTypo), 642, 'Variable wght overrides named weight');
  assert.ok(buildFontVariationSettings(varTypo).includes('"wght" 642'));
  assert.ok(buildFontVariationSettings(varTypo).includes('"slnt" -6'));
  assert.ok(buildFontFeatureSettings(varTypo).includes('"tnum" 1'));

  // 4. Text-on-path layout & scene integration
  const archPath: VectorGeometry = {
    version: 1,
    fillRule: 'nonzero',
    subpaths: [
      {
        id: 'arch_0',
        closed: false,
        points: [
          { id: 'p0', x: -200, y: 0, kind: 'smooth', handleOut: { x: 60, y: -140 } },
          { id: 'p1', x: 200, y: 0, kind: 'smooth', handleIn: { x: -60, y: -140 } },
        ],
      },
    ],
  };

  const pathTypo = makeBaseTypo({ text: 'RAYLIGHT', fontSize: 28 });
  const startLayout = computeTextOnPathGlyphs(pathTypo, archPath, {
    layerId: 'vec_1',
    startOffset: 0,
    side: 'left-to-right',
    align: 'start',
    baselineOffset: 0,
  });
  assert.ok(startLayout, 'computeTextOnPathGlyphs succeeds for valid cubic Bézier path');
  assert.equal(startLayout.glyphs.length, 8);
  assert.ok(startLayout.pathLength > 400, 'Curved arch path length exceeds chord length');
  // First glyph rises upward (negative slope in Y-down coords), later glyphs slope down
  assert.ok(startLayout.glyphs[0].angleRad < 0, 'Start of upward arch slopes upward');

  const centerLayout = computeTextOnPathGlyphs(pathTypo, archPath, {
    layerId: 'vec_1',
    startOffset: 0,
    side: 'left-to-right',
    align: 'center',
    baselineOffset: 0,
  });
  assert.ok(centerLayout && centerLayout.glyphs[0].x > startLayout.glyphs[0].x, 'Center alignment shifts glyphs along path');

  const rtlLayout = computeTextOnPathGlyphs(pathTypo, archPath, {
    layerId: 'vec_1',
    startOffset: 0,
    side: 'right-to-left',
    align: 'start',
    baselineOffset: 0,
  });
  assert.ok(rtlLayout && rtlLayout.glyphs[0].x > rtlLayout.glyphs[7].x, 'Right-to-left traverses path in reverse');

  const offsetLayout = computeTextOnPathGlyphs(pathTypo, archPath, {
    layerId: 'vec_1',
    startOffset: 0,
    side: 'left-to-right',
    align: 'center',
    baselineOffset: -20,
  });
  assert.ok(
    offsetLayout && Math.abs(offsetLayout.glyphs[3].y - centerLayout!.glyphs[3].y) > 10,
    'Baseline offset shifts glyphs along curve normal',
  );
  assert.equal(
    computeTextOnPathGlyphs(pathTypo, null, {
      layerId: 'missing',
      startOffset: 0,
      side: 'left-to-right',
      align: 'start',
    }),
    null,
    'Missing path returns null cleanly',
  );

  // Scene integration: TextActor resolves bound path layer & invalidates on path edits
  const comp = createDefaultComp('Typo & Image Comp');
  const vecLayer = createLayer('rectangle', 'Curve Path');
  vecLayer.vectorGeometry = archPath;
  const textLayer = createLayer('text', 'Curved Headline');
  textLayer.typography = {
    ...varTypo,
    textPath: {
      layerId: vecLayer.id,
      startOffset: 0.05,
      side: 'left-to-right',
      align: 'center',
      baselineOffset: 0,
    },
  };
  comp.shots[0].layers.push(vecLayer, textLayer);

  const directTextActor = createTextActor(textLayer, false, 0, vecLayer);
  assert.equal(directTextActor.userData.isTextOnPath, true, 'TextActor binds to vector path');
  disposeObjectTree(directTextActor);

  const emptyAssets = {};
  const scene = buildShotScene(comp, 0, emptyAssets);
  const textObj = scene.children.find((c) => c.userData.layerId === textLayer.id);
  assert.ok(textObj && textObj.userData.isTextOnPath === true, 'buildShotScene wires text-on-path target layer');
  const keyBefore = textObj.userData.structuralKey;
  vecLayer.vectorGeometry = {
    ...archPath,
    subpaths: [
      {
        ...archPath.subpaths[0],
        points: [
          { ...archPath.subpaths[0].points[0], handleOut: { x: 80, y: -220 } },
          archPath.subpaths[0].points[1],
        ],
      },
    ],
  };
  assert.equal(updateShotScene(scene, comp, 0.01, emptyAssets), true);
  const textObjAfter = scene.children.find((c) => c.userData.layerId === textLayer.id);
  assert.ok(textObjAfter && textObjAfter.userData.structuralKey !== keyBefore, 'Editing bound path rebuilds text-on-path');
  disposeScene(scene);

  // 5. Non-destructive image crop, fit modes (cover / contain / stretch / native), focal point & replace-image
  const clampedCrop = normalizeImageCrop({
    enabled: true,
    x: 0.7,
    y: -0.5,
    width: 0.8,
    height: 2.0,
    fit: 'cover',
    focalX: 1.5,
    focalY: -0.2,
  });
  assert.ok(clampedCrop.x + clampedCrop.width <= 1 + 1e-6, 'Clamped crop X + W stays within [0, 1]');
  assert.ok(clampedCrop.y >= 0 && clampedCrop.y + clampedCrop.height <= 1 + 1e-6);
  assert.equal(clampedCrop.focalX, 1);
  assert.equal(clampedCrop.focalY, 0);

  // Wide source (2000x1000) inside square frame (500x500)
  const coverCenter = computeMediaUvRect(500, 500, 2000, 1000, { enabled: false, fit: 'cover', focalX: 0.5, focalY: 0.5 });
  assert.ok(Math.abs(coverCenter.uMin - 0.25) < 1e-5 && Math.abs(coverCenter.uMax - 0.75) < 1e-5);
  assert.equal(coverCenter.drawScaleX, 1);
  assert.equal(coverCenter.drawScaleY, 1);

  const coverLeft = computeMediaUvRect(500, 500, 2000, 1000, { enabled: false, fit: 'cover', focalX: 0, focalY: 0.5 });
  assert.ok(Math.abs(coverLeft.uMin - 0) < 1e-5 && Math.abs(coverLeft.uMax - 0.5) < 1e-5, 'Focal X=0 anchors cover to left edge');

  const contain = computeMediaUvRect(500, 500, 2000, 1000, { enabled: false, fit: 'contain', focalX: 0.5, focalY: 0.5 });
  assert.equal(contain.uMin, 0);
  assert.equal(contain.uMax, 1);
  assert.equal(contain.drawScaleX, 1);
  assert.ok(Math.abs(contain.drawScaleY - 0.5) < 1e-5, 'Contain scales height to preserve wide aspect ratio');

  const stretch = computeMediaUvRect(500, 500, 2000, 1000, {
    enabled: true,
    x: 0.2,
    y: 0.1,
    width: 0.5,
    height: 0.6,
    fit: 'stretch',
  });
  assert.ok(Math.abs(stretch.uMin - 0.2) < 1e-5 && Math.abs(stretch.uMax - 0.7) < 1e-5);
  assert.ok(Math.abs(stretch.vMax - 0.9) < 1e-5 && Math.abs(stretch.vMin - 0.3) < 1e-5);

  const nativeSmall = computeMediaUvRect(500, 500, 250, 125, { enabled: false, fit: 'native', focalX: 0.5, focalY: 0.5 });
  assert.ok(Math.abs(nativeSmall.drawScaleX - 0.5) < 1e-5 && Math.abs(nativeSmall.drawScaleY - 0.25) < 1e-5);

  const squareCrop = computeAspectCropRect(2000, 1000, 1);
  assert.ok(Math.abs(squareCrop.x - 0.25) < 1e-5 && Math.abs(squareCrop.width - 0.5) < 1e-5);

  // Replace image preserving crop
  const originalCrop = normalizeImageCrop({
    enabled: true,
    x: 0.2,
    y: 0.1,
    width: 0.5,
    height: 0.5,
    fit: 'cover',
    focalX: 0.4,
    focalY: 0.6,
  });
  const sameAspectAdapted = adaptCropForReplacedImage(originalCrop, 1920, 1080, 1280, 720);
  assert.deepEqual(sameAspectAdapted, originalCrop, 'Replace image with matching aspect preserves exact crop');
  const flippedAspectAdapted = adaptCropForReplacedImage(originalCrop, 1920, 1080, 1080, 1920);
  assert.equal(flippedAspectAdapted.enabled, true);
  assert.ok(flippedAspectAdapted.x + flippedAspectAdapted.width <= 1 + 1e-6);
  assert.ok(flippedAspectAdapted.y + flippedAspectAdapted.height <= 1 + 1e-6);

  // MediaActor crop + mask composition & GPU disposal
  const imgLayer = createLayer('image', 'Cropped Masked Hero');
  imgLayer.transform.width = 400;
  imgLayer.transform.height = 400;
  imgLayer.assetId = 'asset_hero';
  imgLayer.imageCrop = {
    enabled: true,
    x: 0.1,
    y: 0.2,
    width: 0.6,
    height: 0.5,
    fit: 'stretch',
    focalX: 0.5,
    focalY: 0.5,
  };
  imgLayer.mask = { ...imgLayer.mask, enabled: true, visible: true, shape: 'ellipse', feather: 12 };
  const fakeAssets = {
    asset_hero: {
      id: 'asset_hero',
      kind: 'image' as const,
      name: 'hero.png',
      url: '',
      width: 1600,
      height: 900,
      createdAt: new Date().toISOString(),
    },
  };
  const mediaGroup = createMediaActor(imgLayer, fakeAssets, 0, false);
  const primaryMesh = mediaGroup.children[0] as THREE.Mesh;
  assert.ok(primaryMesh.material instanceof THREE.ShaderMaterial, 'Masked MediaActor uses LayerEffectsApplier shader');
  const uUvRect = (primaryMesh.material as THREE.ShaderMaterial).uniforms.uUvRect.value as THREE.Vector4;
  assert.ok(Math.abs(uUvRect.x - 0.1) < 1e-5 && Math.abs(uUvRect.z - 0.7) < 1e-5, 'Crop UV rect composes cleanly with Mask shader');
  disposeObjectTree(mediaGroup);

  // DeviceFrameActor respects non-destructive imageCrop UVs
  const framedLayer = createLayer('image', 'Cropped Device Screen');
  framedLayer.transform.width = 300;
  framedLayer.transform.height = 600;
  framedLayer.assetId = 'asset_hero_url';
  framedLayer.imageCrop = {
    enabled: true,
    x: 0.2,
    y: 0.1,
    width: 0.5,
    height: 0.6,
    fit: 'stretch',
    focalX: 0.5,
    focalY: 0.5,
  };
  if (framedLayer.deviceFrame) framedLayer.deviceFrame.enabled = true;
  const framedAssets = {
    asset_hero_url: {
      id: 'asset_hero_url',
      kind: 'image' as const,
      name: 'screen.png',
      url: '',
      width: 1200,
      height: 1200,
      createdAt: new Date().toISOString(),
    },
  };
  const deviceGroup = createDeviceFrameActor(framedLayer, framedAssets, 0);
  const screenMesh = deviceGroup.children[1] as THREE.Mesh;
  const screenUv = screenMesh.geometry.attributes.uv;
  let minU = Infinity;
  let maxU = -Infinity;
  for (let i = 0; i < screenUv.count; i++) {
    const u = screenUv.getX(i);
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
  }
  assert.ok(Math.abs(minU - 0.2) < 1e-5 && Math.abs(maxU - 0.7) < 1e-5, 'DeviceFrameActor applies non-destructive crop UVs');
  disposeObjectTree(deviceGroup);

  // Coercion round-trip persistence for both typography (variableAxes/features/textPath) and imageCrop
  const proj = createProjectDocument('proj_milestone_d', 'Milestone D Coerce');
  comp.shots[0].layers.push(imgLayer);
  proj.canvas.comps = [comp];
  const roundTripped = coerceProjectDocument(JSON.parse(JSON.stringify(proj)));
  const rtText = roundTripped.canvas.comps[0].shots[0].layers.find((l) => l.name === 'Curved Headline');
  const rtImg = roundTripped.canvas.comps[0].shots[0].layers.find((l) => l.name === 'Cropped Masked Hero');
  assert.ok(rtText?.typography);
  assert.equal(rtText.typography.variableAxes?.wght, 642);
  assert.equal(rtText.typography.openTypeFeatures?.tnum, true);
  assert.equal(rtText.typography.textPath?.layerId, vecLayer.id);
  assert.ok(rtImg?.imageCrop);
  assert.equal(rtImg.imageCrop.enabled, true);
  assert.equal(rtImg.imageCrop.fit, 'stretch');
  assert.ok(Math.abs(rtImg.imageCrop.width - 0.6) < 1e-5);
}
