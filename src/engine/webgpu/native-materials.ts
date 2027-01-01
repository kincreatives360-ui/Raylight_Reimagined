import * as THREE from 'three/webgpu';
import { abs, atan, clamp, fwidth, length, max, min, mix, mod, smoothstep, texture, uniform, uv, vec2 } from 'three/tsl';
import { registerMaterialSource } from '@/engine/webgl/native-material-source';
import { createNativeLayerMaterial } from '@/engine/webgpu/native-layer-materials';
import { copyNativeMaterialState } from '@/engine/webgpu/native-material-state';

const updates = new WeakMap<THREE.Material, () => void>();

/** Convert the shared actor's supported GLSL materials to native TSL nodes. */
function createNativeMaterial(source: THREE.ShaderMaterial): THREE.Material | null {
  const kind: unknown = source.userData.nativeShaderKind;
  const layer = createNativeLayerMaterial(source);
  if (layer) {
    registerMaterialSource(layer.material, source);
    updates.set(layer.material, layer.update);
    return layer.material;
  }
  if (kind !== 'text' && kind !== 'text-shimmer' && kind !== 'stroke') return null;
  const u = source.uniforms;
  const material = new THREE.MeshBasicNodeMaterial();
  copyNativeMaterialState(source, material, 0.004);

  if (kind === 'text') {
    const glyph = texture(u.tMap.value as THREE.Texture);
    const opacity = uniform(Number(u.uOpacity.value));
    const width = max(0.02, fwidth(glyph.a).mul(0.75));
    const sharp = smoothstep(floatSub(0.5, width), width.add(0.5), glyph.a);
    material.colorNode = glyph.rgb;
    material.opacityNode = mix(glyph.a, sharp, 0.55).mul(opacity);
    updates.set(material, () => { opacity.value = Number(u.uOpacity.value); });
  } else if (kind === 'text-shimmer') {
    const glyph = texture(u.tMap.value as THREE.Texture);
    const phase = uniform(Number(u.uPhase.value));
    const intensity = uniform(Number(u.uIntensity.value));
    const spread = mix(0.16, 0.32, clamp(intensity.sub(1).mul(0.5), 0, 1));
    const diagonal = uv().x.add(uv().y.sub(0.5).mul(0.38));
    const sweep = mix(-0.18, 1.18, phase);
    const band = smoothstep(0.035, spread, abs(diagonal.sub(sweep))).oneMinus();
    material.colorNode = uniform(new THREE.Color(0xffffff));
    material.opacityNode = glyph.a.mul(band).mul(min(1, intensity.mul(0.9)));
    updates.set(material, () => {
      phase.value = Number(u.uPhase.value);
      intensity.value = Number(u.uIntensity.value);
    });
  } else {
    const quad = u.uQuadSize.value as THREE.Vector2;
    const half = u.uHalfBox.value as THREE.Vector2;
    const p = uv().sub(0.5).mul(vec2(quad.x, quad.y));
    const radius = Math.min(Number(u.uRadius.value), half.x, half.y);
    const q = abs(p).sub(vec2(half.x, half.y)).add(radius);
    const d = min(max(q.x, q.y), 0).add(length(max(q, 0))).sub(radius);
    const sw = Number(u.uStrokeWidth.value);
    const align = Number(u.uAlignMode.value);
    const inner = align < 0.5 ? -sw : align < 1.5 ? -sw * 0.5 : 0;
    const outer = align < 0.5 ? 0 : align < 1.5 ? sw * 0.5 : sw;
    const aa = max(0.75, fwidth(d));
    let band = smoothstep(aa.negate().add(inner), aa.add(inner), d)
      .mul(smoothstep(aa.negate().add(outer), aa.add(outer), d).oneMinus());
    const sides = u.uSides.value as THREE.Vector4;
    const norm = abs(p.div(vec2(half.x, half.y)));
    const side = norm.y.greaterThanEqual(norm.x).select(
      p.y.greaterThanEqual(0).select(sides.x, sides.z),
      p.x.greaterThanEqual(0).select(sides.y, sides.w),
    );
    band = band.mul(side);
    const dash = Number(u.uDashLen.value);
    const gap = Number(u.uDashGap.value);
    if (dash > 0.5 && gap > 0.5) {
      const arc = atan(p.y, p.x).div(6.2831853).add(0.5).mul((half.x + half.y) * 4);
      band = band.mul(smoothstep(aa.negate().add(dash), aa.add(dash), mod(arc, dash + gap)).oneMinus());
    }
    const opacity = uniform(Number(u.uOpacity.value));
    material.colorNode = uniform(u.uColor.value as THREE.Color);
    material.opacityNode = clamp(band.mul(opacity), 0, 1);
    updates.set(material, () => { opacity.value = Number(u.uOpacity.value); });
  }
  registerMaterialSource(material, source);
  return material;
}

// TSL subtraction needs a node on the left when the right side is a node.
import { float } from 'three/tsl';
import type { Node } from 'three/webgpu';
function floatSub(value: number, node: Node<'float'>) {
  return float(value).sub(node);
}

/** Run after scene updates, including individual layer replacements. */
export function updateNativeMaterials(scene: THREE.Scene): boolean {
  let supported = true;
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.material) return;
    const convert = (material: THREE.Material): THREE.Material => {
      if (material instanceof THREE.ShaderMaterial) {
        const native = createNativeMaterial(material);
        if (!native) { supported = false; return material; }
        return native;
      }
      updates.get(material)?.();
      return material;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(convert) : convert(mesh.material);
  });
  return supported;
}
