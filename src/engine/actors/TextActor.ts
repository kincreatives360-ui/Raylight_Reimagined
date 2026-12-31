import * as THREE from 'three';
import { applyPerLayerEffects } from '@/engine/shaders/layer-effects/LayerEffectsApplier';
import { renderTextToCanvas } from '@/engine/text/TextLayoutEngine';
import { applyBlendMode } from '@/engine/webgl/BlendModes';
import { createLayerMaskTexture } from '@/engine/webgl/MaskRenderer';
import type { LayerNode } from '@/model/project-document';

export function createTextActor(layer: LayerNode, useLitMaterial = true, timeSec = 0): THREE.Group {
  const group = new THREE.Group();
  group.name = layer.id;
  group.userData.layerId = layer.id;

  const typo = layer.typography;
  if (!typo) return group;

  const w = Math.max(32, layer.transform.width);
  const h = Math.max(32, layer.transform.height);
  const depth = Math.max(0, layer.transform.depth);
  const canvas = renderTextToCanvas(typo, w, h, layer.fill.color);

  const texture = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.userData.ownedByScene = true;
    texture.needsUpdate = true;
  }

  const alphaMap = createLayerMaskTexture(w, h, layer.mask);
  const geom = depth > 0.5 ? new THREE.BoxGeometry(w, h, depth) : new THREE.PlaneGeometry(w, h);
  const mat =
    useLitMaterial || depth > 0.5
      ? new THREE.MeshStandardMaterial({
          map: texture ?? null,
          color: texture ? new THREE.Color('#ffffff') : new THREE.Color(`#${layer.fill.color.replace(/^#/, '')}`),
          transparent: true,
          opacity: layer.opacity / 100,
          alphaMap: alphaMap ?? null,
          roughness: 0.4,
          metalness: 0.05,
          side: THREE.DoubleSide,
        })
      : new THREE.MeshBasicMaterial({
          map: texture ?? null,
          color: texture ? new THREE.Color('#ffffff') : new THREE.Color(`#${layer.fill.color.replace(/^#/, '')}`),
          transparent: true,
          opacity: layer.opacity / 100,
          alphaMap: alphaMap ?? null,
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
    fillHex: layer.fill.color,
    timeSec,
  });
  return group;
}
