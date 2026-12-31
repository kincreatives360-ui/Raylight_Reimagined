import * as THREE from 'three';
import { MultiPassBlurEngine } from '@/engine/postfx/blur-engine';
import { sortPostEffectsCanonical } from '@/engine/postfx/canonical-order';
import { POST_EFFECT_SCHEMAS, type EffectParamControl } from '@/engine/postfx/effect-schemas';
import { buildGradientLutBytes, parseGradientStops } from '@/engine/postfx/gradient-map';
import type { ParsedCubeLut } from '@/engine/postfx/lut-parser';
import { POST_EFFECT_SHADERS } from '@/engine/postfx/shaders';
import {
  PRIMARY_GRADE_FRAGMENT_SHADER,
  PRIMARY_GRADE_VERTEX_SHADER,
  buildCurvesLutData,
  hueCurveModeToIndex,
} from '@/engine/postfx/shaders/grading/primary-grade.glsl';
import {
  FULLSCREEN_QUAD_VERTEX_SHADER,
  normalizeBgHex,
} from '@/engine/shaders/backgrounds/types';
import type { LayerNode, PostEffectId, PostEffectNode } from '@/model/project-document';
import { LOOK_PRESETS, type ColorGradeState, type GradeLookId } from '@/stores/video-grade-store';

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
    numeric: params.filter((p) => p.kind === 'scrub'),
    select: params.filter((p) => p.kind === 'select'),
    switch: params.filter((p) => p.kind === 'switch'),
    color: params.filter((p) => p.kind === 'color'),
  };
  schemaControlsCache.set(effectId, partitioned);
  return partitioned;
}

function buildCurvesCacheKey(curves: ColorGradeState['curves']): string {
  const { master, r, g, b } = curves;
  return `${master.shadows},${master.midtones},${master.highlights}|${r.shadows},${r.midtones},${r.highlights}|${g.shadows},${g.midtones},${g.highlights}|${b.shadows},${b.midtones},${b.highlights}`;
}

export interface DofRenderContext {
  cameraNear: number;
  cameraFar: number;
  focusDistPx: number;
  lensMm: number;
  sceneSizeCm: number;
  highlightsAbove: number;
  showGuide: boolean;
}

export interface EffectMaskRegion {
  mode: 1 | 2 | 3; // 1=Layer rect, 2=Center radial, 3=Edges radial
  cx: number; // 0..1 UV
  cy: number; // 0..1 UV
  halfW: number; // 0..0.5 UV
  halfH: number; // 0..0.5 UV
  feather: number; // 0..0.25 UV
  invert: boolean;
}

/**
 * Resolves a PostEffectNode.maskSource ('Everywhere' | 'Center' | 'Edges' | layerId)
 * into normalized UV mask parameters for PostFXComposer's GPU mask blend pass.
 */
