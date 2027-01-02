import * as THREE from 'three';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { getCachedImageTexture, getCachedVideoTexture } from '@/engine/media/VideoTexturePool';
import { applyPerLayerEffects } from '@/engine/shaders/layer-effects/LayerEffectsApplier';
import { createLiquidGlassShaderMaterial } from '@/engine/shaders/layer-effects/LiquidGlass';
import { applyBlendMode } from '@/engine/webgl/BlendModes';
import { createLayerMaskTexture } from '@/engine/webgl/MaskRenderer';
import { createStrokeMesh } from '@/engine/webgl/StrokeRenderer';
import type { LayerNode, MediaAsset } from '@/model/project-document';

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

  const geom =
    layer.cornerRadius > 0
      ? buildShapeGeometry('rectangle', w, h, layer.cornerRadius, 0)
      : new THREE.PlaneGeometry(w, h);

  const liquidGlassFx = layer.layerEffects.find((fx) => fx.effectId === 'Liquid glass' && fx.visible);
  const alphaMap = liquidGlassFx ? createLayerMaskTexture(w, h, layer.mask) : null;

  const mat = liquidGlassFx
    ? createLiquidGlassShaderMaterial({
        params: {
          frost: Number(liquidGlassFx.params.frost ?? 27),
          refract: Number(liquidGlassFx.params.refract ?? 50),
          disperse: Number(liquidGlassFx.params.disperse ?? 40),
          shine: Number(liquidGlassFx.params.shine ?? 100),
        },
        opacity: layer.opacity / 100,
        width: w,
        height: h,
        cornerRadius: layer.cornerRadius,
        shapeKind: 'rectangle',
        layerMap: texture ?? null,
        layerMapMix: texture ? 0.35 : 0,
        alphaMap,
      })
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
  mesh.userData.layerId = layer.id;
  group.add(mesh);

  applyPerLayerEffects(group, mesh, layer, {
    width: w,
    height: h,
    texture: texture ?? null,
    fillHex: '182030',
    timeSec,
  });

  const strokeMesh = createStrokeMesh(w, h, layer.cornerRadius, layer.stroke);
  if (strokeMesh) group.add(strokeMesh);

  return group;
}
