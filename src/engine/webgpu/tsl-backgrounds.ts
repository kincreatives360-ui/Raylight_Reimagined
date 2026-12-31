import * as THREE from 'three/webgpu';
import {
  Fn,
  atan,
  clamp,
  cos,
  dot,
  float,
  floor,
  fract,
  length,
  mix,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { getBackgroundShader } from '@/engine/shaders/backgrounds';
import type { BackgroundShaderId, CompBackground } from '@/model/project-document';

/**
 * Zone A (0-Compute Fragment-Safe) TSL Node implementations for all 18 Raylight
 * procedural background shaders. Auto-compiles to WGSL on WebGPU and GLSL on WebGL2 (`forceWebGL: true`).
 */

function createBgUniforms(
  width: number,
  height: number,
  def: ReturnType<typeof getBackgroundShader>,
) {
  const pal = def.defaultPalette ?? ['000102', '2E6BE6', '7C3AED', 'EC4899', '06B6D4'];
  return {
    uTime: uniform(0),
    uResolution: uniform(new THREE.Vector2(width, height)),
    uColor: uniform(new THREE.Color(`#${(def.defaultColor ?? '000102').replace(/^#/, '')}`)),
    uAccent: uniform(new THREE.Color(`#${(def.defaultAccent ?? '2E6BE6').replace(/^#/, '')}`)),
    uPal0: uniform(new THREE.Color(`#${(pal[0] ?? '000102').replace(/^#/, '')}`)),
    uPal1: uniform(new THREE.Color(`#${(pal[1] ?? '2E6BE6').replace(/^#/, '')}`)),
    uPal2: uniform(new THREE.Color(`#${(pal[2] ?? '7C3AED').replace(/^#/, '')}`)),
    uPal3: uniform(new THREE.Color(`#${(pal[3] ?? 'EC4899').replace(/^#/, '')}`)),
    uPal4: uniform(new THREE.Color(`#${(pal[4] ?? '06B6D4').replace(/^#/, '')}`)),
    uP0: uniform(100),
    uP1: uniform(100),
    uP2: uniform(100),
    uP3: uniform(100),
    uAngle: uniform(0),
  };
}

type TslBgUniforms = ReturnType<typeof createBgUniforms>;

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
    const rotUv = vec2(
      centered.x.mul(c).sub(centered.y.mul(s)),
      centered.x.mul(s).add(centered.y.mul(c)),
    ).add(0.5);

    if (shaderId === 'Silk') {
      const wave1 = sin(rotUv.x.mul(6.0).mul(p0.add(0.5)).add(t.mul(0.8)).add(sin(rotUv.y.mul(4.0).sub(t.mul(0.5))).mul(1.5)));
      const wave2 = cos(rotUv.y.mul(5.0).mul(p0.add(0.4)).sub(t.mul(0.6)).add(wave1.mul(0.8)));
      const ribbon = smoothstep(float(-0.6), float(0.8), wave1.mul(0.5).add(wave2.mul(0.5)));
      const shine = smoothstep(float(0.65), float(0.98), ribbon).mul(p3.mul(0.55));
      const col = mix(u.uColor, u.uAccent, ribbon.mul(p2.mul(0.75).add(0.25))).add(vec3(shine));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Undertones' || shaderId === 'Mesh Gradient' || shaderId === 'Watercolor') {
      const w1 = sin(rotUv.x.mul(3.2).add(t.mul(0.45))).mul(0.5).add(0.5);
      const w2 = cos(rotUv.y.mul(2.8).sub(t.mul(0.35))).mul(0.5).add(0.5);
      const w3 = sin(rotUv.x.add(rotUv.y).mul(2.4).add(t.mul(0.3))).mul(0.5).add(0.5);
      const c01 = mix(u.uPal0, u.uPal1, w1);
      const c23 = mix(u.uPal2, u.uPal3, w2);
      const blended = mix(c01, c23, w3);
      const finalCol = mix(blended, u.uPal4, smoothstep(float(0.5), float(1.0), w1.mul(w2)).mul(p1.mul(0.6)));
      return vec4(clamp(finalCol, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Mosaic' || shaderId === 'Voxels') {
      const cells = float(shaderId === 'Voxels' ? 18.0 : 12.0).mul(p0.add(0.4));
      const grid = floor(rotUv.mul(cells));
      const n = fract(sin(dot(grid.xy.add(floor(t.mul(0.5))), vec2(127.1, 311.7))).mul(43758.5453123));
      const col = mix(mix(u.uPal0, u.uPal1, n), u.uPal2, fract(n.mul(3.7).add(t.mul(0.1))));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Warp' || shaderId === 'Flow Light' || shaderId === 'Veil') {
      const swirl = sin(centered.y.mul(6.0).add(t.mul(0.7))).mul(p0.mul(0.35));
      const warpedX = rotUv.x.add(swirl);
      const band = sin(warpedX.mul(8.0).add(rotUv.y.mul(3.0)).sub(t.mul(0.9))).mul(0.5).add(0.5);
      const col = mix(u.uPal0, mix(u.uPal1, u.uPal2, rotUv.y), band);
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Grain Gradient' || shaderId === 'Stipple' || shaderId === 'Acrylic') {
      const grad = mix(u.uPal0, mix(u.uPal1, u.uPal2, rotUv.y), rotUv.x);
      const grain = fract(sin(dot(vUv.mul(u.uResolution).xy.add(fract(t.mul(13.0))), vec2(127.1, 311.7))).mul(43758.5453123))
        .sub(0.5)
        .mul(p1.mul(0.22));
      return vec4(clamp(grad.add(vec3(grain)), vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Prism' || shaderId === 'Geode' || shaderId === 'Shift') {
      const r = length(centered);
      const theta = atan(centered.y, centered.x);
      const facet = sin(theta.mul(6.0).add(r.mul(10.0)).sub(t.mul(0.8))).mul(0.5).add(0.5);
      const col = mix(mix(u.uPal0, u.uPal1, facet), u.uPal2, smoothstep(float(0.1), float(0.8), r));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Halo') {
      const dist = length(centered);
      const ring = smoothstep(float(0.36), float(0.22), dist.sub(0.25).abs()).mul(p1.add(0.5));
      const col = mix(u.uColor, u.uAccent, clamp(ring, float(0.0), float(1.0)));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    if (shaderId === 'Line Screen') {
      const lines = sin(rotUv.y.mul(120.0).mul(p0.add(0.3)).add(t.mul(2.0))).mul(0.5).add(0.5);
      const col = mix(u.uColor, u.uAccent, smoothstep(float(0.35), float(0.65), lines));
      return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
    }

    // Dot Matrix
    const freq = float(28.0).mul(p0.add(0.4));
    const cellUv = fract(rotUv.mul(freq)).sub(0.5);
    const dotMask = smoothstep(float(0.32), float(0.22), length(cellUv));
    const col = mix(u.uColor, u.uAccent, dotMask);
    return vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
  })();
}

function setHex(target: THREE.Color, hex?: string, fallback = '000102'): void {
  target.set(`#${(hex ?? fallback).replace(/^#/, '')}`);
}

/**
 * WebGPU/TSL Fullscreen Background Host supporting Solid Color, Image, and all 18 TSL shaders.
 */
export class TslBackgroundHost {
  private readonly bgScene = new THREE.Scene();
  private readonly bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new THREE.PlaneGeometry(2, 2);
  private readonly clearColor = new THREE.Color(0x000102);
  private mesh: THREE.Mesh | null = null;
  private material: THREE.MeshBasicNodeMaterial | null = null;
  private activeShaderId: BackgroundShaderId | null = null;
  private uniforms: TslBgUniforms | null = null;

  render(
    renderer: THREE.WebGPURenderer,
    background: CompBackground,
    timeSec: number,
    width: number,
    height: number,
  ): void {
    if (background.type === 'color') {
      setHex(this.clearColor, background.hex);
      renderer.setClearColor(this.clearColor, 1);
      renderer.clear(true, true, true);
      return;
    }

    if (background.type === 'image') {
      renderer.setClearColor(0x000102, 1);
      renderer.clear(true, true, true);
      return;
    }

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
    const params = background.params ?? {};
    const speed = Number(params.speed ?? 1);
    u.uTime.value = timeSec * speed;
    u.uResolution.value.set(width, height);
    if (typeof params.color === 'string') setHex(u.uColor.value, params.color);
    if (typeof params.accent === 'string') setHex(u.uAccent.value, params.accent);
    if (background.palette && background.palette.length > 0) {
      const p = background.palette;
      const last = p[p.length - 1] ?? '000102';
      setHex(u.uPal0.value, p[0] ?? last);
      setHex(u.uPal1.value, p[1] ?? last);
      setHex(u.uPal2.value, p[2] ?? last);
      setHex(u.uPal3.value, p[3] ?? last);
      setHex(u.uPal4.value, p[4] ?? last);
    }

    let slot = 0;
    let angleDefault = 0;
    for (let i = 0; i < def.params.length; i++) {
      const p = def.params[i];
      if (p.key === 'speed') continue;
      if (p.key === 'angle') {
        angleDefault = Number(p.defaultValue ?? 0);
        continue;
      }
      const val = Number(params[p.key] ?? p.defaultValue ?? 100);
      if (slot === 0) u.uP0.value = val;
      else if (slot === 1) u.uP1.value = val;
      else if (slot === 2) u.uP2.value = val;
      else if (slot === 3) u.uP3.value = val;
      slot++;
    }
    u.uAngle.value = Number(params.angle ?? angleDefault);

    renderer.autoClear = false;
    renderer.clear(true, true, true);
    renderer.render(this.bgScene, this.bgCamera);
    renderer.clearDepth();
  }

  dispose(): void {
    this.material?.dispose();
    this.geometry.dispose();
    this.material = null;
    this.mesh = null;
    this.uniforms = null;
    this.activeShaderId = null;
  }
}
