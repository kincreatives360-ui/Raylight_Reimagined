import * as THREE from 'three';
import { normalizeBgHex } from '@/engine/shaders/backgrounds/types';
import { SDF_SOFT_FIELD_VERT, LAYER_SURFACE_FX_FRAG } from './shaders';
import { createSoftFieldMesh } from './soft-field';
import { applyVertexDeformation } from './vertex-deformation';
import type { LayerNode } from '@/model/project-document';
import { LOOK_PRESETS, useVideoGradeStore, type GradeLookId } from '@/stores/video-grade-store';

const SPECTRUM_PALETTES: Record<string, [string, string, string]> = {
  'Retro Pop': ['#FF5F6D', '#FFC371', '#38BDF8'],
  Sage: ['#14532D', '#4ADE80', '#D9F99D'],
  Blush: ['#9D174D', '#F472B6', '#FDE68A'],
  'Deep Space': ['#0F172A', '#4F46E5', '#22D3EE'],
  Electric: ['#1D4ED8', '#06B6D4', '#A3E635'],
  Ultraviolet: ['#3B0764', '#9333EA', '#F472B6'],
  Lagoon: ['#083344', '#0D9488', '#67E8F9'],
  Sunset: ['#7C2D12', '#F97316', '#FDE047'],
  'Pride Rainbow': ['#EF4444', '#22C55E', '#3B82F6'],
  Candy: ['#EC4899', '#A855F7', '#38BDF8'],
};

