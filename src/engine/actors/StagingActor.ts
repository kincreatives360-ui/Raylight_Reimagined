import * as THREE from 'three';
import type { StagingPreset } from '@/model/project-document';

export const ALL_STAGING_PRESETS: readonly StagingPreset[] = ['Desk', 'Studio', 'Hand'] as const;

const microRoughnessCache = new Map<StagingPreset, THREE.CanvasTexture>();
let contactAoTexture: THREE.CanvasTexture | null = null;

/**
 * Generates a cached <4 KB procedural micro-imperfection roughness map per staging preset
 * so grazing highlights break naturally instead of reading as flat CG plastic.
 */
function getMicroRoughnessMap(preset: StagingPreset): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = microRoughnessCache.get(preset);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Deterministic hash noise
      const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const noise = h - Math.floor(h);
      let val: number;
      if (preset === 'Desk') {
        // Subtle fine wood/slate grain
        const grain = Math.sin(y * 0.45 + Math.sin(x * 0.08) * 3.0) * 0.5 + 0.5;
        val = 165 + grain * 42 + (noise - 0.5) * 18;
      } else if (preset === 'Studio') {
        // Matte cyclorama micro-plaster
        val = 212 + (noise - 0.5) * 26;
      } else {
        // Organic pedestal grain
        val = 158 + (noise - 0.5) * 34;
      }
      const c = Math.max(0, Math.min(255, Math.round(val)));
      const idx = (y * size + x) * 4;
      data[idx] = c;
      data[idx + 1] = c;
      data[idx + 2] = c;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.needsUpdate = true;
  microRoughnessCache.set(preset, tex);
  return tex;
}

/**
 * Generates a cached soft radial contact-AO texture for grounded `MultiplyBlending` shadow planes.
 */
function getContactAoTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (contactAoTexture) return contactAoTexture;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.24)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  contactAoTexture = new THREE.CanvasTexture(canvas);
  contactAoTexture.needsUpdate = true;
  return contactAoTexture;
}

function createContactAoMesh(width: number, depth: number, yPos: number, zPos: number): THREE.Mesh | null {
  const aoTex = getContactAoTexture();
  if (!aoTex) return null;
  const geom = new THREE.PlaneGeometry(width, depth);
  const mat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    blending: THREE.MultiplyBlending,
    depthWrite: false,
    toneMapped: false, // Anti-CG Rule H1: prevent ACESFilmic from washing contact AO seams gray
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, yPos, zPos);
  return mesh;
}

/**
 * Builds shadow-receiving 3D staging geometry (`Desk`, `Studio`, `Hand`) aligned to the shot plane
 * with procedural micro-roughness maps and grounded `toneMapped: false` contact AO.
 */
export function createStagingActor(preset: StagingPreset): THREE.Group {
  const group = new THREE.Group();
  group.name = `staging-${preset.toLowerCase()}`;
  const roughMap = getMicroRoughnessMap(preset);

  if (preset === 'Desk') {
    const geom = new THREE.BoxGeometry(3600, 40, 2200);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1a1b1f'),
      roughness: 0.72,
      roughnessMap: roughMap ?? null,
      metalness: 0.08,
    });
    const desk = new THREE.Mesh(geom, mat);
    desk.position.set(0, -560, -100);
    desk.receiveShadow = true;
    group.add(desk);

    const ao = createContactAoMesh(920, 620, -539, -20);
    if (ao) group.add(ao);
  } else if (preset === 'Studio') {
    const geom = new THREE.PlaneGeometry(4800, 3200);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0f1116'),
      roughness: 0.88,
      roughnessMap: roughMap ?? null,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const floor = new THREE.Mesh(geom, mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -580, 0);
    floor.receiveShadow = true;
    group.add(floor);

    const ao = createContactAoMesh(980, 680, -579, 0);
    if (ao) group.add(ao);
  } else {
    // Hand silhouette pedestal
    const geom = new THREE.CylinderGeometry(180, 240, 420, 32);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2a2420'),
      roughness: 0.65,
      roughnessMap: roughMap ?? null,
      metalness: 0.05,
    });
    const base = new THREE.Mesh(geom, mat);
    base.position.set(0, -680, -40);
    base.receiveShadow = true;
    group.add(base);
  }

  return group;
}
