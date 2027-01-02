import * as THREE from 'three';
import { EffectPassRenderer } from '@/engine/postfx/EffectPassRenderer';
import { PrimaryGradePass } from '@/engine/postfx/PrimaryGradePass';
import { sortPostEffectsCanonical } from '@/engine/postfx/canonical-order';
import type { DofRenderContext, EffectMaskRegion } from '@/engine/postfx/types';
import type { LayerNode, PostEffectNode } from '@/model/project-document';
import type { ColorGradeState } from '@/stores/video-grade-store';
export type { DofRenderContext, EffectMaskRegion } from '@/engine/postfx/types';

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
  if (maskSource === 'Center' || maskSource === 'This picture') {
    return { mode: 2, cx: 0.5, cy: 0.5, halfW: 0.34, halfH: 0.34, feather: 0.14, invert: false };
  }
  if (maskSource === 'Edges' || maskSource === 'Noise' || maskSource === 'Gradient') {
    return { mode: 3, cx: 0.5, cy: 0.5, halfW: 0.34, halfH: 0.34, feather: 0.16, invert: false };
  }
  const walk = (list: LayerNode[]): LayerNode | null => {
    for (const l of list) {
      if (l.id === maskSource || l.name === maskSource) return l;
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
  private rtGlassBackdrop: THREE.WebGLRenderTarget | null = null;
  private readonly effectPass = new EffectPassRenderer();
  private readonly gradePass = new PrimaryGradePass();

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

  getInputTarget(width: number, height: number, dpr = 1): THREE.WebGLRenderTarget {
    this.ensureTargets(width * dpr, height * dpr);
    return this.rtA!;
  }

  getGlassBackdropTarget(width: number, height: number, dpr = 1): THREE.WebGLRenderTarget {
    const w = Math.max(1, Math.round(width * dpr));
    const h = Math.max(1, Math.round(height * dpr));
    if (!this.rtGlassBackdrop || this.rtGlassBackdrop.width !== w || this.rtGlassBackdrop.height !== h) {
      this.rtGlassBackdrop?.dispose();
      this.rtGlassBackdrop = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.ClampToEdgeWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
        depthBuffer: true,
      });
    }
    return this.rtGlassBackdrop;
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
      this.effectPass.renderPassthrough(renderer, this.quadScene, this.quadCamera, this.quadMesh, readRt.texture);
      return;
    }

    active.forEach((effect, index) => {
      const isLast = !hasGrade && index === active.length - 1;
      const maskRegion = resolveEffectMaskRegion(effect.maskSource, shotLayers, width, height);
      const mixAmount = (effect.mix / 100) * masterScale;
      const effectTarget = maskRegion && this.rtMaskTemp ? this.rtMaskTemp : isLast ? null : writeRt;
      this.effectPass.renderEffect(
        renderer,
        this.quadScene,
        this.quadCamera,
        this.quadMesh,
        effect,
        readRt.texture,
        effectTarget,
        bufW,
        bufH,
        dpr,
        timeSec,
        mixAmount,
        this.rtA?.depthTexture ?? null,
        dofContext,
      );

      if (maskRegion && this.rtMaskTemp) {
        this.effectPass.renderMaskBlend(
          renderer,
          this.quadScene,
          this.quadCamera,
          this.quadMesh,
          readRt.texture,
          this.rtMaskTemp.texture,
          isLast ? null : writeRt,
          maskRegion,
        );
      }
      if (!isLast) {
        const temp = readRt;
        readRt = writeRt;
        writeRt = temp;
      }
    });
    if (hasGrade && grade) {
      this.gradePass.render(renderer, this.quadScene, this.quadCamera, this.quadMesh, readRt.texture, grade, timeSec, bufW, bufH);
    }
  }

  dispose(): void {
    this.rtA?.depthTexture?.dispose();
    this.rtA?.dispose();
    this.rtB?.dispose();
    this.rtMaskTemp?.dispose();
    this.rtGlassBackdrop?.dispose();
    this.rtGlassBackdrop = null;
    this.effectPass.dispose();
    this.quadGeom.dispose();
    this.gradePass.dispose();
  }
}
