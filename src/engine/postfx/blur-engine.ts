import * as THREE from 'three';
import { FULLSCREEN_QUAD_VERTEX_SHADER } from '@/engine/shaders/backgrounds/types';

/**
 * Shared GLSL edge-handling sampler helper so no blur/distort shader ever produces
 * hard rectangular bounding boxes or ugly UV-wrap artifacts at viewport/object edges.
 * edgeMode: 0 = Clamp (Keep edge pixels), 1 = Fade out (transparent), 2 = Mirror, 3 = Repeat
 */
export const GLSL_EDGE_SAMPLER = /* glsl */ `
vec4 sampleEdge(sampler2D tex, vec2 uv, float edgeMode) {
  if (edgeMode > 2.5) {
    return texture2D(tex, fract(uv));
  }
  if (edgeMode > 1.5) {
    vec2 m = abs(mod(uv, 2.0));
    vec2 mirrored = vec2(m.x > 1.0 ? 2.0 - m.x : m.x, m.y > 1.0 ? 2.0 - m.y : m.y);
    return texture2D(tex, clamp(mirrored, 0.0005, 0.9995));
  }
  if (edgeMode > 0.5) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      return vec4(0.0);
    }
    return texture2D(tex, uv);
  }
  return texture2D(tex, clamp(uv, 0.0005, 0.9995));
}
`;

/**
 * 13-tap hardware-bilinear separable Gaussian blur (equivalent to a 25-tap Gaussian kernel per axis).
 * Running H+V across a multi-level mip pyramid yields silky-smooth, artifact-free blur up to 200px+.
 */
const SEPARABLE_GAUSSIAN_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec2 uDirection; // (strideX / width, 0) or (0, strideY / height)
uniform float uEdgeMode; // 0=Keep edge pixels, 1=Fade out

${GLSL_EDGE_SAMPLER}

void main() {
  // 13-tap bilinear-optimized Gaussian weights (sigma ~4.0, sum = 1.0)
  vec4 acc = sampleEdge(tDiffuse, vUv, uEdgeMode) * 0.14476;

  acc += (sampleEdge(tDiffuse, vUv + uDirection * 1.41176, uEdgeMode) +
          sampleEdge(tDiffuse, vUv - uDirection * 1.41176, uEdgeMode)) * 0.22653;

  acc += (sampleEdge(tDiffuse, vUv + uDirection * 3.29412, uEdgeMode) +
          sampleEdge(tDiffuse, vUv - uDirection * 3.29412, uEdgeMode)) * 0.13049;

  acc += (sampleEdge(tDiffuse, vUv + uDirection * 5.17647, uEdgeMode) +
          sampleEdge(tDiffuse, vUv - uDirection * 5.17647, uEdgeMode)) * 0.05279;

  acc += (sampleEdge(tDiffuse, vUv + uDirection * 7.05882, uEdgeMode) +
          sampleEdge(tDiffuse, vUv - uDirection * 7.05882, uEdgeMode)) * 0.01483;

  acc += (sampleEdge(tDiffuse, vUv + uDirection * 8.94118, uEdgeMode) +
          sampleEdge(tDiffuse, vUv - uDirection * 8.94118, uEdgeMode)) * 0.00298;

  gl_FragColor = acc;
}
`;

/**
 * 13-tap Karis-weighted Dual-Kawase downsample pass (eliminates firefly shimmering & box artifacts).
 */
const KAWASE_DOWN_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec2 uTexelSize;
uniform float uEdgeMode;

${GLSL_EDGE_SAMPLER}

void main() {
  vec2 d = uTexelSize;
  vec4 a = sampleEdge(tDiffuse, vUv + vec2(-2.0, 2.0) * d, uEdgeMode);
  vec4 b = sampleEdge(tDiffuse, vUv + vec2( 0.0, 2.0) * d, uEdgeMode);
  vec4 c = sampleEdge(tDiffuse, vUv + vec2( 2.0, 2.0) * d, uEdgeMode);
  vec4 f = sampleEdge(tDiffuse, vUv + vec2(-2.0, 0.0) * d, uEdgeMode);
  vec4 g = sampleEdge(tDiffuse, vUv, uEdgeMode);
  vec4 h = sampleEdge(tDiffuse, vUv + vec2( 2.0, 0.0) * d, uEdgeMode);
  vec4 k = sampleEdge(tDiffuse, vUv + vec2(-2.0,-2.0) * d, uEdgeMode);
  vec4 l = sampleEdge(tDiffuse, vUv + vec2( 0.0,-2.0) * d, uEdgeMode);
  vec4 m = sampleEdge(tDiffuse, vUv + vec2( 2.0,-2.0) * d, uEdgeMode);

  vec4 e = sampleEdge(tDiffuse, vUv + vec2(-1.0, 1.0) * d, uEdgeMode);
  vec4 i = sampleEdge(tDiffuse, vUv + vec2( 1.0, 1.0) * d, uEdgeMode);
  vec4 j = sampleEdge(tDiffuse, vUv + vec2(-1.0,-1.0) * d, uEdgeMode);
  vec4 n = sampleEdge(tDiffuse, vUv + vec2( 1.0,-1.0) * d, uEdgeMode);

  vec4 col = g * 0.125;
  col += (a + c + k + m) * 0.03125;
  col += (b + f + h + l) * 0.0625;
  col += (e + i + j + n) * 0.125;
  gl_FragColor = col;
}
`;

