import type { Material, ShaderMaterial } from 'three';

// Keep the authored uniforms available to the shared scene updater. The native
// adapter owns the corresponding node material and synchronizes these values.
const sources = new WeakMap<Material, ShaderMaterial>();

export function registerMaterialSource(native: Material, source: ShaderMaterial): void {
  sources.set(native, source);
}

export function getMaterialSource(material: Material): Material {
  return sources.get(material) ?? material;
}
