import * as THREE from 'three';
import type { ParsedCubeLut } from '@/engine/postfx/lut-parser';
import {
  PRIMARY_GRADE_FRAGMENT_SHADER,
  PRIMARY_GRADE_VERTEX_SHADER,
  buildCurvesLutData,
  hueCurveModeToIndex,
} from '@/engine/postfx/shaders/grading/primary-grade.glsl';
import type { ColorGradeState } from '@/stores/video-grade-store';

function buildCurvesCacheKey(curves: ColorGradeState['curves']): string {
  const { master, r, g, b } = curves;
  return `${master.shadows},${master.midtones},${master.highlights}|${r.shadows},${r.midtones},${r.highlights}|${g.shadows},${g.midtones},${g.highlights}|${b.shadows},${b.midtones},${b.highlights}`;
}

function createIdentityLut3D(): THREE.Data3DTexture {
  const data = new Uint8Array([
    0, 0, 0, 255, 255, 0, 0, 255,
    0, 255, 0, 255, 255, 255, 0, 255,
    0, 0, 255, 255, 255, 0, 255, 255,
    0, 255, 255, 255, 255, 255, 255, 255,
  ]);
  const texture = new THREE.Data3DTexture(data, 2, 2, 2);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

function buildLut3DTexture(lut: ParsedCubeLut): THREE.Data3DTexture {
  const size = lut.size;
  const rgba = new Uint8Array(size * size * size * 4);
  for (let i = 0; i < size * size * size; i++) {
    rgba[i * 4] = Math.round(Math.min(1, Math.max(0, lut.data[i * 3])) * 255);
    rgba[i * 4 + 1] = Math.round(Math.min(1, Math.max(0, lut.data[i * 3 + 1])) * 255);
    rgba[i * 4 + 2] = Math.round(Math.min(1, Math.max(0, lut.data[i * 3 + 2])) * 255);
    rgba[i * 4 + 3] = 255;
  }
  const texture = new THREE.Data3DTexture(rgba, size, size, size);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** Owns curve/LUT textures and executes the final primary-grade fullscreen pass. */
export class PrimaryGradePass {
  private material: THREE.ShaderMaterial | null = null;
  private curvesTexture: THREE.DataTexture | null = null;
  private lastCurvesKey = '';
  private identityLut3D: THREE.Data3DTexture | null = null;
  private activeLutRef: ParsedCubeLut | null = null;
  private activeLut3D: THREE.Data3DTexture | null = null;

  private getMaterial(): THREE.ShaderMaterial {
    if (this.material) return this.material;
    if (!this.curvesTexture) {
      const data = new Uint8Array(256 * 4);
      for (let i = 0; i < 256; i++) data.set([i, i, i, i], i * 4);
      this.curvesTexture = new THREE.DataTexture(data, 256, 1, THREE.RGBAFormat);
      this.curvesTexture.minFilter = THREE.LinearFilter;
      this.curvesTexture.magFilter = THREE.LinearFilter;
      this.curvesTexture.needsUpdate = true;
    }
    this.identityLut3D ??= createIdentityLut3D();
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: PRIMARY_GRADE_VERTEX_SHADER,
      fragmentShader: PRIMARY_GRADE_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null }, tCurves: { value: this.curvesTexture }, tLut3D: { value: this.identityLut3D },
        uExposure: { value: 0 }, uContrast: { value: 1 }, uMidpoint: { value: 0.5 }, uTemp: { value: 0 },
        uTint: { value: 0 }, uSaturation: { value: 1 }, uVibrance: { value: 0 }, uWheelsEnabled: { value: 0 },
        uLift: { value: new THREE.Vector3(0, 0, 0) }, uGamma: { value: new THREE.Vector3(1, 1, 1) },
        uGain: { value: new THREE.Vector3(1, 1, 1) }, uCurvesEnabled: { value: 0 }, uHueCurveEnabled: { value: 0 },
        uHueCurveMode: { value: 0 }, uHueCurvePts: { value: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5] },
        uLutEnabled: { value: 0 }, uLutMix: { value: 1 }, uToneMapping: { value: 1 }, uVignette: { value: 0 },
        uHalation: { value: 0 }, uGrain: { value: 0 }, uTime: { value: 0 }, uTexelSize: { value: new THREE.Vector2(1, 1) },
        uDenoise: { value: new THREE.Vector3(0, 0, 0.5) }, uMaskColorEnabled: { value: 0 },
        uMaskHsl: { value: new THREE.Vector4(40 / 360, 22 / 360, 0.08, 1) }, uMaskLuma: { value: new THREE.Vector2(0, 1) },
        uMaskLumaEnabled: { value: 0 }, uFilmTiming: { value: new THREE.Vector4(0, 0, 0, 0) },
        uFilmFinish: { value: new THREE.Vector2(0, 0) }, uFilmStock: { value: new THREE.Vector2(0, 0) }, uFilmPrint: { value: 0 },
      },
    });
    return this.material;
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    mesh: THREE.Mesh,
    input: THREE.Texture,
    grade: ColorGradeState,
    timeSec: number,
    width: number,
    height: number,
  ): void {
    const mat = this.getMaterial();
    mat.uniforms.tDiffuse.value = input;
    mat.uniforms.uTexelSize.value.set(1 / width, 1 / height);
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
    mat.uniforms.uHueCurveEnabled.value = grade.curvesEnabled && grade.hueCurvePoints.some((value) => Math.abs(value - 0.5) > 0.005) ? 1 : 0;
    mat.uniforms.uHueCurveMode.value = hueCurveModeToIndex(grade.hueCurveMode);
    const points = mat.uniforms.uHueCurvePts.value as number[];
    for (let i = 0; i < 6; i++) points[i] = grade.hueCurvePoints[i] ?? 0.5;
    if (grade.curvesEnabled && this.curvesTexture) {
      const key = buildCurvesCacheKey(grade.curves);
      if (this.lastCurvesKey !== key) {
        (this.curvesTexture.image.data as Uint8Array).set(buildCurvesLutData(grade.curves));
        this.curvesTexture.needsUpdate = true;
        this.lastCurvesKey = key;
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
    } else mat.uniforms.tLut3D.value = this.identityLut3D;

    mat.uniforms.uToneMapping.value = grade.toneMapping === 'ACES' || grade.toneMapping === 'Auto' ? 1
      : grade.toneMapping === 'Filmic' || grade.toneMapping === 'Soft highlights (DRT)' ? 2
        : grade.toneMapping === 'AgX' || grade.toneMapping === 'Film' ? 3 : 0;
    mat.uniforms.uDenoise.value.set(Math.max(grade.denoiseLuma, grade.denoise) / 100, grade.denoiseColor / 100, grade.denoiseKeepDetail / 100);
    mat.uniforms.uMaskColorEnabled.value = grade.maskEnabled && grade.maskColorEnabled ? 1 : 0;
    const satFrom = Math.min(grade.maskSatFrom, grade.maskSatTo) / 100;
    const satTo = Math.max(grade.maskSatFrom, grade.maskSatTo) / 100;
    mat.uniforms.uMaskHsl.value.set(((grade.maskHue % 360) + 360) % 360 / 360, Math.max(1, grade.maskHueWidth) / 360,
      grade.maskSatEnabled ? satFrom : 0, grade.maskSatEnabled ? satTo : 1);
    mat.uniforms.uMaskLuma.value.set(Math.min(grade.maskLumaFrom, grade.maskLumaTo) / 100, Math.max(grade.maskLumaFrom, grade.maskLumaTo) / 100);
    mat.uniforms.uMaskLumaEnabled.value = grade.maskLumaEnabled ? 1 : 0;
    const film = grade.filmConfig;
    mat.uniforms.uFilmTiming.value.set(film.red, film.green, film.blue, film.density);
    mat.uniforms.uFilmFinish.value.set(film.exposure, film.bleach / 100);
    const stockWarmth = film.stock === 'Tungsten 500' ? -0.45 : film.stock === 'Daylight 250' ? 0.2 : film.stock === 'Muted' ? -0.08 : 0;
    const printContrast = film.print === 'Premier print' ? 0.5 : film.print === 'Soft print' ? -0.45 : film.print === 'Negative scan' ? -0.2 : 0;
    mat.uniforms.uFilmStock.value.set(stockWarmth, printContrast);
    mat.uniforms.uFilmPrint.value = grade.filmEnabled ? film.amount / 100 : 0;
    mat.uniforms.uVignette.value = grade.finishEffects.includes('Vignette') ? 1 : 0;
    mat.uniforms.uHalation.value = Math.max(grade.finishEffects.includes('Halation') ? 1 : 0, grade.filmEnabled ? film.halation / 100 * film.amount / 100 : 0);
    mat.uniforms.uGrain.value = Math.max(grade.finishEffects.includes('Film Grain') ? 0.35 : 0, grade.filmEnabled ? film.amount / 100 * 0.35 : 0);
    mat.uniforms.uTime.value = timeSec;
    mesh.material = mat;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  dispose(): void {
    this.material?.dispose();
    this.curvesTexture?.dispose();
    this.identityLut3D?.dispose();
    this.activeLut3D?.dispose();
  }
}
