import * as THREE from 'three/webgpu';
import type { Node } from 'three/webgpu';
import { abs, float, max, mix, pass, perspectiveDepthToViewZ, rtt, smoothstep, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { nativeEffect, type ColorNode } from '@/engine/webgpu/native-effects';
import { createNativeBlur, type NativeSample } from '@/engine/webgpu/native-blur';
import { resolveEffectMaskRegion } from '@/engine/postfx/PostFXComposer';
import type { DofRenderContext } from '@/engine/postfx/types';
import { sortPostEffectsCanonical } from '@/engine/postfx/canonical-order';
import { nativeGrade } from '@/engine/webgpu/native-grade';
import type { LayerNode, PostEffectNode } from '@/model/project-document';
import type { ColorGradeState } from '@/stores/video-grade-store';

/** Native color passes follow the WebGL compositor's ordering and equations. */
export class NativePostFX {
  private pipeline: THREE.RenderPipeline | null = null;
  private scenePass: ReturnType<typeof pass> | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.Camera | null = null;
  private grade: ColorGradeState | null = null;
  private key = '';
  private textures: THREE.Texture[] = [];
  private targets: ReturnType<typeof rtt>[] = [];
  private readonly time = uniform(0);
  private readonly focus = uniform(1800);
  private readonly texel = uniform(new THREE.Vector2(1, 1));
  private readonly size = new THREE.Vector2();

  constructor(private readonly renderer: THREE.WebGPURenderer) {}

  render(scene: THREE.Scene, camera: THREE.Camera, effects: PostEffectNode[], strength: number, grade: ColorGradeState | null, time: number, layers: LayerNode[], width: number, height: number, dof?: DofRenderContext | null): void {
    this.renderer.getDrawingBufferSize(this.size);
    this.texel.value.set(1 / Math.max(1, this.size.x), 1 / Math.max(1, this.size.y));
    const active = sortPostEffectsCanonical(effects).filter((fx) => fx.visible && fx.mix > 0 && fx.effectId !== 'Stop motion');
    this.focus.value = dof?.focusDistPx ?? 1800;
    // Tracked focus changes every frame. Keep it in a uniform so the pipeline survives playback.
    const key = JSON.stringify([active, strength, layers.map((l) => [l.id, l.transform, l.mask, l.children]),
      width, height, this.size.y, dof?.cameraNear, dof?.cameraFar, dof?.lensMm, dof?.sceneSizeCm, dof?.showGuide, this.renderer.getPixelRatio()]);
    if (!this.pipeline || this.scene !== scene || this.camera !== camera || this.grade !== grade || this.key !== key) {
      this.clear();
      this.scene = scene;
      this.camera = camera;
      this.grade = grade;
      this.key = key;
      this.scenePass = pass(scene, camera);
      const base = this.scenePass.getTextureNode('output');
      let current: ColorNode = vec4(base);
      let col: Node<'vec3'> = current.rgb;
      for (const fx of active) {
        const m = Math.max(0, Math.min(1, strength / 100)) * fx.mix / 100;
        const target = (node: ColorNode, scale = 1): NativeSample => {
          const target = rtt(node, null, null, { resolutionScale: scale });
          this.targets.push(target);
          return (position) => vec4(target.sample(position));
        };
        const source = target(current);
        // Materialize each preceding pass, as the WebGL ping-pong compositor does.
        // This also bounds shader growth when spatial effects are stacked.
        const input = source(uv());
        const next = nativeEffect(fx, {
          input, sample: source, source, blur: createNativeBlur(target, this.texel), texel: this.texel, time: this.time,
          textures: this.textures, depth: this.scenePass.getViewZNode().negate(),
          sampleDepth: (position) => perspectiveDepthToViewZ(this.scenePass!.getTextureNode('depth').sample(position), dof?.cameraNear ?? 10, dof?.cameraFar ?? 12000).negate(),
          near: dof?.cameraNear ?? 10, far: dof?.cameraFar ?? 12000, focus: this.focus,
          lens: dof?.lensMm ?? 39, sceneSize: dof?.sceneSizeCm ?? 423.04,
          height: Math.max(1, this.size.y), pixelRatio: this.renderer.getPixelRatio(),
        });
        const region = resolveEffectMaskRegion(fx.maskSource, layers, width, height);
        let weight: Node<'float'> = float(m);
        if (region) {
          const d = abs(uv().sub(vec2(region.cx, region.cy)));
          let mask: Node<'float'>;
          if (region.mode === 1) mask = smoothstep(-region.feather, region.feather, max(d.x.sub(region.halfW), d.y.sub(region.halfH))).oneMinus();
          else {
            const dist = d.div(vec2(region.halfW, region.halfH)).length();
            mask = region.mode === 2 ? smoothstep(1 - region.feather * 2, 1 + region.feather * 2, dist).oneMinus()
              : smoothstep(0.65 - region.feather, 1.25 + region.feather, dist);
          }
          weight = weight.mul(region.invert ? mask.oneMinus() : mask);
        }
        current = vec4(mix(input, next, weight));
        if (fx.effectId === 'Depth of field' && dof?.showGuide) {
          const z = this.scenePass.getViewZNode().negate();
          const near = dof.cameraNear, far = dof.cameraFar;
          const raw = float(far / (far - near)).sub(float(far * near / (far - near)).div(max(0.0001, z)));
          const band = this.focus.mul(0.008).max(6);
          const contour = float(1).sub(smoothstep(0, band, abs(z.sub(this.focus)))).mul(raw.lessThan(0.9995).select(1, 0));
          const mask = region ? weight.div(Math.max(0.00001, m)) : float(1);
          current = vec4(mix(current.rgb, vec3(0.14, 0.92, 0.36), contour.mul(0.85).mul(mask)), current.a);
        }
      }
      col = current.rgb;
      if (grade) col = nativeGrade(current, grade, this.texel, this.time, this.textures, this.targets);
      this.pipeline = new THREE.RenderPipeline(this.renderer);
      // WebGL's fullscreen GLSL passes write their working-space values directly.
      this.pipeline.outputColorTransform = false;
      this.pipeline.outputNode = vec4(col, current.a);
    }
    this.time.value = time;
    this.pipeline.render();
  }

  private clear(): void {
    this.pipeline?.dispose();
    this.scenePass?.dispose();
    this.textures.forEach((tex) => tex.dispose());
    this.targets.forEach((target) => target.dispose());
    this.targets = [];
    this.textures = [];
    this.pipeline = null;
    this.scenePass = null;
    this.scene = null;
    this.camera = null;
    this.grade = null;
    this.key = '';
  }

  reset(): void { if (this.pipeline) this.clear(); }
  dispose(): void { this.clear(); }
}
