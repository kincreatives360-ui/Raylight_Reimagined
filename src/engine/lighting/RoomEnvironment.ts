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

const ROOM_RIGS: Record<RoomEnvironmentId, RoomLightRig> = {
  Studio: { skyHex: 0xdbe6ff, groundHex: 0x101218, keyHex: 0xffffff, rimHex: 0x6b9cff, baseIntensity: 0.9 },
  Softbox: { skyHex: 0xffffff, groundHex: 0x18181b, keyHex: 0xfff8f0, rimHex: 0xcbd5e1, baseIntensity: 1.15 },
  'Strip light': { skyHex: 0x94a3b8, groundHex: 0x09090b, keyHex: 0xe2e8f0, rimHex: 0x38bdf8, baseIntensity: 0.95 },
  Daylight: { skyHex: 0xbfe3ff, groundHex: 0x2b2926, keyHex: 0xfff5e4, rimHex: 0x93c5fd, baseIntensity: 1.25 },
  'Night city': { skyHex: 0x1e1b4b, groundHex: 0x09090b, keyHex: 0x60a5fa, rimHex: 0xf472b6, baseIntensity: 0.8 },
  Warehouse: { skyHex: 0x64748b, groundHex: 0x171717, keyHex: 0xfef3c7, rimHex: 0x94a3b8, baseIntensity: 0.75 },
};

const pmremCache = new WeakMap<THREE.WebGLRenderer, Map<RoomEnvironmentId, THREE.WebGLRenderTarget>>();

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

  const rig = ROOM_RIGS[envId] ?? ROOM_RIGS.Studio;
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(rig.groundHex);

  const boxGeom = new THREE.BoxGeometry(1, 1, 1);
  const skyMat = new THREE.MeshBasicMaterial({ color: rig.skyHex });
  const keyMat = new THREE.MeshBasicMaterial({ color: rig.keyHex });
  const rimMat = new THREE.MeshBasicMaterial({ color: rig.rimHex });

  // Overhead softbox ceiling panel
  const overhead = new THREE.Mesh(boxGeom, skyMat);
  overhead.position.set(0, 8, 0);
  overhead.scale.set(14, 0.2, 10);
  envScene.add(overhead);

  // Key studio softbox panel
  const keyPanel = new THREE.Mesh(boxGeom, keyMat);
  keyPanel.position.set(9, 3, 5);
  keyPanel.scale.set(0.2, 7, 8);
  envScene.add(keyPanel);

  // Cool/accent rim strip light
  const rimPanel = new THREE.Mesh(boxGeom, rimMat);
  rimPanel.position.set(-9, 2, -4);
  rimPanel.scale.set(0.2, 8, 6);
  envScene.add(rimPanel);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  boxGeom.dispose();
  skyMat.dispose();
  keyMat.dispose();
  rimMat.dispose();

  byEnv.set(envId, rt);
  return rt.texture;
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