/** Shared per-layer effects entry point for shape, media, and text actors. */
export function applyPerLayerEffects(
  group: THREE.Group,
  primaryMesh: THREE.Mesh,
  layer: LayerNode,
  opts: {
    width: number;
    height: number;
    texture?: THREE.Texture | null;
    fillHex?: string;
    isEllipse?: boolean;
    timeSec?: number;
    uvRect?: [number, number, number, number];
  },
): void {
  const visibleFx = layer.layerEffects.filter((fx) => fx.visible);
  const hasGpuMask = Boolean(layer.mask.enabled && layer.mask.visible);
  if (visibleFx.length === 0 && !hasGpuMask) return;

  const {
    width: w,
    height: h,
    texture = null,
    fillHex = layer.fill.color,
    isEllipse = false,
    timeSec = 0,
    uvRect = [0, 0, 1, 1],
  } = opts;
  const layerOpacity = layer.opacity / 100;
  const depthZ = Math.max(0, layer.transform.depth) * 0.5;

  // 1. Soft GPU-Feathered Drop Shadow (zero hard edge)
  const shadowFx = visibleFx.find((fx) => fx.effectId === 'Shadow');
  if (shadowFx) {
    const sOpacity = Math.min(1, Math.max(0, Number(shadowFx.params.opacity ?? 45) / 100)) * layerOpacity;
    const shadowMesh = createSoftFieldMesh({
      w,
      h,
      cornerRadius: layer.cornerRadius,
      isEllipse,
      blur: Number(shadowFx.params.blur ?? 24),
      spread: Number(shadowFx.params.spread ?? 0),
      colorHex: String(shadowFx.params.color ?? '000000'),
      opacity: sOpacity,
    });
    shadowMesh.position.set(
      Number(shadowFx.params.x ?? 0),
      -Number(shadowFx.params.y ?? 8),
      -(depthZ + 4),
    );
    group.add(shadowMesh);
  }

  // 2. Soft GPU-Feathered Glow / Bloom / Agent glow (expanded additive halo, zero box edge)
  const glowFx = visibleFx.find((fx) => fx.effectId === 'Glow');
  if (glowFx) {
    const glowMesh = createSoftFieldMesh({
      w,
      h,
      cornerRadius: layer.cornerRadius,
      isEllipse,
      blur: Number(glowFx.params.blur ?? glowFx.params.radius ?? 64),
      spread: 2,
      colorHex: String(glowFx.params.color ?? '1651FD'),
      opacity: Math.min(1, Number(glowFx.params.intensity ?? 1) * 0.65) * layerOpacity,
      isRing: String(glowFx.params.mode ?? 'Edge') === 'Edge',
      additive: String(glowFx.params.blend ?? 'Add') === 'Add',
    });
    glowMesh.position.set(0, 0, -(depthZ + 2));
    group.add(glowMesh);
  }

  const bloomFx = visibleFx.find((fx) => fx.effectId === 'Bloom');
  if (bloomFx) {
    const bloomMesh = createSoftFieldMesh({
      w,
      h,
      cornerRadius: layer.cornerRadius,
      isEllipse,
      blur: Math.min(220, Number(bloomFx.params.radius ?? 120) * 0.65),
      spread: 6,
      colorHex: String(bloomFx.params.color ?? 'FFFFFF'),
      opacity: Math.min(1, Number(bloomFx.params.intensity ?? 1) * 0.5) * layerOpacity,
      additive: true,
    });
    bloomMesh.position.set(0, 0, -(depthZ + 3));
    group.add(bloomMesh);
  }

  const agentGlowFx = visibleFx.find((fx) => fx.effectId === 'Agent glow');
  if (agentGlowFx) {
    const speed = Number(agentGlowFx.params.speed ?? 1);
    const agMesh = createSoftFieldMesh({
      w,
      h,
      cornerRadius: layer.cornerRadius,
      isEllipse,
      blur: Number(agentGlowFx.params.spread ?? 40) * 1.4,
      spread: 4,
      colorHex: String(agentGlowFx.params.color ?? '0085F1'),
      opacity: Math.min(1, (Number(agentGlowFx.params.intensity ?? 100) / 100) * 0.85) * layerOpacity,
      isRing: true,
      additive: true,
      sweepAngle: timeSec * speed * 2.4,
      sweepStrength: 0.85,
    });
    agMesh.position.set(0, 0, -(depthZ + 2.5));
    agMesh.userData.fxAnim = { kind: 'agentGlow', speed };
    group.add(agMesh);
  }

  // 3. Surface Shader Effects (Layer blur, Filters, Color grade, Screen, Spectrum)
  const blurFx = visibleFx.find((fx) => fx.effectId === 'Layer blur');
  const filtersFx = visibleFx.find((fx) => fx.effectId === 'Filters' || fx.effectId === 'Backdrop filters');
  const gradeFx = useVideoGradeStore.getState().bypassGrade
    ? undefined
    : visibleFx.find((fx) => fx.effectId === 'Color grade');
  const screenFx = visibleFx.find((fx) => fx.effectId === 'Screen');
  const spectrumFx = visibleFx.find((fx) => fx.effectId === 'Spectrum');
  const backdropBlurFx = visibleFx.find((fx) => fx.effectId === 'Backdrop blur');
  let activeQuadW = w;
  let activeQuadH = h;

  const hasSurfaceFx = Boolean(blurFx || filtersFx || gradeFx || screenFx || spectrumFx || backdropBlurFx);
  const hasSelfMaskedShader = Boolean(
    !Array.isArray(primaryMesh.material) &&
      (primaryMesh.material.userData?.isMultiFillShader ||
        primaryMesh.material.userData?.isLiquidGlass ||
        primaryMesh.material.userData?.isLiquidMetal ||
        primaryMesh.material.userData?.isHeatmap ||
        primaryMesh.material.userData?.isSurfaceShader),
  );

  if (hasSurfaceFx || (hasGpuMask && !hasSelfMaskedShader)) {
    const blurPx = blurFx ? Number(blurFx.params.radius ?? 16) : 0;
    const blurModeStr = blurFx ? String(blurFx.params.mode ?? 'Uniform') : 'Uniform';
    const blurMode =
      blurModeStr === 'Progressive' ? 1 : blurModeStr === 'Directional' ? 2 : blurModeStr === 'Radial' ? 3 : 0;
    const blurAngleRad = blurFx ? THREE.MathUtils.degToRad(Number(blurFx.params.angle ?? 0)) : 0;
    const maskPad = hasGpuMask ? Math.max(0, layer.mask.grow) + Math.max(0, layer.mask.feather) : 0;
    const pad = blurPx > 0.25 ? blurPx * 2.5 + 8 + maskPad : maskPad;
    const quadW = w + pad * 2;
    const quadH = h + pad * 2;
    activeQuadW = quadW;
    activeQuadH = quadH;

    const lookId = gradeFx ? (String(gradeFx.params.look ?? 'None') as GradeLookId) : 'None';
    const lookPreset = LOOK_PRESETS[lookId];
    const exposure = (gradeFx ? Number(gradeFx.params.exposure ?? 0) : 0) + (lookPreset?.exposure ?? 0);
    const brightness = filtersFx ? Number(filtersFx.params.brightness ?? 100) / 100 : 1;
    const contrast =
      (filtersFx ? Number(filtersFx.params.contrast ?? 100) / 100 : 1) *
      (gradeFx ? Number(gradeFx.params.contrast ?? 100) / 100 : 1) *
      ((lookPreset?.contrast ?? 100) / 100);
    const saturate =
      (filtersFx ? Number(filtersFx.params.saturate ?? 100) / 100 : 1) *
      (gradeFx ? Number(gradeFx.params.saturation ?? 100) / 100 : 1) *
      ((lookPreset?.saturation ?? 100) / 100);
    const hueRad = filtersFx ? THREE.MathUtils.degToRad(Number(filtersFx.params.hueRotate ?? 0)) : 0;
    const temp = ((gradeFx ? Number(gradeFx.params.temp ?? 0) : 0) + (lookPreset?.temp ?? 0)) / 100;
    const tint = ((gradeFx ? Number(gradeFx.params.tint ?? 0) : 0) + (lookPreset?.tint ?? 0)) / 100;

    const specKey = spectrumFx ? String(spectrumFx.params.preset ?? 'Retro Pop') : 'Retro Pop';
    const [sc0, sc1, sc2] = SPECTRUM_PALETTES[specKey] ?? SPECTRUM_PALETTES['Retro Pop'];
    const specFlow = spectrumFx ? Number(spectrumFx.params.flow ?? 0) * timeSec : 0;

    const surfaceMat = new THREE.ShaderMaterial({
      vertexShader: SDF_SOFT_FIELD_VERT,
      fragmentShader: LAYER_SURFACE_FX_FRAG,
      transparent: true,
      depthWrite: blurPx < 0.25 && layerOpacity >= 1,
      side: THREE.DoubleSide,
      uniforms: {
        tMap: { value: texture },
        uHasMap: { value: texture ? 1 : 0 },
        uUvRect: { value: new THREE.Vector4(uvRect[0], uvRect[1], uvRect[2], uvRect[3]) },
        uFillColor: { value: new THREE.Color(normalizeBgHex(fillHex)) },
        uOpacity: { value: layerOpacity * (layer.type === 'rectangle' || layer.type === 'ellipse' || layer.type === 'polygon' ? (layer.fill.enabled ? layer.fill.opacity / 100 : 0) : 1) },
        uQuadSize: { value: new THREE.Vector2(quadW, quadH) },
        uContentSize: { value: new THREE.Vector2(w, h) },
        uCornerRadius: { value: layer.cornerRadius },
        uIsEllipse: { value: isEllipse ? 1 : 0 },
        uIsPolygon: { value: layer.type === 'polygon' ? 1 : 0 },
        uPolygonSides: { value: Math.max(3, layer.polygonSides ?? 3) },
        uBlurPx: { value: blurPx },
        uBlurMode: { value: blurMode },
        uBlurAngle: { value: blurAngleRad },
        uMaskEnabled: { value: hasGpuMask ? 1 : 0 },
        uMaskEllipse: { value: layer.mask.shape === 'ellipse' ? 1 : 0 },
        uMaskGrow: { value: layer.mask.grow },
        uMaskFeather: { value: layer.mask.feather },
        uMaskInvert: { value: layer.mask.invert ? 1 : 0 },
        uMaskOpacity: { value: Math.min(1, Math.max(0, layer.mask.opacity / 100)) },
        uBrightness: { value: brightness },
        uContrast: { value: contrast },
        uSaturate: { value: saturate },
        uHueRad: { value: hueRad },
        uExposure: { value: exposure },
        uTemp: { value: temp },
        uTint: { value: tint },
        uScreenEnabled: { value: screenFx ? 1 : 0 },
        uPixelSize: { value: screenFx ? Number(screenFx.params.pixelSize ?? 4) : 4 },
        uScanlines: { value: screenFx ? Number(screenFx.params.scanlines ?? 40) / 100 : 0 },
        uSpectrumAmt: { value: spectrumFx ? Number(spectrumFx.params.amount ?? 100) / 100 : 0 },
        uSpectrumAngle: { value: spectrumFx ? THREE.MathUtils.degToRad(Number(spectrumFx.params.angle ?? 0)) : 0 },
        uSpectrumRepeats: { value: spectrumFx ? Number(spectrumFx.params.repeats ?? 0.6) : 1 },
        uSpectrumOffset: { value: (spectrumFx ? Number(spectrumFx.params.offset ?? 0) / 100 : 0) + specFlow },
        uSpec0: { value: new THREE.Color(sc0) },
        uSpec1: { value: new THREE.Color(sc1) },
        uSpec2: { value: new THREE.Color(sc2) },
        uBackdropAmount: { value: backdropBlurFx ? Math.min(0.4, Number(backdropBlurFx.params.radius ?? 24) / 160) : 0 },
      },
    });

    surfaceMat.userData.nativeShaderKind = 'layer-surface';
    if (pad > 0) {
      primaryMesh.geometry.dispose();
      primaryMesh.geometry = new THREE.PlaneGeometry(quadW, quadH);
    }
    if (Array.isArray(primaryMesh.material)) {
      primaryMesh.material.forEach((m) => m.dispose());
    } else {
      primaryMesh.material.dispose();
    }
    primaryMesh.material = surfaceMat;
    if (spectrumFx) {
      primaryMesh.userData.fxAnim = {
        kind: 'spectrum',
        baseOffset: Number(spectrumFx.params.offset ?? 0) / 100,
        flow: Number(spectrumFx.params.flow ?? 0),
      };
    }
  }

  // 4. Warp & Fabric smooth vertex deformation
  applyVertexDeformation(primaryMesh, layer, activeQuadW, activeQuadH, w, h, timeSec);

  // 5. Trails (multi-echo decaying trail meshes)
  const trailsFx = visibleFx.find((fx) => fx.effectId === 'Trails');
  if (trailsFx) {
    const count = Math.min(16, Math.max(1, Math.round(Number(trailsFx.params.count ?? 6))));
    const decay = Math.min(0.98, Math.max(0.1, Number(trailsFx.params.decay ?? 80) / 100));
    const offsetPx = Number(trailsFx.params.offset ?? 12);
    const isColorSplit = String(trailsFx.params.look ?? '') === 'Color split';
    const splitColors = ['#ef4444', '#22c55e', '#3b82f6'];

    for (let i = 1; i <= count; i++) {
      const alpha = Math.pow(decay, i) * 0.45 * layerOpacity;
      if (alpha < 0.02) break;
      const echoMat = new THREE.MeshBasicMaterial({
        map: texture ?? null,
        color: isColorSplit
          ? new THREE.Color(splitColors[(i - 1) % 3])
          : texture
            ? new THREE.Color('#ffffff')
            : new THREE.Color(normalizeBgHex(fillHex)),
        transparent: true,
        opacity: alpha,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const echo = new THREE.Mesh(primaryMesh.geometry, echoMat);
      echo.position.set(-offsetPx * i, 0, -(depthZ + 1 + i * 0.5));
      group.add(echo);
    }
  }
}
