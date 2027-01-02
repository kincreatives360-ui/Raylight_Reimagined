import * as THREE from 'three';
import { computeHeatmapPad, createHeatmapMaterial, HEATMAP_DEFAULTS } from '@/engine/shaders/layer-effects/Heatmap';
import { applyPerLayerEffects } from '@/engine/shaders/layer-effects/LayerEffectsApplier';
import { createLiquidMetalMaterial } from '@/engine/shaders/layer-effects/LiquidMetal';
import { createSurfaceFieldTexture } from '@/engine/shaders/layer-effects/SurfaceFieldTexture';
import {
  createSurfaceShaderMaterial,
  resolveSurfaceShaderSpeed,
} from '@/engine/shaders/layer-effects/SurfaceShaders';
import { resolveLayerFills } from '@/engine/paint/paint-model';
import { renderTextOnPathToCanvas, renderTextToCanvas } from '@/engine/text/TextLayoutEngine';
import { resolveLayerVectorGeometry } from '@/engine/vector/normalize-vector-geometry';
import { applyBlendMode } from '@/engine/webgl/BlendModes';
import { createLayerMaskTexture } from '@/engine/webgl/MaskRenderer';
import type { LayerNode } from '@/model/project-document';

const CRISP_TEXT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * GPU fwidth()-sharpened anti-aliased glyph shader for crisp infinite-zoom 3D typography
 * without bilinear smear under steep camera tilt or zoom.
 */
const CRISP_TEXT_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap;
uniform float uOpacity;
void main() {
  vec4 tex = texture2D(tMap, vUv);
  float w = max(0.02, fwidth(tex.a) * 0.75);
  float sharpA = smoothstep(0.5 - w, 0.5 + w, tex.a);
  float a = mix(tex.a, sharpA, 0.55) * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(tex.rgb, a);
}
`;

const SHIMMER_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap;
uniform float uPhase;
uniform float uIntensity;
void main() {
  float glyphAlpha = texture2D(tMap, vUv).a;
  float sweepX = mix(-0.18, 1.18, uPhase);
  float diagonalX = vUv.x + (vUv.y - 0.5) * 0.38;
  float spread = mix(0.16, 0.32, clamp((uIntensity - 1.0) * 0.5, 0.0, 1.0));
  float band = 1.0 - smoothstep(0.035, spread, abs(diagonalX - sweepX));
  float alpha = glyphAlpha * band * min(1.0, uIntensity * 0.9);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0), alpha);
}
`;

