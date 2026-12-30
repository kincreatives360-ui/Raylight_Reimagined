import * as THREE from 'three';
import type { BlendMode } from '@/model/project-document';

export const ALL_BLEND_MODES: readonly BlendMode[] = [
  'Normal',
  'Darken',
  'Multiply',
  'Lighten',
  'Screen',
  'Add',
  'Difference',
] as const;

/**
 * Maps Raylight's 7 observed Layer Blend Modes onto Three.js material blending equations.
 */
export function applyBlendMode(material: THREE.Material, mode: BlendMode): void {
  switch (mode) {
    case 'Normal':
      material.blending = THREE.NormalBlending;
      return;
    case 'Multiply':
      material.blending = THREE.MultiplyBlending;
      return;
    case 'Add':
      material.blending = THREE.AdditiveBlending;
      return;
    case 'Darken':
      material.blending = THREE.CustomBlending;
      material.blendEquation = THREE.MinEquation;
      material.blendSrc = THREE.OneFactor;
      material.blendDst = THREE.OneFactor;
      return;
    case 'Lighten':
      material.blending = THREE.CustomBlending;
      material.blendEquation = THREE.MaxEquation;
      material.blendSrc = THREE.OneFactor;
      material.blendDst = THREE.OneFactor;
      return;
    case 'Screen':
      material.blending = THREE.CustomBlending;
      material.blendEquation = THREE.AddEquation;
      material.blendSrc = THREE.OneMinusDstColorFactor;
      material.blendDst = THREE.OneFactor;
      return;
    case 'Difference':
      material.blending = THREE.CustomBlending;
      material.blendEquation = THREE.ReverseSubtractEquation;
      material.blendSrc = THREE.OneFactor;
      material.blendDst = THREE.OneFactor;
      return;
  }
}
