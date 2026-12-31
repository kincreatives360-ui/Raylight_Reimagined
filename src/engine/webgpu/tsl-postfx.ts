import * as THREE from 'three/webgpu';
import {
  Fn,
  clamp,
  distance,
  dot,
  float,
  fract,
  mix,
  pass,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { PostEffectNode } from '@/model/project-document';
import type { ColorGradeState } from '@/stores/video-grade-store';

/**
 * Zone A (0-Compute Fragment-Safe) `THREE.PostProcessing` + `three/tsl` Post-FX & Grading Pipeline.
 * Uses Three.js r188 `pass(scene, camera)`, 8-Pass `BloomNode` (`bloom()`), and composable TSL `Fn()`
 * nodes that auto-compile to WGSL on WebGPU and GLSL on WebGL2 (`forceWebGL: true`).
 */
export class TslPostFXPipeline {
  private readonly postProcessing: THREE.PostProcessing;
  private boundScene: THREE.Scene | null = null;
  private boundCamera: THREE.PerspectiveCamera | null = null;

  // Dynamic uniforms updated every frame with zero graph recompilation
  private readonly uBloomStrength = uniform(0);
  private readonly uBloomRadius = uniform(0.45);
  private readonly uBloomThreshold = uniform(0.85);
  private readonly uExposure = uniform(0);
  private readonly uContrast = uniform(1);
  private readonly uSaturation = uniform(1);
  private readonly uTemp = uniform(0);
  private readonly uTint = uniform(0);
  private readonly uVignette = uniform(0);
  private readonly uGrain = uniform(0);
  private readonly uGrayscale = uniform(0);
  private readonly uInvert = uniform(0);
  private readonly uSepia = uniform(0);
  private readonly uTime = uniform(0);

  constructor(renderer: THREE.WebGPURenderer) {
    this.postProcessing = new THREE.PostProcessing(renderer);
  }

  private ensureGraph(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.boundScene === scene && this.boundCamera === camera) return;
    this.boundScene = scene;
    this.boundCamera = camera;

    const scenePass = pass(scene, camera);
    const sceneColor = scenePass.getTextureNode('output');

    // 8-Pass TSL BloomNode (Zero-Compute, works on both WebGPU and WebGL2 forceWebGL)
    const bloomPass = bloom(sceneColor, 0.5, 0.45, 0.85);
    bloomPass.strength = this.uBloomStrength;
    bloomPass.radius = this.uBloomRadius;
    bloomPass.threshold = this.uBloomThreshold;

    const combined = sceneColor.add(bloomPass);

    // Composable Zone A TSL Post-FX & Color Grade node
    const graded = Fn(() => {
      const base = combined;
      const rgb0 = base.rgb.mul(pow(float(2.0), this.uExposure));
      const rgb1 = rgb0.sub(0.5).mul(this.uContrast).add(0.5);

      // Temperature & Tint
      const rgb2 = vec3(
        rgb1.r.add(this.uTemp.mul(0.18)),
        rgb1.g.add(this.uTint.mul(0.12)),
        rgb1.b.sub(this.uTemp.mul(0.18)),
      );

      // Saturation
      const luma = dot(rgb2, vec3(0.2126, 0.7152, 0.0722));
      const rgb3 = mix(vec3(luma), rgb2, this.uSaturation);

      // Grayscale / Sepia / Invert
      const gray = vec3(dot(rgb3, vec3(0.2126, 0.7152, 0.0722)));
      const rgb4 = mix(rgb3, gray, this.uGrayscale);
      const sep = vec3(
        dot(rgb4, vec3(0.393, 0.769, 0.189)),
        dot(rgb4, vec3(0.349, 0.686, 0.168)),
        dot(rgb4, vec3(0.272, 0.534, 0.131)),
      );
      const rgb5 = mix(rgb4, sep, this.uSepia);
      const rgb6 = mix(rgb5, vec3(1.0).sub(clamp(rgb5, 0.0, 1.0)), this.uInvert);

      // Vignette
      const vUv = uv();
      const dist = distance(vUv, vec2(0.5, 0.5));
      const vig = smoothstep(float(0.38), float(0.88), dist).mul(this.uVignette).mul(0.58);
      const rgb7 = rgb6.mul(float(1.0).sub(vig));

      // Film Grain
      const n = fract(sin(dot(vUv.mul(512.0).add(fract(this.uTime.mul(17.3))), vec2(12.9898, 78.233))).mul(43758.5453))
        .sub(0.5)
        .mul(0.09)
        .mul(this.uGrain);
      const rgb8 = clamp(rgb7.add(vec3(n)), 0.0, 1.0);

      return vec4(rgb8, base.a);
    })();

    this.postProcessing.outputNode = graded;
  }

  render(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    effects: PostEffectNode[],
    masterStrengthPct: number,
    timeSec: number,
    grade: ColorGradeState | null,
  ): void {
    this.ensureGraph(scene, camera);

    const master = Math.min(1, Math.max(0, masterStrengthPct / 100));
    let bloomStrength = 0;
    let bloomRadius = 0.45;
    let bloomThreshold = 0.85;
    let exposure = grade ? grade.exposure : 0;
    let contrast = grade ? grade.contrast / 100 : 1;
    let saturation = grade ? grade.saturation / 100 : 1;
    let temp = grade ? grade.temp / 100 : 0;
    let tint = grade ? grade.tint / 100 : 0;
    let vignette = grade && grade.finishEffects.includes('Vignette') ? 1 : 0;
    let grain =
      grade && (grade.finishEffects.includes('Film Grain') || (grade.filmEnabled && grade.filmConfig.amount > 0))
        ? 1
        : 0;
    let grayscale = 0;
    let invert = 0;
    let sepia = 0;

    if (master > 0) {
      for (const fx of effects) {
        if (!fx.visible || fx.mix <= 0) continue;
        const m = (fx.mix / 100) * master;
        if (fx.effectId === 'Bloom' || fx.effectId === 'Glow') {
          bloomStrength = Math.max(bloomStrength, Number(fx.params.intensity ?? 1) * 0.45 * m);
          bloomThreshold = Math.min(bloomThreshold, Number(fx.params.threshold ?? 75) / 100);
          bloomRadius = fx.params.style === 'Deep' ? 0.75 : 0.45;
        } else if (fx.effectId === 'Vignette') {
          vignette = Math.max(vignette, (Number(fx.params.amount ?? 50) / 100) * m);
        } else if (fx.effectId === 'Film grain') {
          grain = Math.max(grain, (Number(fx.params.amount ?? 35) / 100) * m);
        } else if (fx.effectId === 'Grayscale') {
          grayscale = Math.max(grayscale, m);
        } else if (fx.effectId === 'Invert') {
          invert = Math.max(invert, m);
        } else if (fx.effectId === 'Sepia') {
          sepia = Math.max(sepia, m);
        } else if (fx.effectId === 'Brightness') {
          exposure += ((Number(fx.params.amount ?? 100) - 100) / 100) * m;
        } else if (fx.effectId === 'Contrast') {
          contrast *= 1 + ((Number(fx.params.amount ?? 100) - 100) / 100) * m;
        } else if (fx.effectId === 'Saturate') {
          saturation *= 1 + ((Number(fx.params.amount ?? 100) - 100) / 100) * m;
        }
      }
    }

    this.uBloomStrength.value = bloomStrength;
    this.uBloomRadius.value = bloomRadius;
    this.uBloomThreshold.value = bloomThreshold;
    this.uExposure.value = exposure;
    this.uContrast.value = contrast;
    this.uSaturation.value = saturation;
    this.uTemp.value = temp;
    this.uTint.value = tint;
    this.uVignette.value = vignette;
    this.uGrain.value = grain;
    this.uGrayscale.value = grayscale;
    this.uInvert.value = invert;
    this.uSepia.value = sepia;
    this.uTime.value = timeSec;

    this.postProcessing.render();
  }

  dispose(): void {
    this.boundScene = null;
    this.boundCamera = null;
  }
}
