import * as THREE from 'three';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { getCachedImageTexture, getCachedVideoTexture } from '@/engine/media/VideoTexturePool';
import { applyPerLayerEffects } from '@/engine/shaders/layer-effects/LayerEffectsApplier';
import { createLiquidGlassBackdropMaterial } from '@/engine/shaders/layer-effects/LiquidGlass';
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

  const liquidGlassFx = layer.layerEffects.find((fx) => fx.effectId === 'Liquid glass' && fx.visible);
  const geom =
    layer.cornerRadius > 0 || liquidGlassFx
      ? buildShapeGeometry('rectangle', w, h, layer.cornerRadius, layer.transform.depth, 3, undefined, true, Boolean(liquidGlassFx))
      : new THREE.PlaneGeometry(w, h);

  const alphaMap = liquidGlassFx ? createLayerMaskTexture(w, h, layer.mask) : null;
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
          width: w,
          height: h,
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
  mesh.userData.layerId = layer.id;
  if (liquidGlassFx) mesh.userData.isLiquidGlass = true;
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