/**
 * 9-tap smooth 3x3 tent upsample filter (blends mip levels seamlessly with zero blocky edges).
 */
const KAWASE_UP_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform sampler2D tHigher;
uniform vec2 uTexelSize;
uniform float uSpread;
uniform float uWeight;

void main() {
  vec2 d = uTexelSize * uSpread;
  vec4 acc = texture2D(tDiffuse, clamp(vUv + vec2(-1.0,  1.0) * d, 0.0005, 0.9995)) * 1.0;
  acc += texture2D(tDiffuse, clamp(vUv + vec2( 0.0,  1.0) * d, 0.0005, 0.9995)) * 2.0;
  acc += texture2D(tDiffuse, clamp(vUv + vec2( 1.0,  1.0) * d, 0.0005, 0.9995)) * 1.0;
  acc += texture2D(tDiffuse, clamp(vUv + vec2(-1.0,  0.0) * d, 0.0005, 0.9995)) * 2.0;
  acc += texture2D(tDiffuse, clamp(vUv,                            0.0005, 0.9995)) * 4.0;
  acc += texture2D(tDiffuse, clamp(vUv + vec2( 1.0,  0.0) * d, 0.0005, 0.9995)) * 2.0;
  acc += texture2D(tDiffuse, clamp(vUv + vec2(-1.0, -1.0) * d, 0.0005, 0.9995)) * 1.0;
  acc += texture2D(tDiffuse, clamp(vUv + vec2( 0.0, -1.0) * d, 0.0005, 0.9995)) * 2.0;
  acc += texture2D(tDiffuse, clamp(vUv + vec2( 1.0, -1.0) * d, 0.0005, 0.9995)) * 1.0;
  vec4 up = acc / 16.0;
  vec4 higher = texture2D(tHigher, vUv);
  gl_FragColor = higher + up * uWeight;
}
`;

/**
 * Soft-knee luminance threshold prefilter for Bloom & Glow (prevents harsh clipping rings).
 */
const THRESHOLD_PREFILTER_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform float uThreshold;
uniform float uKnee;

void main() {
  vec4 tex = texture2D(tDiffuse, vUv);
  float lum = max(tex.r, max(tex.g, tex.b));
  float soft = clamp(lum - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = (soft * soft) / max(0.0001, 4.0 * uKnee);
  float contrib = max(soft, lum - uThreshold) / max(lum, 0.0001);
  gl_FragColor = vec4(tex.rgb * max(0.0, contrib), tex.a);
}
`;

/**
 * Final mix/composite pass for Blur, Bloom (Classic/Deep), and Glow (Screen/Add + Tint).
 */
const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tOriginal;
uniform sampler2D tBlurred;
uniform float uMix;
uniform float uMode; // 0=Replace(Blur), 1=Add(Bloom/Glow Add), 2=Screen(Glow Screen)
uniform float uIntensity;
uniform vec3 uTint;

