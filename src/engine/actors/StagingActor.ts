import * as THREE from 'three';
import type { StagingPreset } from '@/model/project-document';

export const ALL_STAGING_PRESETS: readonly StagingPreset[] = ['Desk', 'Studio', 'Hand'] as const;

/**
 * Builds shadow-receiving 3D staging geometry (`Desk`, `Studio`, `Hand`) aligned to the shot plane.
 */
export function createStagingActor(preset: StagingPreset): THREE.Group {
  const group = new THREE.Group();
  group.name = `staging-${preset.toLowerCase()}`;

  if (preset === 'Desk') {
    const geom = new THREE.BoxGeometry(3600, 40, 2200);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1a1b1f'),
      roughness: 0.72,
      metalness: 0.08,
    });
    const desk = new THREE.Mesh(geom, mat);
    desk.position.set(0, -560, -100);
    desk.receiveShadow = true;
    group.add(desk);
  } else if (preset === 'Studio') {
    const geom = new THREE.PlaneGeometry(4800, 3200);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0f1116'),
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const floor = new THREE.Mesh(geom, mat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -580, 0);
    floor.receiveShadow = true;
    group.add(floor);
  } else {
    // Hand silhouette pedestal
    const geom = new THREE.CylinderGeometry(180, 240, 420, 32);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2a2420'),
      roughness: 0.65,
      metalness: 0.05,
    });
    const base = new THREE.Mesh(geom, mat);
    base.position.set(0, -680, -40);
    base.receiveShadow = true;
    group.add(base);
  }

  return group;
}
