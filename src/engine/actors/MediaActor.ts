import * as THREE from 'three';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { computeMediaUvRect } from '@/engine/media/image-crop';
import { getCachedImageTexture, getCachedVideoTexture } from '@/engine/media/VideoTexturePool';
import { createMultiStrokeMeshes } from '@/engine/paint/stroke-path';
import { applyPerLayerEffects } from '@/engine/shaders/layer-effects/LayerEffectsApplier';
import { createLiquidGlassBackdropMaterial } from '@/engine/shaders/layer-effects/LiquidGlass';
import { applyBlendMode } from '@/engine/webgl/BlendModes';
import { createLayerMaskTexture } from '@/engine/webgl/MaskRenderer';
import type { LayerNode, MediaAsset } from '@/model/project-document';

function resolveSourceDimensions(
  texture: THREE.Texture | undefined,
  asset: MediaAsset | undefined,
  fallbackW: number,
  fallbackH: number,
): { width: number; height: number } {
  const img = texture?.image as
    | { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; width?: number; height?: number }
    | undefined;
  const tw = img?.naturalWidth || img?.videoWidth || img?.width || 0;
  const th = img?.naturalHeight || img?.videoHeight || img?.height || 0;
  if (tw > 0 && th > 0) return { width: tw, height: th };
  if (asset?.width && asset?.height && asset.width > 0 && asset.height > 0) {
    return { width: asset.width, height: asset.height };
  }
  return { width: fallbackW, height: fallbackH };
}

export function createMediaActor(
  layer: LayerNode,
  assets: Record<string, MediaAsset>,
  timeSec = 0,
  useLitMaterial = true,
): THREE.Group {
  const group = new THREE.Group();
  group.name = layer.id;
  group.userData.layerId = layer.id;

  const w = Math.max(16, layer.transform.width);
  const h = Math.max(16, layer.transform.height);
  const asset = layer.assetId ? assets[layer.assetId] : undefined;
  const texture = asset?.url
    ? layer.type === 'video'
      ? getCachedVideoTexture(asset.url, timeSec) ?? undefined
      : getCachedImageTexture(asset.url)
    : undefined;

  const srcDims = resolveSourceDimensions(texture, asset, w, h);
  const placement = computeMediaUvRect(w, h, srcDims.width, srcDims.height, layer.imageCrop);
  group.userData.mediaPlacement = placement;

  const drawW = Math.max(2, w * placement.drawScaleX);
  const drawH = Math.max(2, h * placement.drawScaleY);
  const offsetX = w * placement.drawOffsetX;
  const offsetY = h * placement.drawOffsetY;

  const liquidGlassFx = layer.layerEffects.find((fx) => fx.effectId === 'Liquid glass' && fx.visible);
  const geom =
    layer.cornerRadius > 0 || liquidGlassFx
      ? buildShapeGeometry(
          'rectangle',
          drawW,
          drawH,
          layer.cornerRadius,
          layer.transform.depth,
          3,
          undefined,
          true,
          Boolean(liquidGlassFx),
          layer.individualCorners ? layer.cornerRadii : undefined,
        )
      : new THREE.PlaneGeometry(drawW, drawH);

  // Remap geometry UVs directly so shared cached textures are never mutated across layers
  const uv = geom.attributes.uv;
  if (uv) {
    const uSpan = placement.uMax - placement.uMin;
    const vSpan = placement.vMax - placement.vMin;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, placement.uMin + uv.getX(i) * uSpan, placement.vMin + uv.getY(i) * vSpan);
    }
    uv.needsUpdate = true;
  }

  const alphaMap = liquidGlassFx ? createLayerMaskTexture(drawW, drawH, layer.mask) : null;
  const mat: THREE.Material = liquidGlassFx
    ? createLiquidGlassBackdropMaterial(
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
          width: drawW,
          height: drawH,
          cornerRadiusPct: layer.cornerRadius,
          alphaMap,
        },
      )
    : useLitMaterial
      ? new THREE.MeshStandardMaterial({
          map: texture ?? null,
          color: texture ? new THREE.Color('#ffffff') : new THREE.Color('#182030'),
          roughness: 0.35,
          metalness: 0.1,
          transparent: layer.opacity < 100,
          opacity: layer.opacity / 100,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshBasicMaterial({
          map: texture ?? null,
          color: texture ? new THREE.Color('#ffffff') : new THREE.Color('#182030'),
          transparent: layer.opacity < 100,
          opacity: layer.opacity / 100,
          side: THREE.DoubleSide,
        });

  applyBlendMode(mat, layer.blendMode);

  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(offsetX, offsetY, 0);
  mesh.userData.layerId = layer.id;
  if (liquidGlassFx) mesh.userData.isLiquidGlass = true;
  group.add(mesh);

  applyPerLayerEffects(group, mesh, layer, {
    width: drawW,
    height: drawH,
    texture: texture ?? null,
    fillHex: '182030',
    timeSec,
    uvRect: [placement.uMin, placement.vMin, placement.uMax, placement.vMax],
  });

  const strokeMeshes = createMultiStrokeMeshes(layer, null);
  for (const sm of strokeMeshes) group.add(sm);

  return group;
}
