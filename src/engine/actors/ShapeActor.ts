import * as THREE from 'three';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { createMultiFillShaderMaterial, requiresMultiFillShader } from '@/engine/paint/paint-fill';
import { resolveLayerFills } from '@/engine/paint/paint-model';
import { createMultiStrokeMeshes } from '@/engine/paint/stroke-path';
import { resolveLayerVectorGeometry } from '@/engine/vector/normalize-vector-geometry';
import { applyPerLayerEffects } from '@/engine/shaders/layer-effects/LayerEffectsApplier';
import { computeHeatmapPad, createHeatmapMaterial, HEATMAP_DEFAULTS } from '@/engine/shaders/layer-effects/Heatmap';
import { createLiquidGlassBackdropMaterial } from '@/engine/shaders/layer-effects/LiquidGlass';
import { createLiquidMetalMaterial } from '@/engine/shaders/layer-effects/LiquidMetal';
import {
  createSurfaceShaderMaterial,
  resolveSurfaceShaderSpeed,
} from '@/engine/shaders/layer-effects/SurfaceShaders';
import { applyBlendMode } from '@/engine/webgl/BlendModes';
import { createLayerMaskTexture } from '@/engine/webgl/MaskRenderer';
import type { LayerNode } from '@/model/project-document';

export function createShapeActor(layer: LayerNode, useLitMaterial = true, timeSec = 0): THREE.Group {
  const group = new THREE.Group();
  group.name = layer.id;
  group.userData.layerId = layer.id;

  const shapeType =
    layer.type === 'ellipse' ||
    layer.type === 'polygon' ||
    layer.type === 'line' ||
    layer.type === 'arrow'
      ? layer.type
      : 'rectangle';

  const liquidGlassFx = layer.layerEffects.find((fx) => fx.effectId === 'Liquid glass' && fx.visible);
  const liquidMetalFx = !liquidGlassFx
    ? layer.layerEffects.find((fx) => fx.effectId === 'Liquid metal' && fx.visible)
    : undefined;
  const heatmapFx =
    !liquidGlassFx && !liquidMetalFx
      ? layer.layerEffects.find((fx) => fx.effectId === 'Heatmap' && fx.visible)
      : undefined;
  const surfaceShaderFx =
    !liquidGlassFx && !liquidMetalFx && !heatmapFx
      ? layer.layerEffects.find((fx) => fx.effectId === 'Surface shader' && fx.visible)
      : undefined;

  const heatmapPad = heatmapFx
    ? computeHeatmapPad(Number(heatmapFx.params.outerGlow ?? HEATMAP_DEFAULTS.outerGlow), layer.transform.depth)
    : 0;
  const vectorGeom = resolveLayerVectorGeometry(layer);
  const geom =
    heatmapFx && heatmapPad > 0
      ? new THREE.PlaneGeometry(layer.transform.width + heatmapPad * 2, layer.transform.height + heatmapPad * 2)
      : buildShapeGeometry(
          shapeType,
          layer.transform.width,
          layer.transform.height,
          layer.cornerRadius,
          layer.transform.depth,
          layer.polygonSides ?? 3,
          layer.vectorPoints,
          layer.vectorClosed ?? true,
          Boolean(liquidGlassFx),
          layer.individualCorners ? layer.cornerRadii : undefined,
          vectorGeom ?? undefined,
        );

  const resolvedFills = resolveLayerFills(layer);
  const useMultiFill = requiresMultiFillShader(resolvedFills);
  const primarySolidFill = [...resolvedFills].reverse().find((f) => f.enabled && f.type === 'solid');
  const topEnabledFill = [...resolvedFills].reverse().find((f) => f.enabled);
  const resolvedFillHex =
    primarySolidFill?.type === 'solid'
      ? primarySolidFill.color
      : topEnabledFill && topEnabledFill.type !== 'solid' && topEnabledFill.type !== 'image' && topEnabledFill.stops.length > 0
        ? topEnabledFill.stops[0].color
        : layer.fill.color;

  // GPU SDF mask shader in LayerEffectsApplier handles non-LiquidGlass/non-SurfaceShader masks at full 4K resolution
  const alphaMap =
    liquidGlassFx || liquidMetalFx || heatmapFx || surfaceShaderFx || useMultiFill
      ? createLayerMaskTexture(layer.transform.width, layer.transform.height, layer.mask)
      : null;
  const effectiveOpacity = useMultiFill
    ? layer.opacity / 100
    : (layer.opacity / 100) * (primarySolidFill ? primarySolidFill.opacity / 100 : 0);

  let material: THREE.Material;
  if (liquidGlassFx) {
    material = createLiquidGlassBackdropMaterial(
      {
        frost: Number(liquidGlassFx.params.frost ?? 8),
        refract: Number(liquidGlassFx.params.refract ?? 50),
        disperse: Number(liquidGlassFx.params.disperse ?? 40),
        shine: Number(liquidGlassFx.params.shine ?? 100),
        sheenThickness: Number(liquidGlassFx.params.sheenThickness ?? 3.5),
        specular: Number(liquidGlassFx.params.specular ?? 1.55),
        depth: Number(liquidGlassFx.params.depth ?? 95),
        curvature: Number(liquidGlassFx.params.curvature ?? 50),
        bend: Number(liquidGlassFx.params.bend ?? 40),
        bendWidth: Number(liquidGlassFx.params.bendWidth ?? 12),
        sheenAngle: Number(liquidGlassFx.params.sheenAngle ?? -45),
        glow: Number(liquidGlassFx.params.glow ?? 15),
        veil: Number(liquidGlassFx.params.veil ?? 0),
      },
      {
        opacity: layer.opacity / 100,
        depth: layer.transform.depth,
        width: layer.transform.width,
        height: layer.transform.height,
        cornerRadiusPct: layer.cornerRadius,
        isEllipse: shapeType === 'ellipse',
        alphaMap,
      },
    );
  } else if (liquidMetalFx) {
    material = createLiquidMetalMaterial(
      {
        colorTint: String(liquidMetalFx.params.colorTint ?? 'FFFFFF'),
        speed: Number(liquidMetalFx.params.speed ?? 1),
        repetition: Number(liquidMetalFx.params.repetition ?? 2),
        contour: Number(liquidMetalFx.params.contour ?? 0.4),
        distortion: Number(liquidMetalFx.params.distortion ?? 0.07),
        softness: Number(liquidMetalFx.params.softness ?? 0.1),
        angle: Number(liquidMetalFx.params.angle ?? 70),
        shiftRed: Number(liquidMetalFx.params.shiftRed ?? 0.3),
        shiftBlue: Number(liquidMetalFx.params.shiftBlue ?? 0.3),
        scale: Number(liquidMetalFx.params.scale ?? 1),
      },
      {
        opacity: layer.opacity / 100,
        width: layer.transform.width,
        height: layer.transform.height,
        cornerRadiusPct: layer.cornerRadius,
        isEllipse: shapeType === 'ellipse',
        alphaMap,
        timeSec,
      },
    );
  } else if (heatmapFx) {
    material = createHeatmapMaterial(
      {
        colorBack: String(heatmapFx.params.colorBack ?? HEATMAP_DEFAULTS.colorBack),
        colorCount: Number(heatmapFx.params.colorCount ?? HEATMAP_DEFAULTS.colorCount),
        speed: Number(heatmapFx.params.speed ?? HEATMAP_DEFAULTS.speed),
        contour: Number(heatmapFx.params.contour ?? HEATMAP_DEFAULTS.contour),
        angle: Number(heatmapFx.params.angle ?? HEATMAP_DEFAULTS.angle),
        noise: Number(heatmapFx.params.noise ?? HEATMAP_DEFAULTS.noise),
        innerGlow: Number(heatmapFx.params.innerGlow ?? HEATMAP_DEFAULTS.innerGlow),
        outerGlow: Number(heatmapFx.params.outerGlow ?? HEATMAP_DEFAULTS.outerGlow),
        scale: Number(heatmapFx.params.scale ?? HEATMAP_DEFAULTS.scale),
        rotation: Number(heatmapFx.params.rotation ?? HEATMAP_DEFAULTS.rotation),
        offsetX: Number(heatmapFx.params.offsetX ?? HEATMAP_DEFAULTS.offsetX),
        offsetY: Number(heatmapFx.params.offsetY ?? HEATMAP_DEFAULTS.offsetY),
        color1: String(heatmapFx.params.color1 ?? HEATMAP_DEFAULTS.color1),
        color2: String(heatmapFx.params.color2 ?? HEATMAP_DEFAULTS.color2),
        color3: String(heatmapFx.params.color3 ?? HEATMAP_DEFAULTS.color3),
        color4: String(heatmapFx.params.color4 ?? HEATMAP_DEFAULTS.color4),
        color5: String(heatmapFx.params.color5 ?? HEATMAP_DEFAULTS.color5),
        color6: String(heatmapFx.params.color6 ?? HEATMAP_DEFAULTS.color6),
        color7: String(heatmapFx.params.color7 ?? HEATMAP_DEFAULTS.color7),
        color8: String(heatmapFx.params.color8 ?? HEATMAP_DEFAULTS.color8),
        color9: String(heatmapFx.params.color9 ?? HEATMAP_DEFAULTS.color9),
        color10: String(heatmapFx.params.color10 ?? HEATMAP_DEFAULTS.color10),
      },
      {
        opacity: layer.opacity / 100,
        width: layer.transform.width,
        height: layer.transform.height,
        pad: heatmapPad,
        cornerRadiusPct: layer.cornerRadius,
        isEllipse: shapeType === 'ellipse',
        isPolygon: shapeType === 'polygon',
        polygonSides: layer.polygonSides ?? 3,
        alphaMap,
        timeSec,
      },
    );
  } else if (surfaceShaderFx) {
    material = createSurfaceShaderMaterial(
      {
        preset: String(surfaceShaderFx.params.preset ?? 'Liquid metal'),
        speed: String(surfaceShaderFx.params.speed ?? '1×'),
        repetition: Number(surfaceShaderFx.params.repetition ?? 200),
        contour: Number(surfaceShaderFx.params.contour ?? 71),
        distortion: Number(surfaceShaderFx.params.distortion ?? 7),
        intensity: Number(surfaceShaderFx.params.intensity ?? 20),
        angle: Number(surfaceShaderFx.params.angle ?? 70),
        polish: Number(surfaceShaderFx.params.polish ?? 90),
        phase: Number(surfaceShaderFx.params.phase ?? 256),
      },
      {
        opacity: layer.opacity / 100,
        width: layer.transform.width,
        height: layer.transform.height,
        cornerRadiusPct: layer.cornerRadius,
        isEllipse: shapeType === 'ellipse',
        alphaMap,
        timeSec,
      },
    );
  } else if (useMultiFill) {
    material = createMultiFillShaderMaterial(resolvedFills, {
      opacity: layer.opacity / 100,
      alphaMap,
    });
  } else {
    const glowFx = layer.layerEffects.find(
      (fx) => (fx.effectId === 'Glow' || fx.effectId === 'Agent glow') && fx.visible,
    );
    const fillHex = new THREE.Color(`#${resolvedFillHex.replace(/^#/, '')}`);
    material =
      useLitMaterial || layer.transform.depth > 0.5 || Boolean(glowFx)
        ? new THREE.MeshStandardMaterial({
            color: fillHex,
            roughness: 0.35,
            metalness: 0.1,
            transparent: effectiveOpacity < 1 || Boolean(alphaMap),
            depthWrite: effectiveOpacity >= 0.999 && !alphaMap,
            opacity: effectiveOpacity,
            alphaMap: alphaMap ?? null,
            emissive: glowFx
              ? new THREE.Color(`#${String(glowFx.params.color ?? '3B82F6').replace(/^#/, '')}`)
              : new THREE.Color(0x000000),
            emissiveIntensity: glowFx ? Math.min(2.5, Number(glowFx.params.intensity ?? 1) * 0.65) : 0,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshBasicMaterial({
            color: fillHex,
            transparent: effectiveOpacity < 1 || Boolean(alphaMap),
            depthWrite: effectiveOpacity >= 0.999 && !alphaMap,
            opacity: effectiveOpacity,
            alphaMap: alphaMap ?? null,
            side: THREE.DoubleSide,
          });
  }

  applyBlendMode(material, layer.blendMode);

  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = layer.transform.depth > 0 && effectiveOpacity > 0.001;
  mesh.receiveShadow = true;
  mesh.visible =
    effectiveOpacity > 0.001 ||
    Boolean(liquidGlassFx || liquidMetalFx || heatmapFx || surfaceShaderFx);
  mesh.userData.layerId = layer.id;
  if (liquidGlassFx) mesh.userData.isLiquidGlass = true;
  if (liquidMetalFx) {
    mesh.userData.isLiquidMetal = true;
    mesh.userData.fxAnim = {
      kind: 'liquidMetal',
      speed: Number(liquidMetalFx.params.speed ?? 1),
    };
  }
  if (heatmapFx) {
    mesh.userData.isHeatmap = true;
    mesh.userData.fxAnim = {
      kind: 'heatmap',
      speed: Number(heatmapFx.params.speed ?? HEATMAP_DEFAULTS.speed),
    };
  }
  if (surfaceShaderFx) {
    mesh.userData.isSurfaceShader = true;
    mesh.userData.fxAnim = {
      kind: 'surfaceShader',
      speed: resolveSurfaceShaderSpeed(String(surfaceShaderFx.params.speed ?? '1×')),
    };
  }
  group.add(mesh);

  // Apply all per-layer effects (soft SDF Shadow, Glow, Bloom, Layer blur, Warp, Fabric, Screen, Filters, Spectrum, Trails)
  applyPerLayerEffects(group, mesh, layer, {
    width: layer.transform.width,
    height: layer.transform.height,
    fillHex: resolvedFillHex,
    isEllipse: shapeType === 'ellipse',
    timeSec,
  });

  const strokeMeshes = createMultiStrokeMeshes(layer, vectorGeom);
  for (const strokeMesh of strokeMeshes) {
    group.add(strokeMesh);
  }

  // Thin Line/Arrow shapes get an invisible raycast hit-plane so selecting/dragging/tilting in 3D is effortless
  if ((shapeType === 'line' || shapeType === 'arrow') && !vectorGeom) {
    const hitGeo = new THREE.PlaneGeometry(
      Math.max(16, layer.transform.width),
      Math.max(20, layer.transform.height),
    );
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
      side: THREE.DoubleSide,
    });
    const hitPlane = new THREE.Mesh(hitGeo, hitMat);
    hitPlane.userData.layerId = layer.id;
    hitPlane.userData.isFrameHitPlane = true;
    group.add(hitPlane);
  }

  return group;
}
