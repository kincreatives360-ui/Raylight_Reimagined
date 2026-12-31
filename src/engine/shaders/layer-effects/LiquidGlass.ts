import * as THREE from 'three';

export interface LiquidGlassParams {
  frost: number; // default 27
  refract: number; // default 50 %
  disperse: number; // default 40 %
  shine: number; // default 100 %
}

export const LIQUID_GLASS_DEFAULTS: LiquidGlassParams = {
  frost: 27,
  refract: 50,
  disperse: 40,
  shine: 100,
};

/**
 * Physically-based refractive glass material matching Raylight's observed `Liquid glass`
 * per-layer effect (`Frost 27, Refract 50%, Disperse 40%, Shine 100%`).
 */
export function createLiquidGlassMaterial(
  params: Partial<LiquidGlassParams> = {},
  opacity = 1,
): THREE.MeshPhysicalMaterial {
  const frost = params.frost ?? LIQUID_GLASS_DEFAULTS.frost;
  const refract = params.refract ?? LIQUID_GLASS_DEFAULTS.refract;
  const disperse = params.disperse ?? LIQUID_GLASS_DEFAULTS.disperse;
  const shine = params.shine ?? LIQUID_GLASS_DEFAULTS.shine;

  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    transmission: Math.min(0.98, 0.55 + (refract / 100) * 0.42),
    ior: 1.15 + (refract / 100) * 0.65,
    thickness: 24 + (refract / 100) * 40,
    attenuationColor: new THREE.Color('#f4f8ff'),
    attenuationDistance: 240,
    roughness: Math.min(0.85, Math.max(0.02, frost / 100)),
    metalness: 0.02,
    clearcoat: Math.min(1, shine / 100),
    clearcoatRoughness: 0.08,
    dispersion: (disperse / 100) * 4.5,
    specularIntensity: Math.min(1, shine / 100),
    transparent: opacity < 0.99,
    opacity: Math.max(0.15, opacity),
    side: THREE.DoubleSide,
  });
}