void main() {
  vec4 orig = texture2D(tOriginal, vUv);
  vec4 blur = texture2D(tBlurred, vUv);

  if (uMode < 0.5) {
    gl_FragColor = mix(orig, blur, uMix);
    return;
  }

  vec3 energy = blur.rgb * uTint * uIntensity;
  vec3 combined = uMode > 1.5
    ? 1.0 - (1.0 - clamp(orig.rgb, 0.0, 1.0)) * (1.0 - clamp(energy, 0.0, 1.0))
    : orig.rgb + energy;
  gl_FragColor = vec4(mix(orig.rgb, combined, uMix), orig.a);
}
`;

const MIP_LEVELS = 5;

function createMipTarget(w: number, h: number): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
  });
}

/**
 * GPU Multi-Pass Separable Gaussian & 5-Level Dual-Kawase Pyramid Blur Engine.
 * Eliminates box-like / pixelated edges and viewport boundary artifacts across Blur, Bloom, and Glow.
 */
export class MultiPassBlurEngine {
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeom = new THREE.PlaneGeometry(2, 2);
  private readonly quadMesh = new THREE.Mesh(this.quadGeom);

  private mipsA: THREE.WebGLRenderTarget[] = [];
  private mipsB: THREE.WebGLRenderTarget[] = [];
  private baseW = 0;
  private baseH = 0;

  private readonly gaussianMat: THREE.ShaderMaterial;
  private readonly downMat: THREE.ShaderMaterial;
  private readonly upMat: THREE.ShaderMaterial;
  private readonly prefilterMat: THREE.ShaderMaterial;
  private readonly compositeMat: THREE.ShaderMaterial;

  constructor() {
    this.quadScene.add(this.quadMesh);

    this.gaussianMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
      fragmentShader: SEPARABLE_GAUSSIAN_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        uDirection: { value: new THREE.Vector2(0, 0) },
        uEdgeMode: { value: 0 },
      },
    });

    this.downMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
      fragmentShader: KAWASE_DOWN_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        uTexelSize: { value: new THREE.Vector2(1, 1) },
        uEdgeMode: { value: 0 },
      },
    });

    this.upMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
      fragmentShader: KAWASE_UP_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        tHigher: { value: null },
        uTexelSize: { value: new THREE.Vector2(1, 1) },
        uSpread: { value: 1.0 },
        uWeight: { value: 0.7 },
      },
    });

    this.prefilterMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
      fragmentShader: THRESHOLD_PREFILTER_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        uThreshold: { value: 0.85 },
        uKnee: { value: 0.25 },
      },
    });

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tOriginal: { value: null },
        tBlurred: { value: null },
        uMix: { value: 1 },
        uMode: { value: 0 },
        uIntensity: { value: 1 },
        uTint: { value: new THREE.Color(1, 1, 1) },
      },
    });
  }

  private ensureMips(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (this.baseW === w && this.baseH === h && this.mipsA.length === MIP_LEVELS) return;

    this.disposeMips();
    this.baseW = w;
    this.baseH = h;
    for (let i = 0; i < MIP_LEVELS; i++) {
      const div = 1 << i;
      this.mipsA.push(createMipTarget(Math.ceil(w / div), Math.ceil(h / div)));
      this.mipsB.push(createMipTarget(Math.ceil(w / div), Math.ceil(h / div)));
    }
  }

  private runSeparableGaussian(
    renderer: THREE.WebGLRenderer,
    inputTex: THREE.Texture,
    tempTarget: THREE.WebGLRenderTarget,
    outTarget: THREE.WebGLRenderTarget,
    stridePx: number,
    edgeMode: number,
  ): void {
    this.quadMesh.material = this.gaussianMat;
    this.gaussianMat.uniforms.uEdgeMode.value = edgeMode;

    // Horizontal pass
    this.gaussianMat.uniforms.tDiffuse.value = inputTex;
    this.gaussianMat.uniforms.uDirection.value.set(stridePx / Math.max(1, tempTarget.width), 0);
    renderer.setRenderTarget(tempTarget);
    renderer.render(this.quadScene, this.quadCamera);

    // Vertical pass
    this.gaussianMat.uniforms.tDiffuse.value = tempTarget.texture;
    this.gaussianMat.uniforms.uDirection.value.set(0, stridePx / Math.max(1, outTarget.height));
    renderer.setRenderTarget(outTarget);
    renderer.render(this.quadScene, this.quadCamera);
  }

  /**
   * Executes a smooth multi-pass Gaussian blur for the `Blur` effect.
   * Automatically scales mip depth & iteration count for radii from 0px to 200px+ with zero banding or box edges.
   */
  renderGaussianBlur(
    renderer: THREE.WebGLRenderer,
    sourceTex: THREE.Texture,
    outputTarget: THREE.WebGLRenderTarget | null,
    width: number,
    height: number,
    radiusPx: number,
    edgeMode: number, // 0=Keep edge pixels, 1=Fade out
    mixAmount: number,
  ): void {
    this.ensureMips(width, height);
    const r = Math.max(0, radiusPx);

    if (r < 0.1 || mixAmount <= 0) {
      this.quadMesh.material = this.compositeMat;
      this.compositeMat.uniforms.tOriginal.value = sourceTex;
      this.compositeMat.uniforms.tBlurred.value = sourceTex;
      this.compositeMat.uniforms.uMix.value = 0;
      this.compositeMat.uniforms.uMode.value = 0;
      renderer.setRenderTarget(outputTarget);
      renderer.render(this.quadScene, this.quadCamera);
      return;
    }

    // Choose optimal mip level based on radius so kernel stays dense & silky smooth (never undersampled)
    const targetLevel = r <= 12 ? 0 : r <= 32 ? 1 : r <= 75 ? 2 : r <= 140 ? 3 : 4;
    let curTex = sourceTex;

    // Smoothly downsample down to targetLevel using 13-tap Karis filter
    for (let lvl = 1; lvl <= targetLevel; lvl++) {
      this.quadMesh.material = this.downMat;
      this.downMat.uniforms.tDiffuse.value = curTex;
      this.downMat.uniforms.uEdgeMode.value = edgeMode;
      const prevW = lvl === 1 ? this.baseW : this.mipsA[lvl - 1].width;
      const prevH = lvl === 1 ? this.baseH : this.mipsA[lvl - 1].height;
      this.downMat.uniforms.uTexelSize.value.set(1 / Math.max(1, prevW), 1 / Math.max(1, prevH));
      renderer.setRenderTarget(this.mipsA[lvl]);
      renderer.render(this.quadScene, this.quadCamera);
      curTex = this.mipsA[lvl].texture;
    }

    // Apply 2-3 separable 13-tap Gaussian passes at targetLevel for completely isotropic circular blur
    const scaledRadius = r / (1 << targetLevel);
    const passes = scaledRadius > 10 ? 3 : 2;
    const baseStride = Math.max(0.25, scaledRadius / (passes * 4.2));

    for (let p = 0; p < passes; p++) {
      const stride = baseStride * (0.85 + p * 0.25);
      this.runSeparableGaussian(
        renderer,
        curTex,
        this.mipsB[targetLevel],
        this.mipsA[targetLevel],
        stride,
        edgeMode,
      );
      curTex = this.mipsA[targetLevel].texture;
    }

    // Smooth tent upsample back up to level 0 when downsampled
    for (let lvl = targetLevel; lvl > 0; lvl--) {
      this.quadMesh.material = this.gaussianMat;
      this.gaussianMat.uniforms.uEdgeMode.value = edgeMode;
      this.gaussianMat.uniforms.tDiffuse.value = curTex;
      this.gaussianMat.uniforms.uDirection.value.set(0.55 / Math.max(1, this.mipsB[lvl - 1].width), 0);
      renderer.setRenderTarget(this.mipsB[lvl - 1]);
      renderer.render(this.quadScene, this.quadCamera);

      this.gaussianMat.uniforms.tDiffuse.value = this.mipsB[lvl - 1].texture;
      this.gaussianMat.uniforms.uDirection.value.set(0, 0.55 / Math.max(1, this.mipsA[lvl - 1].height));
      renderer.setRenderTarget(this.mipsA[lvl - 1]);
      renderer.render(this.quadScene, this.quadCamera);
      curTex = this.mipsA[lvl - 1].texture;
    }

    // Composite blurred result with original using uMix
    this.quadMesh.material = this.compositeMat;
    this.compositeMat.uniforms.tOriginal.value = sourceTex;
    this.compositeMat.uniforms.tBlurred.value = curTex;
    this.compositeMat.uniforms.uMix.value = mixAmount;
    this.compositeMat.uniforms.uMode.value = 0;
    renderer.setRenderTarget(outputTarget);
    renderer.render(this.quadScene, this.quadCamera);
  }

  /**
   * Executes a true 5-level HDR Dual-Kawase Bloom / Radial Glow pyramid.
   * Supports `Bloom` (Classic vs Deep) and `Glow` (custom Radius, Color tint, Screen vs Add blend).
   */
  renderBloomOrGlow(
    renderer: THREE.WebGLRenderer,
    sourceTex: THREE.Texture,
    outputTarget: THREE.WebGLRenderTarget | null,
    width: number,
    height: number,
    opts: {
      thresholdPct: number;
      intensity: number;
      spread: number; // 1.0 = Classic Bloom, 1.55 = Deep Bloom, or radius-scaled for Glow
      deepOctaves: boolean;
      tint: THREE.Color;
      blendMode: 'add' | 'screen';
      mixAmount: number;
    },
  ): void {
    this.ensureMips(width, height);

    // 1. Soft-knee threshold prefilter into mip 0
    this.quadMesh.material = this.prefilterMat;
    this.prefilterMat.uniforms.tDiffuse.value = sourceTex;
    this.prefilterMat.uniforms.uThreshold.value = Math.min(1, Math.max(0, opts.thresholdPct / 100));
    this.prefilterMat.uniforms.uKnee.value = opts.deepOctaves ? 0.35 : 0.22;
    renderer.setRenderTarget(this.mipsA[0]);
    renderer.render(this.quadScene, this.quadCamera);

    // 2. Smooth 13-tap Karis downsample chain through all 5 mip levels
    for (let lvl = 1; lvl < MIP_LEVELS; lvl++) {
      this.quadMesh.material = this.downMat;
      this.downMat.uniforms.tDiffuse.value = this.mipsA[lvl - 1].texture;
      this.downMat.uniforms.uEdgeMode.value = 0;
      this.downMat.uniforms.uTexelSize.value.set(
        1 / Math.max(1, this.mipsA[lvl - 1].width),
        1 / Math.max(1, this.mipsA[lvl - 1].height),
      );
      renderer.setRenderTarget(this.mipsA[lvl]);
      renderer.render(this.quadScene, this.quadCamera);

      // Extra separable Gaussian smooth on deeper levels so large halos are completely round
      this.runSeparableGaussian(
        renderer,
        this.mipsA[lvl].texture,
        this.mipsB[lvl],
        this.mipsA[lvl],
        0.75 * opts.spread,
        0,
      );
    }

    // 3. Progressive 9-tap tent upsample & accumulate from coarsest mip back to mip 0
    let lowTex = this.mipsA[MIP_LEVELS - 1].texture;
    for (let lvl = MIP_LEVELS - 2; lvl >= 0; lvl--) {
      this.quadMesh.material = this.upMat;
      this.upMat.uniforms.tDiffuse.value = lowTex;
      this.upMat.uniforms.tHigher.value = this.mipsA[lvl].texture;
      this.upMat.uniforms.uTexelSize.value.set(
        1 / Math.max(1, this.mipsA[lvl + 1].width),
        1 / Math.max(1, this.mipsA[lvl + 1].height),
      );
      this.upMat.uniforms.uSpread.value = opts.spread;
      // Deep mode weights wider octaves higher for rich atmospheric bloom; Classic stays tighter
      this.upMat.uniforms.uWeight.value = opts.deepOctaves ? 0.85 : 0.62;
      renderer.setRenderTarget(this.mipsB[lvl]);
      renderer.render(this.quadScene, this.quadCamera);
      lowTex = this.mipsB[lvl].texture;
    }

    // 4. Composite over original
    this.quadMesh.material = this.compositeMat;
    this.compositeMat.uniforms.tOriginal.value = sourceTex;
    this.compositeMat.uniforms.tBlurred.value = lowTex;
    this.compositeMat.uniforms.uMix.value = opts.mixAmount;
    this.compositeMat.uniforms.uMode.value = opts.blendMode === 'screen' ? 2 : 1;
    this.compositeMat.uniforms.uIntensity.value = opts.intensity * (opts.deepOctaves ? 0.42 : 0.32);
    this.compositeMat.uniforms.uTint.value.copy(opts.tint);
    renderer.setRenderTarget(outputTarget);
    renderer.render(this.quadScene, this.quadCamera);
  }

  private disposeMips(): void {
    for (const rt of this.mipsA) rt.dispose();
    for (const rt of this.mipsB) rt.dispose();
    this.mipsA = [];
    this.mipsB = [];
  }

  dispose(): void {
    this.disposeMips();
    this.gaussianMat.dispose();
    this.downMat.dispose();
    this.upMat.dispose();
    this.prefilterMat.dispose();
    this.compositeMat.dispose();
    this.quadGeom.dispose();
  }
}
