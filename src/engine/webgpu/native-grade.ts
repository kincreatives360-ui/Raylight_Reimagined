import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { abs, clamp, dot, exp, float, fract, length, max, min, mix, pow, rtt, smoothstep, texture, texture3D, uv, vec2, vec3, vec4 } from 'three/tsl';
import { buildCurvesLutData } from '@/engine/postfx/shaders/grading/primary-grade.glsl';
import type { ColorGradeState } from '@/stores/video-grade-store';
import type { ColorNode } from '@/engine/webgpu/native-effects';

/** Primary grade in the same order as PRIMARY_GRADE_FRAGMENT_SHADER. */
export function nativeGrade(input: ColorNode, grade: ColorGradeState, texel: Node<'vec2'>, time: Node<'float'>,
  textures: THREE.Texture[], targets: ReturnType<typeof rtt>[]): Node<'vec3'> {
  let col: Node<'vec3'> = input.rgb;
  const luma = vec3(0.2126, 0.7152, 0.0722);
  const original = col;
  const denoiseLuma = Math.max(grade.denoiseLuma, grade.denoise) / 100;
  const denoiseColor = grade.denoiseColor / 100;
  const denoise = Math.max(denoiseLuma, denoiseColor);
  if (denoise > 0) {
    const denoiseTarget = rtt(vec4(col, input.a));
    targets.push(denoiseTarget);
    const center = col;
    let total = center;
    let weights: Node<'float'> = float(1);
    const offsets = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707]];
    for (const [x, y] of offsets) {
      const sample = denoiseTarget.sample(uv().add(vec2(x, y).mul(texel).mul(1.5))).rgb;
      const diff = sample.sub(center);
      const lum = dot(diff, luma);
      const chroma = diff.sub(lum);
      const weight = exp(abs(lum).mul(-(8 + (1 - denoiseLuma) * 32)).sub(length(chroma).mul(8 + (1 - denoiseColor) * 32)));
      total = total.add(sample.mul(weight));
      weights = weights.add(weight);
    }
    col = mix(center, total.div(weights), denoise * (1 - grade.denoiseKeepDetail / 100 * 0.85));
  }
  col = col.mul(Math.pow(2, grade.exposure)).sub(grade.contrastMidpoint / 100).mul(grade.contrast / 100).add(grade.contrastMidpoint / 100);
  col = col.add(vec3(grade.temp * 0.0018, grade.tint * 0.0012, -grade.temp * 0.0018));
  if (grade.wheelsEnabled) {
    const l = grade.lift, o = grade.offset, g = grade.gamma, gain = grade.gain;
    const lift = vec3(l.x * 0.16 + l.luma * 0.002 + o.x * 0.14 + o.luma * 0.0018, -l.y * 0.16 + l.luma * 0.002 - o.y * 0.14 + o.luma * 0.0018, -l.x * 0.16 + l.luma * 0.002 - o.x * 0.14 + o.luma * 0.0018);
    const gamma = vec3(Math.max(0.2, 1 + g.x * 0.35 + g.luma * 0.004), Math.max(0.2, 1 - g.y * 0.35 + g.luma * 0.004), Math.max(0.2, 1 - g.x * 0.35 + g.luma * 0.004));
    const gains = vec3(Math.max(0.1, 1 + gain.x * 0.4 + gain.luma * 0.005), Math.max(0.1, 1 - gain.y * 0.4 + gain.luma * 0.005), Math.max(0.1, 1 - gain.x * 0.4 + gain.luma * 0.005));
    col = pow(max(vec3(0), col.mul(gains).add(lift)), vec3(1).div(gamma));
  }
  if (grade.curvesEnabled) {
    const curve = new THREE.DataTexture(buildCurvesLutData(grade.curves), 256, 1, THREE.RGBAFormat);
    curve.minFilter = curve.magFilter = THREE.LinearFilter;
    curve.needsUpdate = true;
    textures.push(curve);
    const c = clamp(col, 0, 1);
    const r = texture(curve, vec2(c.r, 0.5)).a;
    const g = texture(curve, vec2(c.g, 0.5)).a;
    const b = texture(curve, vec2(c.b, 0.5)).a;
    col = vec3(texture(curve, vec2(r, 0.5)).r, texture(curve, vec2(g, 0.5)).g, texture(curve, vec2(b, 0.5)).b);
    if (grade.hueCurvePoints.some((point) => Math.abs(point - 0.5) > 0.005)) {
      const c = clamp(col, 0, 1);
      const hi = max(c.r, max(c.g, c.b));
      const lo = min(c.r, min(c.g, c.b));
      const l = hi.add(lo).mul(0.5);
      const delta = hi.sub(lo);
      const sat = delta.div(max(0.00001, float(1).sub(abs(l.mul(2).sub(1)))));
      const safe = max(delta, 0.00001);
      const hue = hi.equal(c.r).select(fract(c.g.sub(c.b).div(safe).div(6)),
        hi.equal(c.g).select(c.b.sub(c.r).div(safe).add(2).div(6), c.r.sub(c.g).div(safe).add(4).div(6)));
      const h = delta.lessThan(0.00001).select(float(0), hue);
      const mode = grade.hueCurveMode;
      const byHue = mode === 'Shift one color' || mode === 'Saturate one color' || mode === 'Brighten one color';
      const axis = byHue ? h : mode === 'Saturation by brightness' ? l : sat;
      const pos = byHue ? fract(axis).mul(6) : clamp(axis, 0, 1).mul(5);
      const pts = grade.hueCurvePoints;
      let curve: Node<'float'> = float(pts[5] ?? 0.5);
      for (let i = 4; i >= 0; i--) {
        const a = pts[i] ?? 0.5, b = pts[i + 1] ?? 0.5;
        curve = pos.lessThan(i + 1).select(mix(float(a), float(b), pos.sub(i)), curve);
      }
      if (byHue) curve = pos.greaterThanEqual(5).select(mix(float(pts[5] ?? 0.5), float(pts[0] ?? 0.5), pos.sub(5)), curve);
      const shift = curve.sub(0.5);
      const nh = mode === 'Shift one color' ? fract(h.add(shift.mul(0.5))) : h;
      const nl = mode === 'Brighten one color' ? clamp(l.add(shift.mul(0.5)), 0, 1) : l;
      const ns = mode !== 'Shift one color' && mode !== 'Brighten one color' ? clamp(sat.mul(shift.mul(2).add(1)), 0, 1) : sat;
      const chroma = float(1).sub(abs(nl.mul(2).sub(1))).mul(ns);
      const hueRgb = vec3(abs(fract(nh).mul(6).sub(3)).sub(1), abs(fract(nh.add(2 / 3)).mul(6).sub(3)).sub(1), abs(fract(nh.add(1 / 3)).mul(6).sub(3)).sub(1));
      col = clamp(hueRgb, 0, 1).sub(0.5).mul(chroma).add(nl);
    }
  }
  const lum = dot(col, luma);
  const satMask = float(1).sub(clamp(max(col.r, max(col.g, col.b)).sub(min(col.r, min(col.g, col.b))), 0, 1));
  col = mix(vec3(lum), col, max(0, float(grade.saturation / 100).add(satMask.mul(grade.vibrance / 200))));
  if (grade.lutEnabled && grade.parsedLut && grade.lutIntensity > 0) {
    const lut = grade.parsedLut;
    const data = new Uint8Array(lut.size ** 3 * 4);
    for (let i = 0; i < lut.size ** 3; i++) {
      for (let channel = 0; channel < 3; channel++) data[i * 4 + channel] = Math.round(Math.min(1, Math.max(0, lut.data[i * 3 + channel])) * 255);
      data[i * 4 + 3] = 255;
    }
    const tex = new THREE.Data3DTexture(data, lut.size, lut.size, lut.size);
    tex.format = THREE.RGBAFormat;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    textures.push(tex);
    col = mix(col, texture3D(tex, clamp(col, 0, 1)).rgb, Math.min(1, grade.lutIntensity / 100));
  }
  const aces = (x: typeof col) => clamp(x.mul(x.mul(2.51).add(0.03)).div(x.mul(x.mul(2.43).add(0.59)).add(0.14)), 0, 1);
  const positive = max(vec3(0), col);
  if (grade.toneMapping === 'Auto' || grade.toneMapping === 'ACES') col = aces(positive);
  else if (grade.toneMapping === 'Filmic' || grade.toneMapping === 'Soft highlights (DRT)') col = positive.div(positive.add(1));
  else if (grade.toneMapping === 'AgX' || grade.toneMapping === 'Film') col = pow(aces(positive.mul(0.92)), vec3(0.96));
  const film = grade.filmConfig;
  if (grade.filmEnabled && film.amount > 0) {
    const warmth = film.stock === 'Tungsten 500' ? -0.45 : film.stock === 'Daylight 250' ? 0.2 : film.stock === 'Muted' ? -0.08 : 0;
    const contrast = film.print === 'Premier print' ? 0.5 : film.print === 'Soft print' ? -0.45 : film.print === 'Negative scan' ? -0.2 : 0;
    col = col.mul(Math.pow(2, film.exposure)).mul(vec3(1 + film.red * 0.01, 1 + film.green * 0.01, 1 + film.blue * 0.01))
      .mul(1 - film.density * 0.01).mul(vec3(1 + warmth * 0.08, 1, 1 - warmth * 0.08))
      .sub(0.5).mul(Math.max(0.2, 1 + contrast * 0.15)).add(0.5);
    col = mix(col, vec3(dot(col, luma)), film.bleach / 100 * 0.75 * film.amount / 100);
  }
  if (grade.maskEnabled && grade.maskColorEnabled) {
    const c = clamp(original, 0, 1);
    const hi = max(c.r, max(c.g, c.b));
    const lo = min(c.r, min(c.g, c.b));
    const l = hi.add(lo).mul(0.5);
    const d = hi.sub(lo);
    const sat = d.div(max(0.00001, float(1).sub(abs(l.mul(2).sub(1)))));
    const safe = max(d, 0.00001);
    const hue = hi.equal(c.r).select(fract(c.g.sub(c.b).div(safe).div(6)),
      hi.equal(c.g).select(c.b.sub(c.r).div(safe).add(2).div(6), c.r.sub(c.g).div(safe).add(4).div(6)));
    const h = d.lessThan(0.00001).select(float(0), hue);
    const center = ((grade.maskHue % 360) + 360) % 360 / 360;
    const width = Math.max(1, grade.maskHueWidth) / 360;
    const from = grade.maskSatEnabled ? Math.min(grade.maskSatFrom, grade.maskSatTo) / 100 : 0;
    const to = grade.maskSatEnabled ? Math.max(grade.maskSatFrom, grade.maskSatTo) / 100 : 1;
    let mask = smoothstep(width * 0.72, width, abs(fract(h.sub(center).add(0.5)).sub(0.5))).oneMinus()
      .mul(smoothstep(from, Math.min(1, from + 0.08), sat))
      .mul(smoothstep(Math.max(0, to - 0.08), to, sat).oneMinus());
    if (grade.maskLumaEnabled) {
      const low = Math.min(grade.maskLumaFrom, grade.maskLumaTo) / 100;
      const high = Math.max(grade.maskLumaFrom, grade.maskLumaTo) / 100;
      const lum = dot(original, luma);
      mask = mask.mul(smoothstep(low, low + 0.04, lum)).mul(smoothstep(high - 0.04, high, lum).oneMinus());
    }
    col = mix(original, col, mask);
  }
  const halation = Math.max(grade.finishEffects.includes('Halation') ? 1 : 0, grade.filmEnabled ? film.halation / 100 * film.amount / 100 : 0);
  if (halation > 0) col = col.add(vec3(0.24, 0.06, 0.02).mul(smoothstep(0.65, 1, dot(col, luma))).mul(halation));
  if (grade.finishEffects.includes('Vignette')) col = col.mul(float(1).sub(smoothstep(0.38, 0.88, abs(uv().sub(0.5)).length()).mul(0.58)));
  const grain = Math.max(grade.finishEffects.includes('Film Grain') ? 0.35 : 0, grade.filmEnabled ? film.amount / 100 * 0.35 : 0);
  if (grain > 0) {
    const p = uv().mul(512).add(fract(time.mul(17.3)));
    let p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031));
    p3 = p3.add(dot(p3, p3.yzx.add(33.33)));
    const noise = fract(p3.x.add(p3.y).mul(p3.z)).sub(0.5);
    col = col.add(noise.mul(0.09 * grain));
  }
  col = clamp(col, 0, 1);

  return col;
}
