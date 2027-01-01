import * as THREE from 'three';
import { MultiPassBlurEngine } from '@/engine/postfx/blur-engine';
import { POST_EFFECT_SCHEMAS, type EffectParamControl } from '@/engine/postfx/effect-schemas';
import { buildGradientLutBytes, parseGradientStops } from '@/engine/postfx/gradient-map';
import { POST_EFFECT_SHADERS } from '@/engine/postfx/shaders';
import type { DofRenderContext, EffectMaskRegion } from '@/engine/postfx/types';
import { FULLSCREEN_QUAD_VERTEX_SHADER, normalizeBgHex } from '@/engine/shaders/backgrounds/types';
import type { PostEffectId, PostEffectNode } from '@/model/project-document';
import { LOOK_PRESETS, type GradeLookId } from '@/stores/video-grade-store';

interface PartitionedSchemaControls {
  numeric: EffectParamControl[];
  select: EffectParamControl[];
  switch: EffectParamControl[];
  color: EffectParamControl[];
}

const schemaControlsCache = new Map<PostEffectId, PartitionedSchemaControls>();

function getPartitionedSchemaControls(effectId: PostEffectId): PartitionedSchemaControls {
  const cached = schemaControlsCache.get(effectId);
  if (cached) return cached;
  const params = POST_EFFECT_SCHEMAS[effectId].params;
  const partitioned: PartitionedSchemaControls = {
    numeric: params.filter((param) => param.kind === 'scrub'),
    select: params.filter((param) => param.kind === 'select'),
    switch: params.filter((param) => param.kind === 'switch'),
    color: params.filter((param) => param.kind === 'color'),
  };
  schemaControlsCache.set(effectId, partitioned);
  return partitioned;
}

const PASSTHROUGH_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
void main() { gl_FragColor = texture2D(tDiffuse, vUv); }
`;

const MASK_BLEND_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tOriginal;
uniform sampler2D tEffect;
uniform vec4 uMaskRect;
uniform float uMaskMode;
uniform float uFeather;
uniform float uInvert;
void main() {
  vec4 orig = texture2D(tOriginal, vUv);
  vec4 fx = texture2D(tEffect, vUv);
  float m = 1.0;
  if (uMaskMode < 1.5) {
    vec2 d = abs(vUv - uMaskRect.xy) - uMaskRect.zw;
    m = 1.0 - smoothstep(-uFeather, uFeather, max(d.x, d.y));
  } else if (uMaskMode < 2.5) {
    float dist = length((vUv - uMaskRect.xy) / max(vec2(0.01), uMaskRect.zw));
    m = 1.0 - smoothstep(1.0 - uFeather * 2.0, 1.0 + uFeather * 2.0, dist);
  } else {
    float dist = length((vUv - uMaskRect.xy) / max(vec2(0.01), uMaskRect.zw));
    m = smoothstep(0.65 - uFeather, 1.25 + uFeather, dist);
  }
  if (uInvert > 0.5) m = 1.0 - m;
  gl_FragColor = mix(orig, fx, clamp(m, 0.0, 1.0));
}
`;

/** Owns per-effect materials, gradient LUTs, blur resources, and masked effect blending. */
export class EffectPassRenderer {
  private readonly blurEngine = new MultiPassBlurEngine();
  private readonly materials = new Map<string, THREE.ShaderMaterial>();
  private maskBlendMaterial: THREE.ShaderMaterial | null = null;
  private gradientLutTexture: THREE.DataTexture | null = null;
  private lastGradientKey = '';
  private readonly whiteColor = new THREE.Color(1, 1, 1);
  private readonly scratchColor = new THREE.Color();

  private getGradientLutTexture(stopsJson: unknown, preset: string): THREE.DataTexture {
    const cacheKey = `${preset}::${typeof stopsJson === 'string' ? stopsJson : ''}`;
    if (!this.gradientLutTexture) {
      const texture = new THREE.DataTexture(buildGradientLutBytes(parseGradientStops(stopsJson, preset)), 256, 1, THREE.RGBAFormat);
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.needsUpdate = true;
      this.gradientLutTexture = texture;
      this.lastGradientKey = cacheKey;
      return texture;
    }
    if (this.lastGradientKey !== cacheKey) {
      (this.gradientLutTexture.image.data as Uint8Array).set(buildGradientLutBytes(parseGradientStops(stopsJson, preset)));
      this.gradientLutTexture.needsUpdate = true;
      this.lastGradientKey = cacheKey;
    }
    return this.gradientLutTexture;
  }

