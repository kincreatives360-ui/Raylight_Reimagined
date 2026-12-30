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

/**
 * Adds Raylight's `Room` environment rig (6 observed environments scaled by `Ambience %`)
 * into a Three.js Scene so metallic device frames and Liquid Glass have realistic reflections.
 */
export function applyRoomEnvironment(scene: THREE.Scene, room: RoomActor): void {
  if (!room.enabled) return;
  const rig = ROOM_RIGS[room.environment] ?? ROOM_RIGS.Studio;
  const scale = Math.max(0, room.ambience / 100) * rig.baseIntensity;

  const hemi = new THREE.HemisphereLight(rig.skyHex, rig.groundHex, scale * 0.9);
  scene.add(hemi);

  const rim = new THREE.DirectionalLight(rig.rimHex, scale * 0.65);
  rim.position.set(-700, 450, -500);
  scene.add(rim);
}
