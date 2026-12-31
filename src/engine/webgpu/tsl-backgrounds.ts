import * as THREE from 'three/webgpu';
import {
  Fn,
  abs,
  atan,
  clamp,
  cos,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  max,
  mix,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { getCachedImageTexture } from '@/engine/media/VideoTexturePool';
import { getBackgroundShader } from '@/engine/shaders/backgrounds';
import { resolveImageBackgroundUrl } from '@/engine/shaders/backgrounds/curated-images';
import {
  DEFAULT_BG_PALETTE,
  normalizeBgHex,
  resolveBgShaderUniforms,
} from '@/engine/shaders/backgrounds/types';
import type { BackgroundShaderId, CompBackground, MediaAsset } from '@/model/project-document';

/**
 * Zone A (0-Compute Fragment-Safe) TSL Node implementations for all 18 Raylight
 * procedural background shaders. Each shader ID has its own dedicated TSL math
 * matching its WebGL2 GLSL counterpart, auto-compiling to WGSL on WebGPU and GLSL on WebGL2.
 */

function createBgUniforms(
  width: number,
  height: number,
  def: ReturnType<typeof getBackgroundShader>,
) {
  const pal = def.defaultPalette ?? DEFAULT_BG_PALETTE;
  return {
    uTime: uniform(0),
    uResolution: uniform(new THREE.Vector2(width, height)),
    uColor: uniform(new THREE.Color(normalizeBgHex(def.defaultColor))),
    uAccent: uniform(new THREE.Color(normalizeBgHex(def.defaultAccent, '2E6BE6'))),
    uPal0: uniform(new THREE.Color(normalizeBgHex(pal[0]))),
    uPal1: uniform(new THREE.Color(normalizeBgHex(pal[1], '2E6BE6'))),
    uPal2: uniform(new THREE.Color(normalizeBgHex(pal[2], '7C3AED'))),
    uPal3: uniform(new THREE.Color(normalizeBgHex(pal[3], 'EC4899'))),
    uPal4: uniform(new THREE.Color(normalizeBgHex(pal[4], '06B6D4'))),
    uP0: uniform(100),
    uP1: uniform(100),
    uP2: uniform(100),
    uP3: uniform(100),
    uAngle: uniform(0),
  };
}

type TslBgUniforms = ReturnType<typeof createBgUniforms>;

type Vec2Node = ReturnType<typeof vec2>['xy'];

const tslHash2 = (p: Vec2Node) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453123));

