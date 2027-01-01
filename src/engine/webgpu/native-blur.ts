import type { Node } from 'three/webgpu';
import { clamp, max, uv, vec2, vec4 } from 'three/tsl';
import type { ColorNode } from '@/engine/webgpu/native-effects';

export type NativeSample = (position: Node<'vec2'>) => ColorNode;
export type NativeTarget = (node: ColorNode, scale?: number) => NativeSample;

/** Separable Gaussian and dual-Kawase pyramid used by the native compositor. */
export function createNativeBlur(target: NativeTarget, texel: Node<'vec2'>) {
  const edge = (sample: NativeSample, q: Node<'vec2'>, fade: boolean): ColorNode => {
    const c = sample(q.clamp(0.0005, 0.9995));
    if (!fade) return c;
    const inside = q.x.greaterThanEqual(0).and(q.x.lessThanEqual(1)).and(q.y.greaterThanEqual(0)).and(q.y.lessThanEqual(1));
    return c.mul(inside.select(1, 0));
  };
  const gaussian = (sample: NativeSample, scale: number, direction: Node<'vec2'>, fade: boolean): NativeSample => {
    const q = (p: Node<'vec2'>): ColorNode => {
      let c: ColorNode = edge(sample, p, fade).mul(0.14476);
      for (const [offset, weight] of [[1.41176, 0.22653], [3.29412, 0.13049], [5.17647, 0.05279], [7.05882, 0.01483], [8.94118, 0.00298]]) {
        const d = direction.mul(offset);
        c = c.add(edge(sample, p.add(d), fade).add(edge(sample, p.sub(d), fade)).mul(weight));
      }
      return vec4(c);
    };
    // TSL evaluates the kernel with the target's full-screen UVs.
    return target(q(uv()), scale);
  };
  const blur = (source: NativeSample, radius: number, fade: boolean): ColorNode => {
    if (radius < 0.1) return source(uv());
    const level = radius <= 12 ? 0 : radius <= 32 ? 1 : radius <= 75 ? 2 : radius <= 140 ? 3 : 4;
    let current = source;
    for (let i = 1; i <= level; i++) current = down(current, i);
    const scaled = radius / (1 << level);
    const passes = scaled > 10 ? 3 : 2;
    const stride = Math.max(0.25, scaled / (passes * 4.2));
    const scale = 1 / (1 << level);
    for (let p = 0; p < passes; p++) {
      const step = stride * (0.85 + p * 0.25) / scale;
      current = gaussian(current, scale, vec2(step, 0).mul(texel), fade);
      current = gaussian(current, scale, vec2(0, step).mul(texel), fade);
    }
    for (let i = level - 1; i >= 0; i--) {
      const s = 1 / (1 << i);
      current = gaussian(current, s, vec2(0.55 / s, 0).mul(texel), fade);
      current = gaussian(current, s, vec2(0, 0.55 / s).mul(texel), fade);
    }
    return current(uv());
  };
  function down(source: NativeSample, level: number): NativeSample {
    const p = uv(), d = texel.mul(1 << (level - 1));
    let c: ColorNode = edge(source, p, false).mul(0.125);
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      c = c.add(edge(source, p.add(vec2(x * 2, y * 2).mul(d)), false).mul(0.03125));
      c = c.add(edge(source, p.add(vec2(x, y).mul(d)), false).mul(0.125));
    }
    for (const [x, y] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
      c = c.add(edge(source, p.add(vec2(x, y).mul(d)), false).mul(0.0625));
    }
    return target(vec4(c), 1 / (1 << level));
  }
  const bloom = (source: NativeSample, threshold: number, spread: number, deep: boolean): ColorNode => {
    const knee = deep ? 0.35 : 0.22;
    const pre = source(uv());
    const lum = max(pre.r, max(pre.g, pre.b));
    const soft = clamp(lum.sub(threshold).add(knee), 0, 2 * knee).pow(2).div(4 * knee);
    const contrib = max(soft, lum.sub(threshold)).div(max(lum, 0.0001));
    const levels: NativeSample[] = [target(vec4(pre.rgb.mul(max(0, contrib)), pre.a))];
    for (let i = 1; i < 5; i++) {
      const scale = 1 / (1 << i);
      let current = down(levels[i - 1], i);
      const step = 0.75 * spread / scale;
      current = gaussian(current, scale, vec2(step, 0).mul(texel), false);
      current = gaussian(current, scale, vec2(0, step).mul(texel), false);
      levels.push(current);
    }
    let low = levels[4];
    for (let i = 3; i >= 0; i--) {
      const higher = levels[i], lower = low, d = texel.mul((1 << (i + 1)) * spread);
      let c: ColorNode = vec4(0);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
        const weight = (x === 0 ? 2 : 1) * (y === 0 ? 2 : 1) / 16;
        c = c.add(edge(lower, uv().add(vec2(x, y).mul(d)), false).mul(weight));
      }
      low = target(vec4(higher(uv()).add(c.mul(deep ? 0.85 : 0.62))), 1 / (1 << i));
    }
    return low(uv());
  };
  return { blur, bloom };
}
