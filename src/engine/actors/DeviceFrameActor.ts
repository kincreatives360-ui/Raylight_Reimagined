import * as THREE from 'three';
import { buildShapeGeometry } from '@/engine/actors/shape-geometry';
import { DEVICE_FRAME_SPECS } from '@/engine/assets/devices/device-specs';
import { computeMediaUvRect } from '@/engine/media/image-crop';
import { getCachedImageTexture, getCachedVideoTexture } from '@/engine/media/VideoTexturePool';
import { applyPerLayerEffects } from '@/engine/shaders/layer-effects/LayerEffectsApplier';
import { createLayerMaskTexture } from '@/engine/webgl/MaskRenderer';
import type { LayerNode, MediaAsset } from '@/model/project-document';

/**
 * Procedural PBR 3D Device Frame Actor supporting all 8 Raylight models
 * (`iPhone`..`Billboard`), custom body color, `Screen settings` (Status bar / Home bar),
 * video & image screens, and `Gloss & reflection` (`clearcoat`, `clearcoatRoughness`, `envMapIntensity`).
 */
export function createDeviceFrameActor(
  layer: LayerNode,
  assets: Record<string, MediaAsset>,
  timeSec = 0,
): THREE.Group {
  const group = new THREE.Group();
  group.name = layer.id;
  group.userData.layerId = layer.id;

  const frame = layer.deviceFrame;
  const spec = DEVICE_FRAME_SPECS[frame?.model ?? 'iPhone'];
  const w = Math.max(80, layer.transform.width);
  const h = Math.max(80, layer.transform.height);
  const bodyW = w + spec.bezelPx * 2;
  const bodyH = h + spec.bezelPx * 2 + (spec.hasBrowserChrome ? 36 : 0);

  // 1. Metallic Device Chassis
  const chassisGeom = buildShapeGeometry('rectangle', bodyW, bodyH, spec.cornerRadiusPct, spec.depthPx);
  const chassisColor = frame?.color ? `#${frame.color.replace(/^#/, '')}` : `#${spec.defaultBodyHex}`;
  const chassisMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(chassisColor),
    metalness: 0.82,
    roughness: 0.24,
    clearcoat: 0.65,
    clearcoatRoughness: 0.15,
  });
  const chassisMesh = new THREE.Mesh(chassisGeom, chassisMat);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  chassisMesh.userData.layerId = layer.id;
  group.add(chassisMesh);

  // 2. Glossy Screen Surface (supports both image and video layers)
  const asset = layer.assetId ? assets[layer.assetId] : undefined;
  const screenTex = asset?.url
    ? layer.type === 'video'
      ? getCachedVideoTexture(asset.url, timeSec) ?? createFallbackScreenTexture(w, h, frame?.statusBar, frame?.homeBar)
      : getCachedImageTexture(asset.url)
    : createFallbackScreenTexture(w, h, frame?.statusBar, frame?.homeBar);
  const gloss = (frame?.gloss ?? 50) / 100;
  const reflection = (frame?.reflection ?? 100) / 100;

  const screenGeom = new THREE.PlaneGeometry(w, h);
  if (asset && layer.imageCrop) {
    const img = screenTex?.image as
      | { naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; width?: number; height?: number }
      | undefined;
    const srcW = img?.naturalWidth || img?.videoWidth || img?.width || asset.width || w;
    const srcH = img?.naturalHeight || img?.videoHeight || img?.height || asset.height || h;
    const placement = computeMediaUvRect(w, h, srcW, srcH, layer.imageCrop);
    const uv = screenGeom.attributes.uv;
    if (uv) {
      const uSpan = placement.uMax - placement.uMin;
      const vSpan = placement.vMax - placement.vMin;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, placement.uMin + uv.getX(i) * uSpan, placement.vMin + uv.getY(i) * vSpan);
      }
      uv.needsUpdate = true;
    }
  }
  const screenAlphaMap = createLayerMaskTexture(w, h, layer.mask);
  const screenMat = new THREE.MeshPhysicalMaterial({
    map: screenTex ?? null,
    alphaMap: screenAlphaMap ?? null,
    transparent: Boolean(screenAlphaMap),
    color: new THREE.Color('#ffffff'),
    roughness: Math.max(0.03, 0.35 - gloss * 0.3),
    metalness: 0.05,
    clearcoat: gloss,
    clearcoatRoughness: Math.max(0.02, 0.25 - gloss * 0.2),
    envMapIntensity: reflection * 1.4,
  });
  const screenMesh = new THREE.Mesh(screenGeom, screenMat);
  screenMesh.position.z = spec.depthPx / 2 + 1.2;
  if (spec.hasBrowserChrome) screenMesh.position.y = -18;
  screenMesh.userData.layerId = layer.id;
  group.add(screenMesh);

  if (layer.layerEffects.some((fx) => fx.visible)) {
    applyPerLayerEffects(group, screenMesh, layer, {
      width: w,
      height: h,
      texture: screenTex ?? null,
      fillHex: '182030',
      timeSec,
    });
  }

  // 3. Dynamic Island (iPhone)
  if (spec.hasDynamicIsland) {
    const islandGeom = buildShapeGeometry('rectangle', w * 0.28, 22, 100, 1);
    const islandMat = new THREE.MeshBasicMaterial({ color: 0x050506 });
    const island = new THREE.Mesh(islandGeom, islandMat);
    island.position.set(0, h / 2 - 24, spec.depthPx / 2 + 2.2);
    island.userData.layerId = layer.id;
    group.add(island);
  }

  // 4. Browser Window Traffic-Light Dots
  if (spec.hasBrowserChrome) {
    const dotColors = [0xff5f56, 0xffbd2e, 0x27c93f];
    dotColors.forEach((hex, idx) => {
      const dot = new THREE.Mesh(
        new THREE.CircleGeometry(6, 16),
        new THREE.MeshBasicMaterial({ color: hex }),
      );
      dot.position.set(-bodyW / 2 + 22 + idx * 18, bodyH / 2 - 18, spec.depthPx / 2 + 1.8);
      dot.userData.layerId = layer.id;
      group.add(dot);
    });
  }

  // 5. MacBook Keyboard Base
  if (spec.hasKeyboardBase) {
    const baseGeom = new THREE.BoxGeometry(bodyW * 1.12, 18, bodyH * 0.72);
    const base = new THREE.Mesh(baseGeom, chassisMat);
    base.position.set(0, -bodyH / 2 - 6, bodyH * 0.32);
    base.userData.layerId = layer.id;
    group.add(base);
  }

  return group;
}

function createFallbackScreenTexture(
  w: number,
  h: number,
  statusBar = false,
  homeBar = false,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.max(256, Math.round((512 * h) / Math.max(1, w)));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, '#0c1220');
  grad.addColorStop(0.5, '#131d33');
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle dark UI card motif
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(36, 120, canvas.width - 72, 140);
  ctx.fillStyle = 'rgba(59,130,246,0.28)';
  ctx.fillRect(36, 290, canvas.width - 72, 96);

  if (statusBar) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('9:41', 36, 36);
  }
  if (homeBar) {
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(canvas.width / 2 - 70, canvas.height - 20, 140, 5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.ownedByScene = true;
  tex.needsUpdate = true;
  return tex;
}