  private getMaterial(key: string, fragmentShader: string): THREE.ShaderMaterial {
    const cached = this.materials.get(key);
    if (cached) return cached;
    const material = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null }, tGradientLut: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uMix: { value: 1 },
        uP0: { value: 0 }, uP1: { value: 0 }, uP2: { value: 0 }, uP3: { value: 0 }, uP4: { value: 0 }, uP5: { value: 0 },
        uMode0: { value: 0 }, uMode1: { value: 0 }, uMode2: { value: 0 }, uMode3: { value: 0 }, uFlag0: { value: 0 },
        uColor0: { value: new THREE.Color(0x000102) }, uColor1: { value: new THREE.Color(0x7cc4ff) },
        uCameraNear: { value: 10 }, uCameraFar: { value: 12000 }, uFocusDistPx: { value: 1800 },
        uLensMm: { value: 39 }, uSceneSizeCm: { value: 423.04 }, uHighlightsAbove: { value: 70 }, uShowDofGuide: { value: 0 },
      },
    });
    this.materials.set(key, material);
    return material;
  }

  private getMaskBlendMaterial(): THREE.ShaderMaterial {
    if (this.maskBlendMaterial) return this.maskBlendMaterial;
    this.maskBlendMaterial = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
      fragmentShader: MASK_BLEND_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tOriginal: { value: null }, tEffect: { value: null }, uMaskRect: { value: new THREE.Vector4(0.5, 0.5, 0.35, 0.35) },
        uMaskMode: { value: 1 }, uFeather: { value: 0.05 }, uInvert: { value: 0 },
      },
    });
    return this.maskBlendMaterial;
  }

  renderPassthrough(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, mesh: THREE.Mesh, input: THREE.Texture): void {
    const material = this.getMaterial('__passthrough', PASSTHROUGH_FRAG);
    material.uniforms.tDiffuse.value = input;
    mesh.material = material;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  renderEffect(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    mesh: THREE.Mesh,
    effect: PostEffectNode,
    input: THREE.Texture,
    target: THREE.WebGLRenderTarget | null,
    width: number,
    height: number,
    dpr: number,
    timeSec: number,
    mixAmount: number,
    depthTexture: THREE.DepthTexture | null,
    dofContext?: DofRenderContext | null,
  ): void {
    if (effect.effectId === 'Blur') {
      this.blurEngine.renderGaussianBlur(renderer, input, target, width, height, Number(effect.params.radius ?? 12) * dpr,
        effect.params.edges === 'Fade out' ? 1 : 0, mixAmount);
      return;
    }
    if (effect.effectId === 'Bloom' || effect.effectId === 'Glow') {
      const isBloom = effect.effectId === 'Bloom';
      const radius = Number(effect.params.radius ?? 40);
      const hex = String(effect.params.color ?? 'FFFFFF').replace(/^#/, '');
      this.scratchColor.set(`#${hex}`);
      this.blurEngine.renderBloomOrGlow(renderer, input, target, width, height, {
        thresholdPct: Number(effect.params.threshold ?? (isBloom ? 85 : 60)),
        intensity: Number(effect.params.intensity ?? 1),
        spread: isBloom ? (effect.params.style === 'Deep' ? 1.55 : 1) : Math.min(2.2, Math.max(0.55, radius / 32)),
        deepOctaves: isBloom ? effect.params.style === 'Deep' : radius > 45,
        tint: isBloom ? this.whiteColor : this.scratchColor,
        blendMode: isBloom ? 'add' : effect.params.blend === 'Add' ? 'add' : 'screen',
        mixAmount,
      });
      return;
    }

    const material = this.getMaterial(effect.effectId, POST_EFFECT_SHADERS[effect.effectId] ?? PASSTHROUGH_FRAG);
    const { numeric, select, switch: switches, color } = getPartitionedSchemaControls(effect.effectId);
    const readNumber = (index: number) => {
      const control = numeric[index];
      return control?.kind === 'scrub' ? Number(effect.params[control.key] ?? control.defaultValue) : 0;
    };
    const readMode = (index: number) => {
      const control = select[index];
      if (control?.kind !== 'select') return 0;
      const value = String(effect.params[control.key] ?? control.defaultValue);
      const indexInOptions = control.options.indexOf(value);
      return indexInOptions >= 0 ? indexInOptions : 0;
    };
    material.uniforms.tDiffuse.value = input;
    material.uniforms.uResolution.value.set(width, height);
    material.uniforms.uTime.value = timeSec;
    material.uniforms.uMix.value = mixAmount;
    for (let i = 0; i < 6; i++) material.uniforms[`uP${i}`].value = readNumber(i);
    for (let i = 0; i < 4; i++) material.uniforms[`uMode${i}`].value = readMode(i);
    material.uniforms.uFlag0.value = switches[0]?.kind === 'switch' && Boolean(effect.params[switches[0].key] ?? switches[0].defaultValue) ? 1 : 0;

    if (effect.effectId === 'Depth of field') {
      material.uniforms.tDepth.value = depthTexture;
      material.uniforms.uCameraNear.value = dofContext?.cameraNear ?? 10;
      material.uniforms.uCameraFar.value = dofContext?.cameraFar ?? 12000;
      material.uniforms.uFocusDistPx.value = dofContext?.focusDistPx ?? 1800;
      material.uniforms.uLensMm.value = dofContext?.lensMm ?? 39;
      material.uniforms.uSceneSizeCm.value = dofContext?.sceneSizeCm ?? Number(effect.params.sceneSizeCm ?? 423.04);
      material.uniforms.uHighlightsAbove.value = dofContext?.highlightsAbove ?? Number(effect.params.highlightsAbove ?? 70);
      material.uniforms.uShowDofGuide.value = dofContext?.showGuide ? 1 : 0;
    } else if (effect.effectId === 'Gradient map') {
      material.uniforms.tGradientLut.value = this.getGradientLutTexture(effect.params.stopsJson, String(effect.params.preset ?? 'Sunwash'));
    } else if (effect.effectId === 'Color grade') {
      const preset = LOOK_PRESETS[String(effect.params.look ?? 'None') as GradeLookId];
      material.uniforms.uP0.value = readNumber(0) + (preset?.exposure ?? 0);
      material.uniforms.uP2.value = (preset?.contrast ?? 100) / 100;
      material.uniforms.uP3.value = (preset?.temp ?? 0) / 100;
      material.uniforms.uP4.value = (preset?.tint ?? 0) / 100;
      material.uniforms.uP5.value = (preset?.saturation ?? 100) / 100;
    }
    for (let i = 0; i < 2; i++) {
      const control = color[i];
      if (control?.kind === 'color') {
        const raw = effect.params[control.key];
        material.uniforms[`uColor${i}`].value.set(normalizeBgHex(typeof raw === 'string' ? raw : undefined, control.defaultValue));
      }
    }
    mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  }

  renderMaskBlend(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    mesh: THREE.Mesh,
    original: THREE.Texture,
    effect: THREE.Texture,
    target: THREE.WebGLRenderTarget | null,
    region: EffectMaskRegion,
  ): void {
    const material = this.getMaskBlendMaterial();
    material.uniforms.tOriginal.value = original;
    material.uniforms.tEffect.value = effect;
    material.uniforms.uMaskRect.value.set(region.cx, region.cy, region.halfW, region.halfH);
    material.uniforms.uMaskMode.value = region.mode;
    material.uniforms.uFeather.value = region.feather;
    material.uniforms.uInvert.value = region.invert ? 1 : 0;
    mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  }

  dispose(): void {
    this.blurEngine.dispose();
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
    this.maskBlendMaterial?.dispose();
    this.gradientLutTexture?.dispose();
  }
}
