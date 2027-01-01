import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { abs, clamp, cos, dot, float, floor, fract, length, max, mix, mod, normalize, pow, sin, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { POST_EFFECT_SCHEMAS } from '@/engine/postfx/effect-schemas';
import { buildGradientLutBytes, parseGradientStops } from '@/engine/postfx/gradient-map';
import { LOOK_PRESETS, type GradeLookId } from '@/stores/video-grade-store';
import type { PostEffectNode } from '@/model/project-document';
import type { createNativeBlur } from '@/engine/webgpu/native-blur';

export type ColorNode = Node<'vec4'>;
type Sample = (position: Node<'vec2'>) => ColorNode;

export interface NativeEffectContext {
  input: ColorNode;
  sample: Sample;
  texel: Node<'vec2'>;
  time: Node<'float'>;
  textures: THREE.Texture[];
  depth: Node<'float'>;
  sampleDepth: (position: Node<'vec2'>) => Node<'float'>;
  near: number;
  far: number;
  focus: Node<'float'>;
  lens: number;
  sceneSize: number;
  height: number;
  pixelRatio: number;
  blur: ReturnType<typeof createNativeBlur>;
  source: Sample;
}

/** Translate the compositor's effect controls to TSL. Sampling uses the preceding pass. */
export function nativeEffect(fx: PostEffectNode, ctx: NativeEffectContext): ColorNode {
  const { input, sample, texel, time } = ctx;
  const controls = POST_EFFECT_SCHEMAS[fx.effectId].params;
  const numbers = controls.filter((c) => c.kind === 'scrub');
  const selects = controls.filter((c) => c.kind === 'select');
  const colors = controls.filter((c) => c.kind === 'color');
  const p = (i: number) => Number(fx.params[numbers[i]?.key] ?? numbers[i]?.defaultValue ?? 0);
  const mode = (i: number) => {
    const c = selects[i];
    return c ? Math.max(0, c.options.indexOf(String(fx.params[c.key] ?? c.defaultValue))) : 0;
  };
  const color = (i: number) => {
    const c = colors[i];
    const v = new THREE.Color('#' + String(c ? fx.params[c.key] ?? c.defaultValue : 'FFFFFF').replace(/^#/, ''));
    return vec3(v.r, v.g, v.b);
  };
  const pos = uv();
  const base = input.rgb;
  const lum = vec3(0.2126, 0.7152, 0.0722);
  const gray = dot(base, lum);
  const rgba = (rgb: Node<'vec3'>) => vec4(rgb, input.a);
  const edge = (q: Node<'vec2'>, m: number): ColorNode => {
    if (m === 0) return sample(abs(mod(q, 2).sub(1)).oneMinus());
    if (m === 2) return sample(fract(q));
    const c = sample(clamp(q, 0.0005, 0.9995));
    if (m === 3) {
      const inside = q.x.greaterThanEqual(0).and(q.x.lessThanEqual(1)).and(q.y.greaterThanEqual(0)).and(q.y.lessThanEqual(1));
      return c.mul(inside.select(float(1), float(0)));
    }
    return c;
  };
  const hash = (v: Node<'vec2'>) => fract(sin(dot(v, vec2(127.1, 311.7))).mul(43758.5453123));
  const noise = (v: Node<'vec2'>) => {
    const i = floor(v), f = fract(v), u = f.mul(f).mul(float(3).sub(f.mul(2)));
    return mix(mix(hash(i), hash(i.add(vec2(1, 0))), u.x), mix(hash(i.add(vec2(0, 1))), hash(i.add(1)), u.x), u.y);
  };
  const fbm = (v: Node<'vec2'>) => {
    let sum: Node<'float'> = float(0);
    for (let i = 0; i < 4; i++) sum = sum.add(noise(v.mul(2.03 ** i)).mul(0.5 ** (i + 1)));
    return sum;
  };
  const angle = (degrees: number) => vec2(Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180));
  // Match GLSL's interleaved gradient noise at pixel centers.
  const pixel = pos.div(texel);
  const ign = fract(fract(dot(pixel, vec2(0.06711056, 0.00583715))).mul(52.9829189));
  const vogel = (i: number) => {
    const a = ign.mul(2 * Math.PI).add(i * 2.39996323);
    return vec2(cos(a), sin(a));
  };
  const disk = (center: Node<'vec2'>, radius: number, edgeMode: number, count = 16): ColorNode => {
    let sum: ColorNode = vec4(0), weight = 0;
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt((i + 0.5) / count) * radius;
      const w = Math.exp(-1.8 * i / count);
    sum = sum.add(edge(center.add(vogel(i).mul(texel).mul(r)), edgeMode).mul(w));
      weight += w;
    }
    return sum.div(weight);
  };
  switch (fx.effectId) {
    case 'Brightness': return rgba(base.mul(p(0) / 100));
    case 'Contrast': return rgba(base.sub(0.5).mul(p(0) / 100).add(0.5));
    case 'Saturate': return rgba(mix(vec3(dot(base, vec3(0.299, 0.587, 0.114))), base, p(0) / 100));
    case 'Grayscale': return rgba(mix(base, vec3(dot(base, vec3(0.299, 0.587, 0.114))), p(0) / 100));
    case 'Invert': return rgba(mix(base, base.oneMinus(), p(0) / 100));
    case 'Sepia': return rgba(mix(base, vec3(dot(base, vec3(0.393, 0.769, 0.189)), dot(base, vec3(0.349, 0.686, 0.168)), dot(base, vec3(0.272, 0.534, 0.131))), p(0) / 100));
    case 'Hue rotate': {
      const a = p(0) * Math.PI / 180, axis = vec3(0.57735);
      const cross = vec3(axis.y.mul(base.z).sub(axis.z.mul(base.y)), axis.z.mul(base.x).sub(axis.x.mul(base.z)), axis.x.mul(base.y).sub(axis.y.mul(base.x)));
      return rgba(base.mul(Math.cos(a)).add(cross.mul(Math.sin(a))).add(axis.mul(dot(axis, base)).mul(1 - Math.cos(a))));
    }
    case 'Tint': return rgba(mix(base, mix(color(0), color(1), gray), p(0) / 100));
    case 'Fill': return rgba(mix(base, color(0), p(0) / 100));
    case 'Color grade': {
      const look = LOOK_PRESETS[String(fx.params.look ?? 'None') as GradeLookId];
      let c = base.mul(2 ** (p(0) + (look?.exposure ?? 0))).sub(0.5).mul((look?.contrast ?? 100) / 100).add(0.5);
      c = c.add(vec3((look?.temp ?? 0) * 0.0018, (look?.tint ?? 0) * 0.0012, -(look?.temp ?? 0) * 0.0018));
      return rgba(clamp(mix(vec3(dot(c, lum)), c, p(1) / 100 * (look?.saturation ?? 100) / 100), 0, 2));
    }
    case 'Levels': {
      const level = (v: Node<'float'>) => mix(float(p(3) / 100), float(p(4) / 100), pow(clamp(v.sub(p(0) / 100).div(Math.max(0.005, p(1) / 100 - p(0) / 100)), 0, 1), 1 / Math.max(0.05, p(2))));
      const m = mode(0);
      return rgba(vec3(m === 0 || m === 1 ? level(base.r) : base.r, m === 0 || m === 2 ? level(base.g) : base.g, m === 0 || m === 3 ? level(base.b) : base.b));
    }
    case 'Channels': {
      const pick = (m: number) => [base.r, base.g, base.b, input.a, gray, float(1), float(0)][m];
      return vec4(pick(mode(0)), pick(mode(1)), pick(mode(2)), pick(mode(3)));
    }
    case 'Gradient map': {
      const lut = new THREE.DataTexture(buildGradientLutBytes(parseGradientStops(fx.params.stopsJson, String(fx.params.preset ?? 'Sunwash'))), 256, 1, THREE.RGBAFormat);
      lut.minFilter = lut.magFilter = THREE.LinearFilter;
      lut.needsUpdate = true;
      ctx.textures.push(lut);
      const t = clamp(gray.sub(0.5).div(Math.max(0.1, p(2) / 100)).add(0.5 + p(1) / 100), 0, 1);
      const s = texture(lut, vec2(t, 0.5));
      return rgba(mix(base, s.rgb, clamp(s.a.mul(p(0) / 100), 0, 1)));
    }
    case 'Vignette': {
      const d = length(pos.sub(0.5).mul(vec2(1.35, 1))).mul(0.6 + p(0) / 100 * 0.85);
      return rgba(base.mul(smoothstep(0.25, 0.95, d).oneMinus()));
    }
    case 'Edge fade': {
      const fade = (v: Node<'float'>, n: number) => n > 0.01 ? smoothstep(0, n / 100, v) : float(1);
      const mask = fade(pos.y.oneMinus(), p(0)).mul(fade(pos.y, p(1))).mul(fade(pos.x, p(2))).mul(fade(pos.x.oneMinus(), p(3)));
      return rgba(mix(color(0), base, mask));
    }
    case 'Lens distortion':
    case 'Fisheye': {
      const v = pos.mul(2).sub(1);
      const k = fx.effectId === 'Fisheye' ? p(0) / 100 * 0.65 : (mode(0) === 0 ? 1 : -1) * p(0) / 180 * 0.42;
      return edge(v.mul(float(1).add(dot(v, v).mul(k))).mul(0.5).add(0.5), 1);
    }
    case 'Transform': {
      const aspect = texel.y.div(texel.x);
      const v = pos.sub(0.5).sub(vec2(p(0), -p(1)).mul(texel));
      const x = v.x.mul(aspect), y = v.y, a = -p(3) * Math.PI / 180;
      return edge(vec2(x.mul(Math.cos(a)).add(y.mul(Math.sin(a))).div(aspect), y.mul(Math.cos(a)).sub(x.mul(Math.sin(a)))).div(Math.max(0.05, p(2))).add(0.5), 1);
    }
    case 'RGB split':
    case 'Color split': {
      const rgb = fx.effectId === 'RGB split';
      const dir = rgb ? (mode(0) === 0 ? angle(p(1)).mul(p(0)).mul(texel) : pos.sub(0.5).mul(2 * p(0)).mul(texel))
        : (mode(0) === 0 ? pos.sub(0.5).mul(p(0) / 100 * 0.035) : angle(p(2)).mul(p(0) / 100 * 0.035 * 0.65));
      const m = rgb ? mode(1) : 1;
      if (rgb || p(1) < 2) return rgba(vec3(edge(pos.add(dir), m).r, base.g, edge(pos.sub(dir), m).b));
      let sum: Node<'vec3'> = vec3(0), weight = 0;
      for (let i = 0; i < 6; i++) {
        const f = (i + 0.5) / 6, w = 1 - Math.abs(f - 0.5);
        const d = dir.mul(1 + (f * 1.6 - 1) * p(1) / 100);
        sum = sum.add(vec3(edge(pos.add(d), m).r, edge(pos.add(d.mul(0.15)), m).g, edge(pos.sub(d), m).b).mul(w));
        weight += w;
      }
      return rgba(sum.div(weight));
    }
    case 'Blur': return ctx.blur.blur(ctx.source, p(0) * ctx.pixelRatio, mode(0) === 1);
    case 'Ghost': {
      const center = pos.sub(vec2(p(1) * 3, 0).mul(texel));
      const radius = Math.max(0, p(2) * 1.4);
      return mix(input, radius < 0.25 ? edge(center, 1) : disk(center, radius, 1), Math.min(1, p(0) / 100));
    }
    case 'Motion blur':
    case 'Streak blur': {
      const motion = fx.effectId === 'Motion blur';
      if ((motion ? p(0) / 360 * 28 : p(0)) < 0.2) return input;
      const dir = (motion ? vec2(p(0) / 360 * 28, 0) : angle(p(1)).mul(p(0))).mul(texel);
      let sum: ColorNode = vec4(0), weight: Node<'float'> = float(0);
      for (let i = 0; i < 24; i++) {
        const t = float((i + 0.5) / 24 - 0.5).add(ign.sub(0.5).div(24)).mul(2);
        const w = pow(float(Math.E), t.mul(t).mul(motion ? -2.2 : -2.4));
        sum = sum.add(edge(pos.add(dir.mul(t)), motion ? 1 : mode(0)).mul(w));
        weight = weight.add(w);
      }
      return sum.div(max(0.0001, weight));
    }
    case 'Glitch': {
      const n = hash(vec2(floor(pos.y.mul(24)), floor(time.mul(Math.max(1, p(1)) * 8))));
      const shift = n.sub(0.5).mul(0.04 * p(0) / 100).mul(n.greaterThanEqual(0.75).select(float(1), float(0)));
      return rgba(vec3(edge(pos.add(vec2(shift, 0)), 1).r, base.g, edge(pos.sub(vec2(shift, 0)), 1).b));
    }
    case 'Displace': {
      const v = pos.mul(vec2(texel.y.div(texel.x), 1)).mul(4);
      const d = mode(0) === 0 ? angle(p(1)).mul(fbm(v).sub(0.5).mul(2)) : vec2(fbm(v.add(vec2(3.1, 1.7))).sub(0.5), fbm(v.add(vec2(8.4, 5.2))).sub(0.5)).mul(2);
      return edge(pos.add(d.mul(p(0)).mul(texel)), mode(1));
    }
    case 'Glass': {
      const v = pos.mul(vec2(texel.y.div(texel.x), 1)).mul(4.5);
      const h = fbm(v);
      const grad = vec2(fbm(v.add(vec2(0.025, 0))).sub(h), fbm(v.add(vec2(0, 0.025))).sub(h)).div(0.025);
      const refract = pos.add(grad.mul(p(0) * 0.45).mul(texel));
      const rainbow = vec2(p(4) / 100 * 6, 0).mul(texel);
      const m = mode(0);
      const at = (q: Node<'vec2'>) => vec3(edge(q.add(rainbow), m).r, edge(q, m).g, edge(q.sub(rainbow), m).b);
      let c: Node<'vec3'> = at(refract);
      if (p(1) >= 0.25) {
        c = vec3(0);
        let weight = 0;
        for (let i = 0; i < 16; i++) {
          const r = Math.sqrt((i + 0.5) / 16) * p(1), w = Math.exp(-1.6 * i / 16);
          c = c.add(at(refract.add(vogel(i).mul(texel).mul(r))).mul(w));
          weight += w;
        }
        c = c.div(weight);
      }
      const light = angle(p(3));
      const spec = pow(max(0, dot(normalize(vec3(grad.mul(1.5), 1)), normalize(vec3(light, 0.65)))), 14);
      return rgba(c.add(color(0).mul(spec).mul(p(2) * 0.65)));
    }
    case 'Depth of field': {
      const { depth, sampleDepth, focus, lens, sceneSize } = ctx;
      const metersPerPx = Math.max(10, sceneSize) / 100 / Math.max(1, ctx.height);
      const coc = (z: Node<'float'>) => {
        const zm = z.mul(metersPerPx);
        const fm = Math.max(0.012, lens / 1000);
        const focusM = max(0.05, focus.mul(metersPerPx));
        return clamp(abs(zm.sub(focusM)).div(max(0.05, zm)).mul(float(fm * fm / Math.max(0.15, p(0)) / 0.024 * ctx.height).div(max(0.04, focusM.sub(fm)))), 0, 48);
      };
      const radius = coc(depth);
      let sum: Node<'vec3'> = vec3(0), weights: Node<'float'> = float(0);
      for (let i = 0; i < 32; i++) {
        const r = Math.sqrt((i + 0.5) / 32);
        const scale = mode(1) === 1 ? vec2(0.55, 1.45) : mode(1) === 2
          ? vec2(float(1).add(length(pos.sub(0.5)).mul(0.4)), float(1).sub(length(pos.sub(0.5)).mul(0.28)))
          : mode(1) === 3 ? vec2(1.06) : vec2(1);
        const q = clamp(pos.add(vogel(i).mul(r).mul(radius).mul(scale).mul(texel)), 0.0005, 0.9995);
        const s = sample(q).rgb, z = sampleDepth(q);
        const raw = (v: Node<'float'>) => float(ctx.far / (ctx.far - ctx.near))
          .sub(float(ctx.far * ctx.near / (ctx.far - ctx.near)).div(max(0.0001, v)));
        const depthWeight = raw(z).greaterThanEqual(raw(depth).sub(0.0004)).select(float(1), clamp(coc(z).div(max(0.5, radius)), 0.15, 1));
        const boost = smoothstep(Number(fx.params.highlightsAbove ?? 70) / 100, 1, dot(s, lum)).mul(p(4) / 100 * 3).add(1);
        const w = depthWeight.mul(1 - r * 0.4 * (mode(1) === 3 ? 0.65 : 0.2)).mul(boost);
        sum = sum.add(s.mul(w)); weights = weights.add(w);
      }
      return rgba(radius.greaterThanEqual(0.35).select(sum.div(max(0.0001, weights)), base));
    }
    case 'Gradient wipe': {
      const order = mode(0) === 0 ? pos.x : fbm(pos.mul(5));
      const reverse = Boolean(fx.params.brightFirst ?? false);
      const soft = Math.max(0.005, p(1) / 100), comp = p(0) / 100;
      return input.mul(smoothstep(comp - soft, comp + soft, reverse ? order.oneMinus() : order));
    }
    case 'Film grain': {
      const scale = 0.65 + 0.9 * mode(0) / 6;
      const cell = floor(pos.div(texel).div(Math.max(0.5, p(1) * scale)));
      const t = floor(time.mul(24)).mul(0.137);
      const mono = hash(cell.add(vec2(t, t.mul(1.7)))).sub(0.5);
      const rgb = vec3(mono, hash(cell.add(vec2(t.add(17.3), t.mul(2.1)))).sub(0.5), hash(cell.add(vec2(t.add(43.1), t.mul(0.9)))).sub(0.5));
      const grain = mix(rgb, vec3(mono), fx.params.monochrome ? 1 : 0.6);
      const tone = mix(float(0.45), float(1), smoothstep(0.05, 0.45, gray)).mul(mix(float(1), float(0.55), smoothstep(0.75, 1, gray)));
      return rgba(base.add(grain.mul(0.22 * p(0) / 100 * scale).mul(tone)));
    }
    case 'Atmosphere': {
      const tint = color(0).add(0.12), amt = p(0) / 100;
      let c = mix(base, tint, pos.y.oneMinus().mul(0.65).add(0.35).mul(p(1) / 100 * 0.55 * amt));
      const mist = smoothstep(0.15, 0.95, pos.y.mul(0.7).add(fbm(pos.mul(3.5).add(vec2(time.mul(0.05), 0))).mul(0.5)));
      c = mix(c, tint.add(0.18), mist.mul(p(2) / 100 * 0.45 * amt));
      return rgba(mix(c, c.mul(1 - p(3) / 100 * 0.22).add(tint.add(0.08).mul(p(3) / 100 * 0.35)), amt));
    }
    case 'Bloom':
    case 'Glow': {
      const bloom = fx.effectId === 'Bloom';
      const deep = bloom ? mode(0) === 1 : p(1) > 45;
      const spread = bloom ? (deep ? 1.55 : 1) : Math.min(2.2, Math.max(0.55, p(1) / 32));
      const energy = ctx.blur.bloom(ctx.source, (bloom ? p(1) : p(0)) / 100, spread, deep).rgb
        .mul(bloom ? vec3(1) : color(0)).mul((bloom ? p(0) : p(2)) * (deep ? 0.42 : 0.32));
      return rgba(!bloom && mode(0) === 0 ? float(1).sub(clamp(base, 0, 1)).mul(float(1).sub(clamp(energy, 0, 1))).oneMinus() : base.add(energy));
    }
    case 'Stop motion': return input; // Applied to scene time by the host.
    default: {
      const unhandled: never = fx.effectId;
      throw new Error(`Unsupported native effect: ${unhandled}`);
    }
  }
}
