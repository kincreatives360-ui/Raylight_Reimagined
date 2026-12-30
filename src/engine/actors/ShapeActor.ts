import * as THREE from 'three';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { createLiquidGlassMaterial } from '@/engine/shaders/layer-effects/LiquidGlass';
import { applyBlendMode } from '@/engine/webgl/BlendModes';
import { createLayerMaskTexture } from '@/engine/webgl/MaskRenderer';
import { createStrokeMesh } from '@/engine/webgl/StrokeRenderer';
import type { LayerNode } from '@/model/project-document';

export function createShapeActor(layer: LayerNode, useLitMaterial = true): THREE.Group {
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

  const geom = buildShapeGeometry(
    shapeType,
    layer.transform.width,
    layer.transform.height,
    layer.cornerRadius,
    layer.transform.depth,
    layer.polygonSides ?? 3,
    layer.vectorPoints,
    layer.vectorClosed ?? true,
  );

  const liquidGlassFx = layer.layerEffects.find((fx) => fx.effectId === 'Liquid glass' && fx.visible);
  const alphaMap = createLayerMaskTexture(layer.transform.width, layer.transform.height, layer.mask);
  const effectiveOpacity = (layer.opacity / 100) * (layer.fill.enabled ? layer.fill.opacity / 100 : 0);

  let material: THREE.Material;
  if (liquidGlassFx) {
    const mat = createLiquidGlassMaterial(
      {
        frost: Number(liquidGlassFx.params.frost ?? 27),
        refract: Number(liquidGlassFx.params.refract ?? 50),
        disperse: Number(liquidGlassFx.params.disperse ?? 40),
        shine: Number(liquidGlassFx.params.shine ?? 100),
      },
      layer.opacity / 100,
    );
    if (alphaMap) mat.alphaMap = alphaMap;
    material = mat;
  } else {
    const glowFx = layer.layerEffects.find(
      (fx) => (fx.effectId === 'Glow' || fx.effectId === 'Agent glow') && fx.visible,
    );
    const fillHex = new THREE.Color(`#${layer.fill.color.replace(/^#/, '')}`);
    material =
      useLitMaterial || layer.transform.depth > 0.5 || Boolean(glowFx)
        ? new THREE.MeshStandardMaterial({
            color: fillHex,
            roughness: 0.35,
            metalness: 0.1,
            transparent: effectiveOpacity < 1 || Boolean(alphaMap),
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
            opacity: effectiveOpacity,
            alphaMap: alphaMap ?? null,
            side: THREE.DoubleSide,
          });
  }

  applyBlendMode(material, layer.blendMode);

  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = layer.transform.depth > 0;
  mesh.receiveShadow = true;
  mesh.userData.layerId = layer.id;
  group.add(mesh);

  // Soft Drop Shadow plane when `Shadow` per-layer effect is enabled
  const shadowFx = layer.layerEffects.find((fx) => fx.effectId === 'Shadow' && fx.visible);
  if (shadowFx) {
    const sOpacity = Math.min(1, Math.max(0, Number(shadowFx.params.opacity ?? 50) / 100));
    const shadowMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(`#${String(shadowFx.params.color ?? '000000').replace(/^#/, '')}`),
      transparent: true,
      opacity: sOpacity * (layer.opacity / 100) * 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shadowMesh = new THREE.Mesh(geom, shadowMat);
    shadowMesh.position.set(
      Number(shadowFx.params.x ?? 0),
      -Number(shadowFx.params.y ?? 12),
      -Math.max(4, layer.transform.depth / 2 + 4),
    );
    shadowMesh.scale.setScalar(1 + Number(shadowFx.params.spread ?? 0) / 200);
    group.add(shadowMesh);
  }

  const strokeMesh = createStrokeMesh(
    layer.transform.width,
    layer.transform.height,
    layer.cornerRadius,
    layer.stroke,
  );
  if (strokeMesh) group.add(strokeMesh);

  return group;
}