const tslNoise2 = (p: Vec2Node) => {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(vec2(3.0).sub(f.mul(2.0)));
  const a = tslHash2(i);
  const b = tslHash2(i.add(vec2(1.0, 0.0)));
  const c = tslHash2(i.add(vec2(0.0, 1.0)));
  const d = tslHash2(i.add(vec2(1.0, 1.0)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
};

function buildTslBackgroundNode(shaderId: BackgroundShaderId, u: TslBgUniforms) {
  return Fn(() => {
    const vUv = uv();
    const t = u.uTime;
    const p0 = u.uP0.mul(0.01);
    const p1 = u.uP1.mul(0.01);
    const p2 = u.uP2.mul(0.01);
    const p3 = u.uP3.mul(0.01);
    const ang = u.uAngle.mul(0.0174532925);
    const c = cos(ang);
    const s = sin(ang);
    const centered = vUv.sub(0.5);
    const aspect = u.uResolution.x.div(max(float(1.0), u.uResolution.y));
    const centeredAspect = vec2(centered.x.mul(aspect), centered.y);
    const rotAspect = vec2(
      centeredAspect.x.mul(c).sub(centeredAspect.y.mul(s)),
      centeredAspect.x.mul(s).add(centeredAspect.y.mul(c)),
    );
    const rotUv = vec2(
      centered.x.mul(c).sub(centered.y.mul(s)),
      centered.x.mul(s).add(centered.y.mul(c)),
    ).add(0.5);

    // 1. Organic Pack (6 distinct shaders)
    if (shaderId === 'Silk') {
      const p = vUv.mul(2.0).sub(1.0);
      const waves = max(float(0.1), p0);
      const focus = max(float(0.1), p1);
      const w = sin(p.x.mul(3.0).mul(waves).add(t.mul(0.7)).add(cos(p.y.mul(2.4).mul(waves).sub(t.mul(0.5)))));
      const ribbon = exp(abs(p.y.mul(1.4).sub(w.mul(0.45))).mul(-2.5).mul(focus));
      const baseCol = mix(u.uColor, u.uAccent, clamp(ribbon.mul(p2), float(0.0), float(1.0)));
      const col = baseCol.add(vec3(pow(ribbon, float(4.0)).mul(0.35).mul(p3)));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Mesh Gradient') {
      const warped = vUv.add(
        vec2(
          sin(vUv.y.mul(4.0).mul(p0).add(t)),
          cos(vUv.x.mul(4.0).mul(p0).sub(t.mul(0.8))),
        ).mul(0.15).mul(p1),
      );
      const c1 = mix(u.uPal0, u.uPal1, smoothstep(float(0.0), float(1.0), warped.x));
      const c2 = mix(u.uPal2, u.uPal3, smoothstep(float(0.0), float(1.0), warped.x));
      const baseCol = mix(c1, c2, smoothstep(float(0.0), float(1.0), warped.y));
      const blended = mix(baseCol, u.uPal4, tslNoise2(warped.mul(3.0).add(t.mul(0.3))).mul(0.35).mul(p2));
      const grain = tslHash2(vUv.mul(u.uResolution).add(t)).sub(0.5).mul(0.04).mul(p3);
      return vec4(clamp(blended.add(vec3(grain)), vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Warp') {
      const p = centeredAspect.mul(2.0);
      const r = length(p);
      const a = atan(p.y, p.x).add(r.mul(2.5).mul(p0)).add(t.mul(0.5));
      const q = vec2(cos(a), sin(a)).mul(r).mul(float(1.0).add(sin(r.mul(6.0).sub(t)).mul(0.35).mul(p1)));
      const n = tslNoise2(q.mul(2.5).add(t.mul(0.25)));
      const col0 = mix(u.uPal0, u.uPal1, smoothstep(float(0.2), float(0.8), n));
      const col1 = mix(col0, u.uPal2, smoothstep(float(0.4), float(0.9), sin(q.x.mul(3.0)).mul(0.5).add(0.5)).mul(p3));
      const col = col1.add(u.uPal3.mul(exp(r.mul(-2.5)).mul(0.4).mul(p2)));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Grain Gradient') {
      const sc = max(float(0.2), p0);
      const n = tslNoise2(vUv.mul(2.5).mul(sc).add(vec2(t.mul(0.2), t.mul(-0.15))));
      const g1 = mix(u.uPal0, u.uPal1, smoothstep(float(0.0), float(1.0), vUv.x.add(n.mul(0.3).mul(p2))));
      const g2 = mix(g1, u.uPal2, smoothstep(float(0.0), float(1.0), vUv.y));
      const col = mix(u.uColor, g2, clamp(p1, float(0.0), float(1.0)));
      const grain = tslHash2(vUv.mul(u.uResolution).add(fract(t))).sub(0.5).mul(0.08).mul(p3);
      return vec4(clamp(col.add(vec3(grain)), vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Watercolor') {
      const sc = max(float(0.2), p0);
      const n1 = tslNoise2(vUv.mul(4.0).mul(sc).add(t.mul(0.1)));
      const n2 = tslNoise2(vUv.mul(8.0).mul(sc).sub(t.mul(0.08)).add(n1.mul(p1)));
      const wash = mix(mix(u.uPal0, u.uPal1, n1), u.uPal2, n2.mul(0.6));
      const col = mix(u.uColor, wash, clamp(p2.mul(0.65), float(0.0), float(1.0)));
      const paper = tslHash2(vUv.mul(u.uResolution).mul(0.5)).mul(0.05).mul(p3);
      return vec4(clamp(col.sub(vec3(paper)), vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Flow Light') {
      const sc = max(float(0.2), p0);
      const f = sin(rotUv.x.mul(5.0).mul(sc).add(t.mul(0.6).mul(p1)).add(tslNoise2(rotUv.mul(3.0)).mul(2.0)));
      const band = smoothstep(float(-0.6), float(0.8), f.mul(p2));
      const col0 = mix(u.uPal0, u.uPal1, band);
      const col1 = mix(col0, u.uPal2, pow(band, float(2.0)).mul(0.8));
      const col2 = col1.add(u.uPal3.mul(pow(band, float(5.0)).mul(0.4)));
      const grain = tslHash2(vUv.mul(u.uResolution).add(t)).sub(0.5).mul(0.04).mul(p3);
      return vec4(clamp(col2.add(vec3(grain)), vec3(0.0), vec3(1.0)), 1.0);
    }

    // 2. Optical Pack (6 distinct shaders)
    if (shaderId === 'Undertones') {
      const uvA = rotAspect.add(0.5);
      const slats = max(float(2.0), p0.mul(18.0));
      const slatFrac = fract(uvA.x.mul(slats));
      const refracted = uvA.y.add(slatFrac.sub(0.5).mul(0.08).mul(p1));
      const wave = sin(refracted.mul(4.0).add(t.mul(0.6))).mul(0.5).add(0.5);
      const baseCol = mix(u.uColor, u.uAccent, clamp(wave.mul(p2), float(0.0), float(1.0)));
      const fringe = smoothstep(float(0.85), float(1.0), slatFrac).mul(0.08).mul(p3);
      const col = baseCol.add(vec3(fringe, float(0.0), float(0.0)));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Prism') {
      const p = rotAspect;
      const rays = max(float(1.0), p0.mul(6.0));
      const beam = exp(abs(p.y).mul(-8.0).div(max(float(0.2), p1)));
      const spectrum = fract(p.x.mul(rays).mul(0.25).add(t.mul(0.12)));
      const spec = mix(mix(u.uPal0, u.uPal2, spectrum), u.uPal4, smoothstep(float(0.5), float(1.0), spectrum));
      const col = u.uColor.rgb.add(spec.mul(beam).mul(p2));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Halo') {
      const r = length(centeredAspect);
      const targetR = p0.mul(0.3);
      const soft = max(float(0.05), p1.mul(0.18));
      const diff = r.sub(targetR).div(soft);
      const ring = exp(diff.mul(diff).mul(-1.0));
      const angNorm = atan(centeredAspect.y, centeredAspect.x).div(6.28318).add(0.5).add(t.mul(0.08));
      const ringCol = mix(u.uPal0, u.uPal1, sin(angNorm.mul(6.28318)).mul(0.5).add(0.5));
      const baseCol = mix(u.uColor, ringCol, clamp(ring.mul(p2), float(0.0), float(1.0)));
      const grain = tslHash2(vUv.mul(u.uResolution).add(t)).sub(0.5).mul(0.03).mul(p3);
      return vec4(clamp(baseCol.add(vec3(grain)), vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Veil') {
      const n = tslNoise2(rotUv.mul(3.5).mul(p0).add(vec2(float(0.0), t.mul(0.3).mul(p1))));
      const col0 = mix(u.uColor, u.uPal1, clamp(smoothstep(float(0.2), float(0.85), n).mul(p2), float(0.0), float(1.0)));
      const col1 = col0.add(u.uPal2.mul(smoothstep(float(0.6), float(1.0), n).mul(0.35)));
      const grain = tslHash2(vUv.mul(u.uResolution)).sub(0.5).mul(0.04).mul(p3);
      return vec4(clamp(col1.add(vec3(grain)), vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Acrylic') {
      const sc = max(float(0.1), u.uP0.div(25.0).mul(2.5));
      const n = tslNoise2(vUv.mul(sc).add(vec2(t.mul(0.2).mul(p1), float(0.0))));
      const n2 = tslNoise2(vUv.mul(sc).mul(1.8).sub(n.mul(p2)));
      const col0 = mix(u.uPal0, u.uPal1, smoothstep(float(0.15), float(0.7), n));
      const col1 = mix(col0, u.uPal2, smoothstep(float(0.35), float(0.85), n2));
      const grain = tslHash2(vUv.mul(u.uResolution)).sub(0.5).mul(0.04).mul(p3);
      return vec4(clamp(col1.add(vec3(grain)), vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Geode') {
      const p = vUv.mul(max(float(0.2), p0).mul(4.0));
      const blurAmt = clamp(p1, float(0.0), float(2.0));
      const spread = blurAmt.mul(0.22);
      const nCenter = tslNoise2(p.add(t.mul(0.15)));
      const nBlur = nCenter.mul(2.0)
        .add(tslNoise2(p.add(vec2(spread, float(0.0))).add(t.mul(0.15))))
        .add(tslNoise2(p.sub(vec2(spread, float(0.0))).add(t.mul(0.15))))
        .add(tslNoise2(p.add(vec2(float(0.0), spread)).add(t.mul(0.15))))
        .add(tslNoise2(p.sub(vec2(float(0.0), spread)).add(t.mul(0.15))))
        .div(6.0);
      const band = sin(nBlur.mul(18.0).mul(p3)).mul(0.5).add(0.5);
      const col0 = mix(u.uPal0, u.uPal1, nBlur);
      const col1 = mix(col0, u.uPal2, band.mul(0.5).mul(p2));
      const veinEdge = mix(float(0.94), float(0.72), clamp(blurAmt.mul(0.5), float(0.0), float(1.0)));
      const col = col1.add(u.uPal3.mul(smoothstep(veinEdge, float(1.0), band).mul(0.4)));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    // 3. Geometric Pack (6 distinct shaders)
    if (shaderId === 'Mosaic') {
      const count = max(float(3.0), p0.mul(12.0));
      const frost = clamp(p1, float(0.0), float(2.0));
      const tileUv = centeredAspect.mul(count);
      const id = floor(tileUv);
      const f = fract(tileUv);
      const h = sin(tslHash2(id).mul(6.28).add(t.mul(0.8))).mul(0.5).add(0.5);
      const frostNoise = tslHash2(floor(vUv.mul(u.uResolution).mul(0.5))).sub(0.5).mul(0.14).mul(frost);
      const baseCol = mix(u.uColor, u.uAccent, clamp(h.add(frostNoise).mul(p2), float(0.0), float(1.0)));
      const bevelStart = max(float(0.25), float(0.42).sub(frost.mul(0.07)));
      const rim = smoothstep(bevelStart, float(0.5), max(abs(f.x.sub(0.5)), abs(f.y.sub(0.5))));
      const col = baseCol.sub(vec3(rim.mul(0.15).mul(p3)));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Shift') {
      const cols = max(float(2.0), p0.mul(8.0));
      const colCoord = vUv.x.mul(cols);
      const idx = floor(colCoord);
      const fracX = fract(colCoord);
      const soft = clamp(p3, float(0.0), float(2.0));
      const shiftCurr = sin(idx.mul(1.7).add(t.mul(0.7))).mul(0.25).mul(p1);
      const shiftNext = sin(idx.add(1.0).mul(1.7).add(t.mul(0.7))).mul(0.25).mul(p1);
      const edgeStart = float(1.0).sub(clamp(soft.mul(0.25), float(0.01), float(0.5)));
      const shift = mix(shiftCurr, shiftNext, smoothstep(edgeStart, float(1.0), fracX));
      const v = clamp(vUv.y.add(shift), float(0.0), float(1.0));
      const col0 = mix(u.uPal0, u.uPal1, v);
      const glowStart = mix(float(0.62), float(0.32), clamp(soft.mul(0.5), float(0.0), float(1.0)));
      const col = mix(col0, u.uPal2, smoothstep(glowStart, float(1.0), v).mul(p2));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Line Screen') {
      const sc = max(float(0.2), p0);
      const scaledUv = rotAspect.div(sc).add(0.5);
      const freq = max(float(4.0), p1.mul(32.0));
      const stripe = smoothstep(float(0.35), float(0.65), sin(scaledUv.y.mul(freq).add(t.mul(1.2))).mul(0.5).add(0.5));
      const baseCol = mix(u.uColor, u.uAccent, stripe);
      const col = baseCol.add(vec3(sin(scaledUv.x.mul(4.0).sub(t)).mul(0.15).mul(p2)));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Voxels') {
      const rows = max(float(3.0), p0.mul(14.0));
      const sc = max(float(0.2), p1);
      const gridUv = centeredAspect.div(sc).mul(rows);
      const id = floor(gridUv);
      const f = fract(gridUv);
      const h = sin(id.x.mul(0.6).add(id.y.mul(0.4)).add(t)).mul(0.5).add(0.5);
      const shade = mix(float(1.0), f.x.mul(0.4).add(f.y.mul(0.6)), p2);
      const col = mix(u.uColor, u.uAccent, clamp(h.mul(shade), float(0.0), float(1.0)));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Stipple') {
      const grad = clamp(rotUv.y.mul(p2).add(sin(rotUv.x.mul(3.0).add(t.mul(0.5))).mul(0.15)), float(0.0), float(1.0));
      const dither = tslHash2(floor(vUv.mul(u.uResolution).mul(0.5).mul(max(float(0.2), p0))));
      const grainAmt = clamp(p3, float(0.0), float(2.0));
      const stippled = smoothstep(dither.sub(0.15), dither.add(0.15), grad.mul(p1));
      const mask = mix(clamp(grad.mul(p1), float(0.0), float(1.0)), stippled, clamp(grainAmt, float(0.0), float(1.0)));
      const col = mix(u.uColor, u.uAccent, mask).add(vec3(dither.sub(0.5).mul(0.05).mul(max(float(0.0), grainAmt.sub(0.5)))));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    // Dot Matrix
    const g = max(float(4.0), p0.mul(24.0));
    const cellUv = fract(rotAspect.mul(g)).sub(0.5);
    const id = floor(rotAspect.mul(g));
    const pulse = sin(id.x.mul(0.35).add(id.y.mul(0.25)).sub(t.mul(2.0))).mul(0.5).add(0.5);
    const r = p1.mul(0.28).mul(float(0.4).add(pulse.mul(0.6)));
    const dotMask = smoothstep(r, r.sub(0.06), length(cellUv));
    const col = mix(u.uColor, u.uAccent, dotMask.mul(float(0.5).add(p2.mul(0.5))));
    return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
  })();
}

/**
 * WebGPU/TSL Fullscreen Background Host supporting Solid Color, Image, and all 18 TSL shaders.
 */
export class TslBackgroundHost {
  private readonly bgScene = new THREE.Scene();
  private readonly imageScene = new THREE.Scene();
  private readonly bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new THREE.PlaneGeometry(2, 2);
  private readonly clearColor = new THREE.Color(0x000102);
  private mesh: THREE.Mesh | null = null;
  private material: THREE.MeshBasicNodeMaterial | null = null;
  private imageMesh: THREE.Mesh | null = null;
  private imageMaterial: THREE.MeshBasicMaterial | null = null;
  private activeShaderId: BackgroundShaderId | null = null;
  private uniforms: TslBgUniforms | null = null;

  applyToScene(
    scene: THREE.Scene,
    background: CompBackground,
    timeSec: number,
    width: number,
    height: number,
    assets: Record<string, MediaAsset> = {},
  ): void {
    const sceneWithNode = scene as THREE.Scene & { backgroundNode?: unknown };
    sceneWithNode.backgroundNode = null;
    if (background.type === 'color') {
      scene.background = new THREE.Color(normalizeBgHex(background.hex));
      return;
    }
    if (background.type === 'image') {
      const url = resolveImageBackgroundUrl(background, assets);
      const tex = url ? getCachedImageTexture(url) : null;
      const img = tex?.image as { width?: number } | undefined;
      if (tex && (img?.width ?? 0) > 0) {
        scene.background = tex as unknown as THREE.Texture;
      } else {
        scene.background = new THREE.Color(normalizeBgHex(background.backdropHex, '000102'));
      }
      return;
    }
    scene.background = null;

    this.updateShader(background, timeSec, width, height);
    sceneWithNode.backgroundNode = this.material?.colorNode ?? null;
  }

  render(
    renderer: THREE.WebGPURenderer,
    background: CompBackground,
    timeSec: number,
    width: number,
    height: number,
    assets: Record<string, MediaAsset> = {},
  ): void {
    if (background.type === 'color') {
      this.clearColor.set(normalizeBgHex(background.hex));
      renderer.setClearColor(this.clearColor, 1);
      renderer.clear(true, true, true);
      return;
    }

    if (background.type === 'image') {
      this.clearColor.set(normalizeBgHex(background.backdropHex, '000102'));
      renderer.setClearColor(this.clearColor, 1);
      renderer.clear(true, true, true);

      const url = resolveImageBackgroundUrl(background, assets);
      const tex = url ? getCachedImageTexture(url) : null;
      const img = tex?.image as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number } | undefined;
      const texW = img?.naturalWidth ?? img?.width ?? 0;
      const texH = img?.naturalHeight ?? img?.height ?? 0;
      if (tex && texW > 0 && texH > 0) {
        if (!this.imageMaterial) {
          this.imageMaterial = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false });
        }
        const dimScale = 1 - Math.min(1, Math.max(0, (background.dim ?? 0) / 100));
        this.imageMaterial.map = tex as unknown as THREE.Texture;
        this.imageMaterial.color.setRGB(dimScale, dimScale, dimScale);
        this.imageMaterial.needsUpdate = true;

        const viewAspect = width / Math.max(1, height);
        const texAspect = texW / Math.max(1, texH);
        let sx = 1;
        let sy = 1;
        if (background.fit === 'contain') {
          if (viewAspect > texAspect) sx = texAspect / viewAspect;
          else sy = viewAspect / texAspect;
        } else {
          if (viewAspect > texAspect) sy = texAspect / viewAspect;
          else sx = viewAspect / texAspect;
        }
        if (!this.imageMesh) {
          this.imageMesh = new THREE.Mesh(this.geometry, this.imageMaterial);
          this.imageScene.add(this.imageMesh);
        }
        this.imageMesh.scale.set(sx, sy, 1);
        renderer.autoClear = false;
        renderer.render(this.imageScene, this.bgCamera);
        renderer.clearDepth();
      }
      return;
    }

    this.updateShader(background, timeSec, width, height);

    renderer.autoClear = false;
    renderer.clear(true, true, true);
    renderer.render(this.bgScene, this.bgCamera);
    renderer.clearDepth();
  }

  private updateShader(background: Extract<CompBackground, { type: 'shader' }>, timeSec: number, width: number, height: number): void {
    const def = getBackgroundShader(background.shaderId);
    if (this.activeShaderId !== def.id || !this.material || !this.uniforms) {
      this.material?.dispose();
      const u = createBgUniforms(width, height, def);

      const mat = new THREE.MeshBasicNodeMaterial();
      mat.depthTest = false;
      mat.depthWrite = false;
      mat.colorNode = buildTslBackgroundNode(def.id, u);

      if (this.mesh) this.bgScene.remove(this.mesh);
      this.mesh = new THREE.Mesh(this.geometry, mat);
      this.bgScene.add(this.mesh);
      this.material = mat;
      this.uniforms = u;
      this.activeShaderId = def.id;
    }

    const u = this.uniforms;
    const resolved = resolveBgShaderUniforms(def, background);
    u.uTime.value = timeSec * resolved.speed;
    u.uResolution.value.set(width, height);
    u.uColor.value.set(resolved.color);
    u.uAccent.value.set(resolved.accent);
    u.uPal0.value.set(resolved.palette[0]);
    u.uPal1.value.set(resolved.palette[1]);
    u.uPal2.value.set(resolved.palette[2]);
    u.uPal3.value.set(resolved.palette[3]);
    u.uPal4.value.set(resolved.palette[4]);
    u.uP0.value = resolved.params[0];
    u.uP1.value = resolved.params[1];
    u.uP2.value = resolved.params[2];
    u.uP3.value = resolved.params[3];
    u.uAngle.value = resolved.angle;

  }

  dispose(): void {
    this.material?.dispose();
    this.imageMaterial?.dispose();
    this.geometry.dispose();
    this.material = null;
    this.imageMaterial = null;
    this.mesh = null;
    this.imageMesh = null;
    this.uniforms = null;
    this.activeShaderId = null;
  }
}
