import * as THREE from 'three';
import type { RoomActor, RoomEnvironmentId } from '@/model/project-document';

export const ALL_ROOM_ENVIRONMENTS: readonly RoomEnvironmentId[] = [
  'Studio',
  'Softbox',
  'Strip light',
  'Daylight',
  'Night city',
  'Warehouse',
] as const;

interface RoomLightRig {
  skyHex: number;
  groundHex: number;
  keyHex: number;
  rimHex: number;
  baseIntensity: number;
}

export const ROOM_RIGS: Record<RoomEnvironmentId, RoomLightRig> = {
  Studio: { skyHex: 0xdbe6ff, groundHex: 0x101218, keyHex: 0xffffff, rimHex: 0x6b9cff, baseIntensity: 0.9 },
  Softbox: { skyHex: 0xffffff, groundHex: 0x18181b, keyHex: 0xfff8f0, rimHex: 0xcbd5e1, baseIntensity: 1.15 },
  'Strip light': { skyHex: 0x94a3b8, groundHex: 0x09090b, keyHex: 0xe2e8f0, rimHex: 0x38bdf8, baseIntensity: 0.95 },
  Daylight: { skyHex: 0xbfe3ff, groundHex: 0x2b2926, keyHex: 0xfff5e4, rimHex: 0x93c5fd, baseIntensity: 1.25 },
  'Night city': { skyHex: 0x1e1b4b, groundHex: 0x09090b, keyHex: 0x60a5fa, rimHex: 0xf472b6, baseIntensity: 0.8 },
  Warehouse: { skyHex: 0x64748b, groundHex: 0x171717, keyHex: 0xfef3c7, rimHex: 0x94a3b8, baseIntensity: 0.75 },
};

const pmremCache = new WeakMap<THREE.WebGLRenderer, Map<RoomEnvironmentId, THREE.WebGLRenderTarget>>();

/** Shared light-tent geometry for both renderer-specific PMREM generators. */
export function createRoomProbe(envId: RoomEnvironmentId): { scene: THREE.Scene; dispose: () => void } {
  const rig = ROOM_RIGS[envId] ?? ROOM_RIGS.Studio;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(rig.groundHex);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const materials = [rig.skyHex, rig.keyHex, rig.rimHex].map((color) => new THREE.MeshBasicMaterial({ color }));
  const panels = [
    { position: [0, 8, 0], scale: [14, 0.2, 10] },
    { position: [9, 3, 5], scale: [0.2, 7, 8] },
    { position: [-9, 2, -4], scale: [0.2, 8, 6] },
  ];
  panels.forEach((panel, index) => {
    const mesh = new THREE.Mesh(geometry, materials[index]);
    mesh.position.fromArray(panel.position);
    mesh.scale.fromArray(panel.scale);
    scene.add(mesh);
  });
  return { scene, dispose: () => { geometry.dispose(); materials.forEach((material) => material.dispose()); } };
}

/**
 * Generates and caches a lightweight procedural studio light-tent PMREM IBL texture per
 * `(WebGLRenderer, RoomEnvironmentId)` so metallic device frames and Liquid Glass have
 * authentic studio reflections with zero external `.hdr` downloads.
 */
function getRoomPmremTexture(
  renderer: THREE.WebGLRenderer,
  envId: RoomEnvironmentId,
): THREE.Texture | null {
  let byEnv = pmremCache.get(renderer);
  if (!byEnv) {
    byEnv = new Map();
    pmremCache.set(renderer, byEnv);
  }
  const cached = byEnv.get(envId);
  if (cached) return cached.texture;

  const probe = createRoomProbe(envId);
  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    const rt = pmrem.fromScene(probe.scene, 0.04);
    byEnv.set(envId, rt);
    return rt.texture;
  } finally {
    pmrem.dispose();
    probe.dispose();
  }
}

/**
 * Disposes all cached PMREM environment render targets associated with a WebGLRenderer.
 */
export function disposeRoomEnvironments(renderer: THREE.WebGLRenderer): void {
  const byEnv = pmremCache.get(renderer);
  if (!byEnv) return;
  for (const rt of byEnv.values()) {
    rt.dispose();
  }
  byEnv.clear();
  pmremCache.delete(renderer);
}

/**
 * Adds Raylight's `Room` environment rig (6 observed environments scaled by `Ambience %`)
 * into a Three.js Scene, attaching both directional/hemi fill and procedural PMREM IBL
 * so metallic device frames and Liquid Glass have realistic reflections.
 */
export function applyRoomEnvironment(
  scene: THREE.Scene,
  room: RoomActor,
  renderer?: THREE.WebGLRenderer,
): void {
  if (!room.enabled) return;
  const rig = ROOM_RIGS[room.environment] ?? ROOM_RIGS.Studio;
  const scale = Math.max(0, room.ambience / 100) * rig.baseIntensity;

  const hemi = new THREE.HemisphereLight(rig.skyHex, rig.groundHex, scale * 0.9);
  scene.add(hemi);

  const rim = new THREE.DirectionalLight(rig.rimHex, scale * 0.65);
  rim.position.set(-700, 450, -500);
  scene.add(rim);

  if (renderer) {
    const envTex = getRoomPmremTexture(renderer, room.environment);
    if (envTex) {
      scene.environment = envTex;
      scene.environmentIntensity = Math.min(2.0, scale);
    }
  }
}