export function createTextActor(
  layer: LayerNode,
  useLitMaterial = true,
  timeSec = 0,
  pathSourceLayer?: LayerNode | null,
): THREE.Group {
  const group = new THREE.Group();
  group.name = layer.id;
  group.userData.layerId = layer.id;

  const typo = layer.typography;
  if (!typo) return group;

  const fills = resolveLayerFills(layer);
  const topFill = [...fills].reverse().find((f) => f.enabled);
  const fillColorHex =
    topFill?.type === 'solid'
      ? topFill.color
      : topFill && topFill.type !== 'image' && topFill.stops.length > 0
        ? topFill.stops[0].color
        : layer.fill.color;

  let w = Math.max(32, layer.transform.width);
  let h = Math.max(32, layer.transform.height);
  const depth = Math.max(0, layer.transform.depth);
  let meshOffsetX = 0;
  let meshOffsetY = 0;

  const pathVectorGeom =
    typo.textPath && pathSourceLayer ? resolveLayerVectorGeometry(pathSourceLayer) : null;
  group.userData.isTextOnPath = Boolean(typo.textPath && pathVectorGeom);
  let canvas: HTMLCanvasElement | null = null;
  if (typo.textPath && pathVectorGeom) {
    const rendered = renderTextOnPathToCanvas(typo, pathVectorGeom, typo.textPath, fillColorHex);
    if (rendered) {
      canvas = rendered.canvas;
      w = rendered.width;
      h = rendered.height;
      meshOffsetX = rendered.centerOffsetX;
      meshOffsetY = -rendered.centerOffsetY;
    } else {
      canvas = renderTextToCanvas(typo, w, h, fillColorHex);
    }
  } else {
    canvas = renderTextToCanvas(typo, w, h, fillColorHex);
  }

  const texture = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 8;
    texture.userData.ownedByScene = true;
    texture.needsUpdate = true;
  }

  const liquidMetalFx = layer.layerEffects.find((fx) => fx.effectId === 'Liquid metal' && fx.visible);
  const heatmapFx = !liquidMetalFx
    ? layer.layerEffects.find((fx) => fx.effectId === 'Heatmap' && fx.visible)
    : undefined;
  const surfaceShaderFx =
    !liquidMetalFx && !heatmapFx
      ? layer.layerEffects.find((fx) => fx.effectId === 'Surface shader' && fx.visible)
      : undefined;
  const heatmapPad = heatmapFx
    ? computeHeatmapPad(Number(heatmapFx.params.outerGlow ?? HEATMAP_DEFAULTS.outerGlow), depth)
    : 0;
  const fieldMap =
    liquidMetalFx || heatmapFx || surfaceShaderFx
      ? createSurfaceFieldTexture(canvas, 256, heatmapFx && canvas ? heatmapPad * (canvas.width / w) : 0)
      : null;
  const alphaMap = liquidMetalFx || heatmapFx || surfaceShaderFx ? createLayerMaskTexture(w, h, layer.mask) : null;

  const geom =
    depth > 0.5
      ? new THREE.BoxGeometry(w, h, depth)
      : new THREE.PlaneGeometry(w + heatmapPad * 2, h + heatmapPad * 2);
  const mat = liquidMetalFx
    ? createLiquidMetalMaterial(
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
          width: w,
          height: h,
          isText: true,
          tMap: texture,
          tFieldMap: fieldMap,
          alphaMap,
          timeSec,
        },
      )
    : heatmapFx
      ? createHeatmapMaterial(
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
            width: w,
            height: h,
            pad: heatmapPad,
            isText: true,
            tMap: texture,
            tFieldMap: fieldMap,
            alphaMap,
            timeSec,
          },
        )
    : surfaceShaderFx
    ? createSurfaceShaderMaterial(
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
          width: w,
          height: h,
          isText: true,
          tMap: texture,
          tFieldMap: fieldMap,
          alphaMap,
          timeSec,
        },
      )
    : useLitMaterial || depth > 0.5
      ? new THREE.MeshStandardMaterial({
          map: texture ?? null,
          color: texture ? new THREE.Color('#ffffff') : new THREE.Color(`#${fillColorHex.replace(/^#/, '')}`),
          transparent: true,
          opacity: layer.opacity / 100,
          roughness: 0.4,
          metalness: 0.05,
          side: THREE.DoubleSide,
        })
      : texture
        ? new THREE.ShaderMaterial({
            vertexShader: CRISP_TEXT_VERT,
            fragmentShader: CRISP_TEXT_FRAG,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: {
              tMap: { value: texture },
              uOpacity: { value: layer.opacity / 100 },
            },
          })
        : new THREE.MeshBasicMaterial({
            color: new THREE.Color(`#${fillColorHex.replace(/^#/, '')}`),
            transparent: true,
            opacity: layer.opacity / 100,
            side: THREE.DoubleSide,
          });

  applyBlendMode(mat, layer.blendMode);
  if (mat instanceof THREE.ShaderMaterial && !surfaceShaderFx && !liquidMetalFx && !heatmapFx) {
    mat.userData.nativeShaderKind = 'text';
  }

  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(meshOffsetX, meshOffsetY, 0);
  mesh.userData.layerId = layer.id;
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

  if (texture && layer.textShimmer) {
    const shimmerMaterial = new THREE.ShaderMaterial({
      vertexShader: CRISP_TEXT_VERT,
      fragmentShader: SHIMMER_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        tMap: { value: texture },
        uPhase: { value: layer.textShimmer.phase },
        uIntensity: { value: layer.textShimmer.intensity },
      },
    });
    const shimmer = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shimmerMaterial);
    shimmerMaterial.userData.nativeShaderKind = 'text-shimmer';
    shimmer.name = `${layer.id}-text-shimmer`;
    shimmer.position.z = depth > 0.5 ? depth / 2 + 0.02 : 0.02;
    shimmer.renderOrder = mesh.renderOrder + 1;
    shimmer.userData.layerId = layer.id;
    shimmer.userData.isTextShimmer = true;
    group.add(shimmer);
  }

  applyPerLayerEffects(group, mesh, layer, {
    width: w,
    height: h,
    texture: texture ?? null,
    fillHex: fillColorHex,
    timeSec,
  });
  return group;
}