export function resolveEffectMaskRegion(
  maskSource: string,
  shotLayers: LayerNode[],
  compWidth: number,
  compHeight: number,
): EffectMaskRegion | null {
  if (!maskSource || maskSource === 'Everywhere') return null;
  if (maskSource === 'Center') {
    return { mode: 2, cx: 0.5, cy: 0.5, halfW: 0.34, halfH: 0.34, feather: 0.14, invert: false };
  }
  if (maskSource === 'Edges') {
    return { mode: 3, cx: 0.5, cy: 0.5, halfW: 0.34, halfH: 0.34, feather: 0.16, invert: false };
  }
  const walk = (list: LayerNode[]): LayerNode | null => {
    for (const l of list) {
      if (l.id === maskSource) return l;
      if (l.children) {
        const hit = walk(l.children);
        if (hit) return hit;
      }
    }
    return null;
  };
  const layer = walk(shotLayers);
  if (!layer) return null;
  const w = Math.max(1, compWidth);
  const h = Math.max(1, compHeight);
  return {
    mode: 1,
    cx: 0.5 + layer.transform.x / w,
    cy: 0.5 - layer.transform.y / h,
    halfW: Math.max(0.02, ((layer.transform.width * layer.transform.scale) / w) * 0.5),
    halfH: Math.max(0.02, ((layer.transform.height * layer.transform.scale) / h) * 0.5),
    feather: Math.min(0.25, Math.max(0.01, (layer.mask.feather || 16) / Math.min(w, h))),
    invert: Boolean(layer.mask.invert),
  };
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
uniform vec4 uMaskRect; // cx, cy, halfW, halfH
uniform float uMaskMode; // 1=rect, 2=center radial, 3=edges radial
uniform float uFeather;
uniform float uInvert;

void main() {
  vec4 orig = texture2D(tOriginal, vUv);
  vec4 fx = texture2D(tEffect, vUv);
  float m = 1.0;
  if (uMaskMode < 1.5) {
    vec2 d = abs(vUv - uMaskRect.xy) - uMaskRect.zw;
    float sdf = max(d.x, d.y);
    m = 1.0 - smoothstep(-uFeather, uFeather, sdf);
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

function createIdentityLut3D(): THREE.Data3DTexture {
  const data = new Uint8Array([
    0, 0, 0, 255, 255, 0, 0, 255,
    0, 255, 0, 255, 255, 255, 0, 255,
    0, 0, 255, 255, 255, 0, 255, 255,
    0, 255, 255, 255, 255, 255, 255, 255,
  ]);
  const tex = new THREE.Data3DTexture(data, 2, 2, 2);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

function buildLut3DTexture(lut: ParsedCubeLut): THREE.Data3DTexture {
  const n = lut.size;
  const rgba = new Uint8Array(n * n * n * 4);
  for (let i = 0; i < n * n * n; i++) {
    rgba[i * 4] = Math.round(Math.min(1, Math.max(0, lut.data[i * 3])) * 255);
    rgba[i * 4 + 1] = Math.round(Math.min(1, Math.max(0, lut.data[i * 3 + 1])) * 255);
    rgba[i * 4 + 2] = Math.round(Math.min(1, Math.max(0, lut.data[i * 3 + 2])) * 255);
    rgba[i * 4 + 3] = 255;
  }
  const tex = new THREE.Data3DTexture(rgba, n, n, n);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ping-pong HalfFloat HDR Post-Processing Composer executing Raylight's
 * canonically sorted 34-effect adjustment pipeline + final WebGL2 Color Grading pass
 * (Primary, 3-Way Wheels, 256×1 Tone Curves, .cube 3D LUT, ACES/Filmic/AgX Tone Mapping, Finish).
 */
export class PostFXComposer {
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quadGeom = new THREE.PlaneGeometry(2, 2);
  private readonly quadMesh = new THREE.Mesh(this.quadGeom);
  private rtA: THREE.WebGLRenderTarget | null = null;
  private rtB: THREE.WebGLRenderTarget | null = null;
  private rtMaskTemp: THREE.WebGLRenderTarget | null = null;
  private readonly blurEngine = new MultiPassBlurEngine();
  private materials = new Map<string, THREE.ShaderMaterial>();
  private maskBlendMaterial: THREE.ShaderMaterial | null = null;

  private gradeMaterial: THREE.ShaderMaterial | null = null;
  private curvesTexture: THREE.DataTexture | null = null;
  private lastCurvesKey = '';
  private gradientLutTexture: THREE.DataTexture | null = null;
  private lastGradientKey = '';
  private identityLut3D: THREE.Data3DTexture | null = null;
  private activeLutRef: ParsedCubeLut | null = null;
  private activeLut3D: THREE.Data3DTexture | null = null;
  private readonly whiteColor = new THREE.Color(1, 1, 1);
  private readonly scratchColor = new THREE.Color();

  constructor() {
    this.quadScene.add(this.quadMesh);
  }

  private ensureTargets(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (this.rtA && this.rtA.width === w && this.rtA.height === h) return;

    this.rtA?.depthTexture?.dispose();
    this.rtA?.dispose();
    this.rtB?.dispose();
    this.rtMaskTemp?.dispose();
    const opts: THREE.RenderTargetOptions = {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    };
    this.rtA = new THREE.WebGLRenderTarget(w, h, {
      ...opts,
      depthBuffer: true,
      depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType),
    });
    this.rtB = new THREE.WebGLRenderTarget(w, h, opts);
    this.rtMaskTemp = new THREE.WebGLRenderTarget(w, h, opts);
  }

  private getGradientLutTexture(stopsJson: unknown, preset: string): THREE.DataTexture {
    const cacheKey = `${preset}::${typeof stopsJson === 'string' ? stopsJson : ''}`;
    if (!this.gradientLutTexture) {
      const init = buildGradientLutBytes(parseGradientStops(stopsJson, preset));
      const tex = new THREE.DataTexture(init, 256, 1, THREE.RGBAFormat);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      this.gradientLutTexture = tex;
      this.lastGradientKey = cacheKey;
      return tex;
    }
    if (this.lastGradientKey !== cacheKey) {
      const bytes = buildGradientLutBytes(parseGradientStops(stopsJson, preset));
      (this.gradientLutTexture.image.data as Uint8Array).set(bytes);
      this.gradientLutTexture.needsUpdate = true;
      this.lastGradientKey = cacheKey;
    }
    return this.gradientLutTexture;
  }

  private getMaterial(key: string, fragmentShader: string): THREE.ShaderMaterial {
    const existing = this.materials.get(key);
    if (existing) return existing;
    const mat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        tGradientLut: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uMix: { value: 1 },
        uP0: { value: 0 },
        uP1: { value: 0 },
        uP2: { value: 0 },
        uP3: { value: 0 },
        uP4: { value: 0 },
        uP5: { value: 0 },
        uMode0: { value: 0 },
        uMode1: { value: 0 },
        uMode2: { value: 0 },
        uMode3: { value: 0 },
        uFlag0: { value: 0 },
        uColor0: { value: new THREE.Color(0x000102) },
        uColor1: { value: new THREE.Color(0x7cc4ff) },
        uCameraNear: { value: 10 },
        uCameraFar: { value: 12000 },
        uFocusDistPx: { value: 1800 },
        uLensMm: { value: 39 },
        uSceneSizeCm: { value: 423.04 },
        uHighlightsAbove: { value: 70 },
        uShowDofGuide: { value: 0 },
      },
    });
    this.materials.set(key, mat);
    return mat;
  }

  private getMaskBlendMaterial(): THREE.ShaderMaterial {
    if (this.maskBlendMaterial) return this.maskBlendMaterial;
    this.maskBlendMaterial = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
      fragmentShader: MASK_BLEND_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tOriginal: { value: null },
        tEffect: { value: null },
        uMaskRect: { value: new THREE.Vector4(0.5, 0.5, 0.35, 0.35) },
        uMaskMode: { value: 1 },
        uFeather: { value: 0.05 },
        uInvert: { value: 0 },
      },
    });
    return this.maskBlendMaterial;
  }

  private getGradeMaterial(): THREE.ShaderMaterial {
    if (this.gradeMaterial) return this.gradeMaterial;
    if (!this.curvesTexture) {
      const init = new Uint8Array(256 * 4);
      for (let i = 0; i < 256; i++) {
        init[i * 4] = i;
        init[i * 4 + 1] = i;
        init[i * 4 + 2] = i;
        init[i * 4 + 3] = i;
      }
      this.curvesTexture = new THREE.DataTexture(init, 256, 1, THREE.RGBAFormat);
      this.curvesTexture.minFilter = THREE.LinearFilter;
      this.curvesTexture.magFilter = THREE.LinearFilter;
      this.curvesTexture.needsUpdate = true;
    }
    if (!this.identityLut3D) {
      this.identityLut3D = createIdentityLut3D();
    }

    this.gradeMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: PRIMARY_GRADE_VERTEX_SHADER,
      fragmentShader: PRIMARY_GRADE_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null },
        tCurves: { value: this.curvesTexture },
        tLut3D: { value: this.identityLut3D },
        uExposure: { value: 0 },
        uContrast: { value: 1 },
        uMidpoint: { value: 0.5 },
        uTemp: { value: 0 },
        uTint: { value: 0 },
        uSaturation: { value: 1 },
        uVibrance: { value: 0 },
        uWheelsEnabled: { value: 0 },
        uLift: { value: new THREE.Vector3(0, 0, 0) },
        uGamma: { value: new THREE.Vector3(1, 1, 1) },
        uGain: { value: new THREE.Vector3(1, 1, 1) },
        uCurvesEnabled: { value: 0 },
        uHueCurveEnabled: { value: 0 },
        uHueCurveMode: { value: 0 },
        uHueCurvePts: { value: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5] },
        uLutEnabled: { value: 0 },
        uLutMix: { value: 1 },
        uToneMapping: { value: 1 },
        uVignette: { value: 0 },
        uHalation: { value: 0 },
        uGrain: { value: 0 },
        uTime: { value: 0 },
        uTexelSize: { value: new THREE.Vector2(1, 1) },
        uDenoise: { value: new THREE.Vector3(0, 0, 0.5) },
        uMaskColorEnabled: { value: 0 },
        uMaskHsl: { value: new THREE.Vector4(40 / 360, 22 / 360, 0.08, 1) },
        uMaskLuma: { value: new THREE.Vector2(0, 1) },
        uMaskLumaEnabled: { value: 0 },
        uFilmTiming: { value: new THREE.Vector4(0, 0, 0, 0) },
        uFilmFinish: { value: new THREE.Vector2(0, 0) },
        uFilmStock: { value: new THREE.Vector2(0, 0) },
        uFilmPrint: { value: 0 },
      },
    });
    return this.gradeMaterial;
  }

  getInputTarget(width: number, height: number, dpr = 1): THREE.WebGLRenderTarget {
    this.ensureTargets(width * dpr, height * dpr);
    return this.rtA!;
  }

  composeToScreen(
    renderer: THREE.WebGLRenderer,
    effects: PostEffectNode[],
    masterStrengthPct: number,
    timeSec: number,
    width: number,
    height: number,
    grade: ColorGradeState | null = null,
    shotLayers: LayerNode[] = [],
    dofContext?: DofRenderContext | null,
  ): void {
    const dpr = renderer.getPixelRatio();
    const bufW = Math.max(1, Math.round(width * dpr));
    const bufH = Math.max(1, Math.round(height * dpr));
    this.ensureTargets(bufW, bufH);

    const masterScale = Math.min(1, Math.max(0, masterStrengthPct / 100));
    const active = masterScale > 0
      ? sortPostEffectsCanonical(effects).filter((e) => e.visible && e.mix > 0)
      : [];
    const hasGrade = grade !== null;

    let readRt = this.rtA!;
    let writeRt = this.rtB!;
    renderer.autoClear = true;

    if (active.length === 0 && !hasGrade) {
      const pass = this.getMaterial('__passthrough', PASSTHROUGH_FRAG);
      pass.uniforms.tDiffuse.value = readRt.texture;
      this.quadMesh.material = pass;
      renderer.setRenderTarget(null);
      renderer.render(this.quadScene, this.quadCamera);
      return;
    }

    active.forEach((fx, idx) => {
      const isLast = !hasGrade && idx === active.length - 1;
      const maskRegion = resolveEffectMaskRegion(fx.maskSource, shotLayers, width, height);
      const effectMix = (fx.mix / 100) * masterScale;
      const effectTarget = maskRegion && this.rtMaskTemp ? this.rtMaskTemp : isLast ? null : writeRt;

      // Multi-pass GPU blur/pyramid routing for Blur, Bloom, and Glow (silky smooth, zero box artifacts)
      if (fx.effectId === 'Blur') {
        const radiusPx = Number(fx.params.radius ?? 12);
        const edgeMode = fx.params.edges === 'Fade out' ? 1 : 0;
        this.blurEngine.renderGaussianBlur(
          renderer,
          readRt.texture,
          effectTarget,
          bufW,
          bufH,
          radiusPx * dpr,
          edgeMode,
          effectMix,
        );
      } else if (fx.effectId === 'Bloom') {
        const isDeep = fx.params.style === 'Deep';
        this.blurEngine.renderBloomOrGlow(renderer, readRt.texture, effectTarget, bufW, bufH, {
          thresholdPct: Number(fx.params.threshold ?? 85),
          intensity: Number(fx.params.intensity ?? 1),
          spread: isDeep ? 1.55 : 1.0,
          deepOctaves: isDeep,
          tint: this.whiteColor,
          blendMode: 'add',
          mixAmount: effectMix,
        });
      } else if (fx.effectId === 'Glow') {
        const radiusPx = Number(fx.params.radius ?? 40);
        const hex = String(fx.params.color ?? 'FFFFFF').replace(/^#/, '');
        const blendMode = fx.params.blend === 'Add' ? 'add' : 'screen';
        this.scratchColor.set(`#${hex}`);
        this.blurEngine.renderBloomOrGlow(renderer, readRt.texture, effectTarget, bufW, bufH, {
          thresholdPct: Number(fx.params.threshold ?? 60),
          intensity: Number(fx.params.intensity ?? 1),
          spread: Math.min(2.2, Math.max(0.55, radiusPx / 32)),
          deepOctaves: radiusPx > 45,
          tint: this.scratchColor,
          blendMode,
          mixAmount: effectMix,
        });
      } else {
        const frag = POST_EFFECT_SHADERS[fx.effectId] ?? PASSTHROUGH_FRAG;
        const mat = this.getMaterial(fx.effectId, frag);
        const { numeric: numericCtrls, select: selectCtrls, switch: switchCtrls, color: colorCtrls } =
          getPartitionedSchemaControls(fx.effectId);

        const readNum = (i: number) => {
          const ctrl = numericCtrls[i];
          if (!ctrl || ctrl.kind !== 'scrub') return 0;
          return Number(fx.params[ctrl.key] ?? ctrl.defaultValue);
        };
        const readMode = (i: number) => {
          const ctrl = selectCtrls[i];
          if (!ctrl || ctrl.kind !== 'select') return 0;
          const val = String(fx.params[ctrl.key] ?? ctrl.defaultValue);
          const found = ctrl.options.indexOf(val);
          return found >= 0 ? found : 0;
        };

        mat.uniforms.tDiffuse.value = readRt.texture;
        mat.uniforms.uResolution.value.set(bufW, bufH);
        mat.uniforms.uTime.value = timeSec;
        mat.uniforms.uMix.value = effectMix;
        mat.uniforms.uP0.value = readNum(0);
        mat.uniforms.uP1.value = readNum(1);
        mat.uniforms.uP2.value = readNum(2);
        mat.uniforms.uP3.value = readNum(3);
        mat.uniforms.uP4.value = readNum(4);
        mat.uniforms.uP5.value = readNum(5);
        mat.uniforms.uMode0.value = readMode(0);
        mat.uniforms.uMode1.value = readMode(1);
        mat.uniforms.uMode2.value = readMode(2);
        mat.uniforms.uMode3.value = readMode(3);
        mat.uniforms.uFlag0.value =
          switchCtrls[0]?.kind === 'switch'
            ? Boolean(fx.params[switchCtrls[0].key] ?? switchCtrls[0].defaultValue)
              ? 1
              : 0
            : 0;

        if (fx.effectId === 'Depth of field') {
          mat.uniforms.tDepth.value = this.rtA?.depthTexture ?? null;
          mat.uniforms.uCameraNear.value = dofContext?.cameraNear ?? 10;
          mat.uniforms.uCameraFar.value = dofContext?.cameraFar ?? 12000;
          mat.uniforms.uFocusDistPx.value = dofContext?.focusDistPx ?? 1800;
          mat.uniforms.uLensMm.value = dofContext?.lensMm ?? 39;
          mat.uniforms.uSceneSizeCm.value = dofContext?.sceneSizeCm ?? Number(fx.params.sceneSizeCm ?? 423.04);
          mat.uniforms.uHighlightsAbove.value = dofContext?.highlightsAbove ?? Number(fx.params.highlightsAbove ?? 70);
          mat.uniforms.uShowDofGuide.value = dofContext?.showGuide ? 1 : 0;
        } else if (fx.effectId === 'Gradient map') {
          mat.uniforms.tGradientLut.value = this.getGradientLutTexture(
            fx.params.stopsJson,
            String(fx.params.preset ?? 'Sunwash'),
          );
        } else if (fx.effectId === 'Color grade') {
          const lookId = String(fx.params.look ?? 'None') as GradeLookId;
          const preset = LOOK_PRESETS[lookId];
          mat.uniforms.uP0.value = readNum(0) + (preset?.exposure ?? 0);
          mat.uniforms.uP2.value = (preset?.contrast ?? 100) / 100;
          mat.uniforms.uP3.value = (preset?.temp ?? 0) / 100;
          mat.uniforms.uP4.value = (preset?.tint ?? 0) / 100;
          mat.uniforms.uP5.value = (preset?.saturation ?? 100) / 100;
        }

        if (colorCtrls[0]?.kind === 'color') {
          const raw = fx.params[colorCtrls[0].key];
          mat.uniforms.uColor0.value.set(
            normalizeBgHex(typeof raw === 'string' ? raw : undefined, colorCtrls[0].defaultValue),
          );
        }
        if (colorCtrls[1]?.kind === 'color') {
          const raw = fx.params[colorCtrls[1].key];
          mat.uniforms.uColor1.value.set(
            normalizeBgHex(typeof raw === 'string' ? raw : undefined, colorCtrls[1].defaultValue),
          );
        }

        this.quadMesh.material = mat;
        renderer.setRenderTarget(effectTarget);
        renderer.render(this.quadScene, this.quadCamera);
      }

      if (maskRegion && this.rtMaskTemp) {
        const blend = this.getMaskBlendMaterial();
        blend.uniforms.tOriginal.value = readRt.texture;
        blend.uniforms.tEffect.value = this.rtMaskTemp.texture;
        blend.uniforms.uMaskRect.value.set(maskRegion.cx, maskRegion.cy, maskRegion.halfW, maskRegion.halfH);
        blend.uniforms.uMaskMode.value = maskRegion.mode;
        blend.uniforms.uFeather.value = maskRegion.feather;
        blend.uniforms.uInvert.value = maskRegion.invert ? 1 : 0;

        this.quadMesh.material = blend;
        renderer.setRenderTarget(isLast ? null : writeRt);
        renderer.render(this.quadScene, this.quadCamera);
      }

      if (!isLast) {
        const tmp = readRt;
        readRt = writeRt;
        writeRt = tmp;
      }
    });

    if (hasGrade && grade) {
      const mat = this.getGradeMaterial();
      mat.uniforms.tDiffuse.value = readRt.texture;
      mat.uniforms.uTexelSize.value.set(1 / bufW, 1 / bufH);
      mat.uniforms.uExposure.value = grade.exposure;
      mat.uniforms.uContrast.value = grade.contrast / 100;
      mat.uniforms.uMidpoint.value = grade.contrastMidpoint / 100;
      mat.uniforms.uTemp.value = grade.temp / 100;
      mat.uniforms.uTint.value = grade.tint / 100;
      mat.uniforms.uSaturation.value = grade.saturation / 100;
      mat.uniforms.uVibrance.value = grade.vibrance / 100;
      mat.uniforms.uWheelsEnabled.value = grade.wheelsEnabled ? 1 : 0;
      mat.uniforms.uLift.value.set(
        grade.lift.x * 0.16 + (grade.lift.luma / 100) * 0.2 + grade.offset.x * 0.14 + (grade.offset.luma / 100) * 0.18,
        -grade.lift.y * 0.16 + (grade.lift.luma / 100) * 0.2 - grade.offset.y * 0.14 + (grade.offset.luma / 100) * 0.18,
        -grade.lift.x * 0.16 + (grade.lift.luma / 100) * 0.2 - grade.offset.x * 0.14 + (grade.offset.luma / 100) * 0.18,
      );
      mat.uniforms.uGamma.value.set(
        Math.max(0.2, 1 + grade.gamma.x * 0.35 + (grade.gamma.luma / 100) * 0.4),
        Math.max(0.2, 1 - grade.gamma.y * 0.35 + (grade.gamma.luma / 100) * 0.4),
        Math.max(0.2, 1 - grade.gamma.x * 0.35 + (grade.gamma.luma / 100) * 0.4),
      );
      mat.uniforms.uGain.value.set(
        Math.max(0.1, 1 + grade.gain.x * 0.4 + (grade.gain.luma / 100) * 0.5),
        Math.max(0.1, 1 - grade.gain.y * 0.4 + (grade.gain.luma / 100) * 0.5),
        Math.max(0.1, 1 - grade.gain.x * 0.4 + (grade.gain.luma / 100) * 0.5),
      );

      mat.uniforms.uCurvesEnabled.value = grade.curvesEnabled ? 1 : 0;
      const hueActive =
        grade.curvesEnabled && grade.hueCurvePoints.some((v) => Math.abs(v - 0.5) > 0.005);
      mat.uniforms.uHueCurveEnabled.value = hueActive ? 1 : 0;
      mat.uniforms.uHueCurveMode.value = hueCurveModeToIndex(grade.hueCurveMode);
      const ptsUniform = mat.uniforms.uHueCurvePts.value as number[];
      for (let i = 0; i < 6; i++) {
        ptsUniform[i] = grade.hueCurvePoints[i] ?? 0.5;
      }
      if (grade.curvesEnabled && this.curvesTexture) {
        const curvesKey = buildCurvesCacheKey(grade.curves);
        if (this.lastCurvesKey !== curvesKey) {
          const nextCurveBytes = buildCurvesLutData(grade.curves);
          (this.curvesTexture.image.data as Uint8Array).set(nextCurveBytes);
          this.curvesTexture.needsUpdate = true;
          this.lastCurvesKey = curvesKey;
        }
      }

      const useLut = grade.lutEnabled && grade.parsedLut !== null && grade.lutIntensity > 0;
      mat.uniforms.uLutEnabled.value = useLut ? 1 : 0;
      mat.uniforms.uLutMix.value = grade.lutIntensity / 100;
      if (useLut && grade.parsedLut) {
        if (this.activeLutRef !== grade.parsedLut) {
          this.activeLut3D?.dispose();
          this.activeLut3D = buildLut3DTexture(grade.parsedLut);
          this.activeLutRef = grade.parsedLut;
        }
        mat.uniforms.tLut3D.value = this.activeLut3D;
      } else {
        mat.uniforms.tLut3D.value = this.identityLut3D;
      }

      mat.uniforms.uToneMapping.value =
        grade.toneMapping === 'ACES' || grade.toneMapping === 'Auto'
          ? 1
          : grade.toneMapping === 'Filmic' || grade.toneMapping === 'Soft highlights (DRT)'
            ? 2
            : grade.toneMapping === 'AgX' || grade.toneMapping === 'Film'
              ? 3
              : 0;
      mat.uniforms.uDenoise.value.set(
        Math.max(grade.denoiseLuma, grade.denoise) / 100,
        grade.denoiseColor / 100,
        grade.denoiseKeepDetail / 100,
      );
      mat.uniforms.uMaskColorEnabled.value = grade.maskEnabled && grade.maskColorEnabled ? 1 : 0;
      const satFrom = Math.min(grade.maskSatFrom, grade.maskSatTo) / 100;
      const satTo = Math.max(grade.maskSatFrom, grade.maskSatTo) / 100;
      mat.uniforms.uMaskHsl.value.set(
        ((grade.maskHue % 360) + 360) % 360 / 360,
        Math.max(1, grade.maskHueWidth) / 360,
        grade.maskSatEnabled ? satFrom : 0,
        grade.maskSatEnabled ? satTo : 1,
      );
      mat.uniforms.uMaskLuma.value.set(
        Math.min(grade.maskLumaFrom, grade.maskLumaTo) / 100,
        Math.max(grade.maskLumaFrom, grade.maskLumaTo) / 100,
      );
      mat.uniforms.uMaskLumaEnabled.value = grade.maskLumaEnabled ? 1 : 0;
      const film = grade.filmConfig;
      mat.uniforms.uFilmTiming.value.set(film.red, film.green, film.blue, film.density);
      mat.uniforms.uFilmFinish.value.set(film.exposure, film.bleach / 100);
      const stockWarmth = film.stock === 'Tungsten 500' ? -0.45 : film.stock === 'Daylight 250' ? 0.2 : film.stock === 'Muted' ? -0.08 : 0;
      const printContrast = film.print === 'Premier print' ? 0.5 : film.print === 'Soft print' ? -0.45 : film.print === 'Negative scan' ? -0.2 : 0;
      mat.uniforms.uFilmStock.value.set(stockWarmth, printContrast);
      mat.uniforms.uFilmPrint.value = grade.filmEnabled ? film.amount / 100 : 0;
      mat.uniforms.uVignette.value = grade.finishEffects.includes('Vignette') ? 1 : 0;
      mat.uniforms.uHalation.value =
        Math.max(grade.finishEffects.includes('Halation') ? 1 : 0, grade.filmEnabled ? (film.halation / 100) * (film.amount / 100) : 0);
      mat.uniforms.uGrain.value =
        Math.max(grade.finishEffects.includes('Film Grain') ? 0.35 : 0, grade.filmEnabled ? (film.amount / 100) * 0.35 : 0);
      mat.uniforms.uTime.value = timeSec;

      this.quadMesh.material = mat;
      renderer.setRenderTarget(null);
      renderer.render(this.quadScene, this.quadCamera);
    }
  }

  dispose(): void {
    this.rtA?.depthTexture?.dispose();
    this.rtA?.dispose();
    this.rtB?.dispose();
    this.rtMaskTemp?.dispose();
    this.blurEngine.dispose();
    this.quadGeom.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
    this.maskBlendMaterial?.dispose();
    this.gradeMaterial?.dispose();
    this.curvesTexture?.dispose();
    this.gradientLutTexture?.dispose();
    this.identityLut3D?.dispose();
    this.activeLut3D?.dispose();
  }
}
