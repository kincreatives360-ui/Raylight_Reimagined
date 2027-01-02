import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { abs, atan, clamp, cos, cross, dot, exp, float, floor, fract, length, max, min, mix, smoothstep, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { copyNativeMaterialState } from '@/engine/webgpu/native-material-state';

/** TSL equivalents of the shared analytical field and layer surface shaders. */
export function createNativeLayerMaterial(source: THREE.ShaderMaterial): { material: THREE.Material; update: () => void } | null {
  const kind: unknown = source.userData.nativeShaderKind;
  if (kind !== 'soft-field' && kind !== 'layer-surface') return null;
  const u = source.uniforms;
  const n = (key: string) => Number(u[key].value);
  const v2 = (key: string) => { const v = u[key].value as THREE.Vector2; return vec2(v.x, v.y); };
  const color = (key: string) => uniform(u[key].value as THREE.Color);
  const opacity = uniform(n('uOpacity'));
  const material = new THREE.MeshBasicNodeMaterial();
  copyNativeMaterialState(source, material, 0.002);
  if (kind === 'soft-field') {
    const half = v2('uHalfBox');
    const p = uv().sub(0.5).mul(v2('uQuadSize'));
    const radius = Math.min(n('uRadius'), (u.uHalfBox.value as THREE.Vector2).x, (u.uHalfBox.value as THREE.Vector2).y);
    const q = abs(p).sub(half).add(radius);
    const box = min(max(q.x, q.y), 0).add(length(max(q, 0))).sub(radius);
    const h = u.uHalfBox.value as THREE.Vector2;
    const d = n('uIsEllipse') > 0.5 ? length(p.div(max(vec2(1), half))).sub(1).mul(Math.min(h.x, h.y)) : box;
    const sigma = Math.max(1, n('uBlur') * 0.55);
    let field = n('uIsRing') > 0.5
      ? exp(abs(d).negate().div(sigma)).mul(smoothstep(-sigma * 1.5, 0, d))
      : float(1).sub(d.div(sigma * 1.25).tanh()).mul(0.5);
    const angle = uniform(n('uSweepAngle'));
    if (n('uSweepStrength') > 0.01) {
      const sweep = cos(atan(p.y, p.x).sub(angle)).mul(0.45).add(0.55);
      field = field.mul(mix(1, sweep, n('uSweepStrength')));
    }
    material.colorNode = color('uColor');
    material.opacityNode = clamp(field.mul(opacity), 0, 1);
    return { material, update: () => { opacity.value = n('uOpacity'); angle.value = n('uSweepAngle'); } };
  }

  const size = v2('uContentSize');
  const half = size.mul(0.5);
  const p = uv().sub(0.5).mul(v2('uQuadSize'));
  const radius = n('uCornerRadius');
  const map = n('uHasMap') > 0.5 ? u.tMap.value as THREE.Texture : null;
  const uvRectVal = (u.uUvRect?.value as THREE.Vector4 | undefined) ?? new THREE.Vector4(0, 0, 1, 1);
  const uvMin = vec2(uvRectVal.x, uvRectVal.y);
  const uvMax = vec2(uvRectVal.z, uvRectVal.w);
  const fill = color('uFillColor');
  const rounded = (pos: Node<'vec2'>, boxHalf: Node<'vec2'>, r: number) => {
    const q = abs(pos).sub(boxHalf).add(r);
    return min(max(q.x, q.y), 0).add(length(max(q, 0))).sub(r);
  };
  const sample = (pos: Node<'vec2'>) => {
    const h = u.uContentSize.value as THREE.Vector2;
    let d = rounded(pos, half, Math.min(radius, h.x / 2, h.y / 2));
    if (n('uIsEllipse') > 0.5) d = length(pos.div(max(vec2(1), half))).sub(1).mul(Math.min(h.x, h.y) / 2);
    else if (n('uIsPolygon') > 0.5) {
      const sector = 2 * Math.PI / Math.max(3, n('uPolygonSides'));
      const angle = atan(pos.y, pos.x);
      d = cos(floor(angle.div(sector).add(0.5)).mul(sector).sub(angle)).mul(length(pos)).sub(Math.min(h.x, h.y) / 2);
    }
    const edge = smoothstep(-0.75, 0.75, d).oneMinus();
    const localUv = clamp(pos.div(max(vec2(1), size)).add(0.5), 0, 1);
    const mappedUv = clamp(mix(uvMin, uvMax, localUv), 0.001, 0.999);
    const tex = map ? texture(map, mappedUv) : vec4(fill, 1);
    return vec4(tex.rgb, tex.a.mul(edge));
  };
  const blur = n('uBlurPx');
  const mode = n('uBlurMode');
  const direction = vec2(Math.cos(n('uBlurAngle')), Math.sin(n('uBlurAngle')));
  let col = sample(p);
  if (blur >= 0.25) {
    const effective = mode === 1 ? smoothstep(0.05, 0.95, clamp(dot(p.div(max(vec2(1), size)), direction).add(0.5), 0, 1)).mul(blur)
      : mode === 3 ? clamp(length(p.div(max(vec2(1), half))), 0, 1).mul(blur) : float(blur);
    let acc: Node<'vec4'> = vec4(0);
    let weight = 0;
    for (let i = 0; i < 16; i++) {
      const w = Math.exp(mode === 2 ? -2.2 * (((i + 0.5) / 16 - 0.5) * 2) ** 2 : -1.6 * i / 16);
      const offset = mode === 2 ? direction.mul(((i + 0.5) / 16 - 0.5) * 2)
        : vec2(Math.cos(i * 2.39996323), Math.sin(i * 2.39996323)).mul(Math.sqrt((i + 0.5) / 16));
      const s = sample(p.add(offset.mul(effective)));
      acc = acc.add(vec4(s.rgb.mul(s.a), s.a).mul(w));
      weight += w;
    }
    col = vec4(acc.rgb.div(max(0.0001, acc.a)), acc.a.div(weight));
  }
  let alpha = col.a;
  if (n('uMaskEnabled') > 0.5) {
    const mh = u.uContentSize.value as THREE.Vector2;
    const hx = Math.max(2, mh.x / 2 + n('uMaskGrow'));
    const hy = Math.max(2, mh.y / 2 + n('uMaskGrow'));
    const md = n('uMaskEllipse') > 0.5 ? length(p.div(vec2(hx, hy))).sub(1).mul(Math.min(hx, hy))
      : rounded(p, vec2(hx, hy), Math.min(radius, hx, hy));
    const feather = Math.max(0.75, n('uMaskFeather'));
    let mask = smoothstep(-feather, feather, md).oneMinus();
    if (n('uMaskInvert') > 0.5) mask = mask.oneMinus();
    alpha = alpha.mul(mix(1 - n('uMaskOpacity'), 1, mask));
  }
  let rgb = col.rgb.mul(Math.pow(2, n('uExposure')) * n('uBrightness'))
    .sub(0.5).mul(n('uContrast')).add(0.5)
    .add(vec3(n('uTemp') * 0.18, n('uTint') * 0.12, -n('uTemp') * 0.18));
  rgb = mix(vec3(dot(rgb, vec3(0.2126, 0.7152, 0.0722))), rgb, n('uSaturate'));
  const angle = n('uHueRad');
  if (Math.abs(angle) > 0.001) {
    const axis = vec3(0.57735);
    rgb = rgb.mul(Math.cos(angle)).add(cross(axis, rgb).mul(Math.sin(angle))).add(axis.mul(dot(axis, rgb)).mul(1 - Math.cos(angle)));
  }
  const offset = uniform(n('uSpectrumOffset'));
  if (n('uSpectrumAmt') > 0.001) {
    const a = n('uSpectrumAngle');
    const t = fract(dot(p.div(max(vec2(1), size)), vec2(Math.cos(a), Math.sin(a))).mul(n('uSpectrumRepeats')).add(0.5).add(offset));
    const spec = mix(mix(color('uSpec0'), color('uSpec1'), clamp(t.mul(2), 0, 1)), color('uSpec2'), clamp(t.sub(0.5).mul(2), 0, 1));
    rgb = mix(rgb, spec, n('uSpectrumAmt'));
  }
  if (n('uScreenEnabled') > 0.5) {
    const cell = fract(p.add(half).div(Math.max(2, n('uPixelSize'))));
    const scan = smoothstep(0.65, 0.95, cell.y).mul(n('uScanlines') * 0.45).oneMinus();
    const sub = smoothstep(0, 0.2, cell.x).mul(smoothstep(0.8, 1, cell.x).oneMinus()).mul(0.15).add(0.85);
    rgb = rgb.mul(scan).mul(sub);
  }
  material.colorNode = mix(clamp(rgb, 0, 2), vec3(1), n('uBackdropAmount'));
  material.opacityNode = alpha.mul(opacity);
  return { material, update: () => { opacity.value = n('uOpacity'); offset.value = n('uSpectrumOffset'); } };
}
