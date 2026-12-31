import * as THREE from 'three';
import { getCachedImageTexture } from '@/engine/media/VideoTexturePool';
import { getBackgroundShader } from '@/engine/shaders/backgrounds';
import { resolveImageBackgroundUrl } from '@/engine/shaders/backgrounds/curated-images';
import {
  FULLSCREEN_QUAD_VERTEX_SHADER,
  normalizeBgHex,
  resolveBgShaderUniforms,
} from '@/engine/shaders/backgrounds/types';
import type { CompBackground, MediaAsset } from '@/model/project-document';

const IMAGE_BG_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap;
uniform float uHasMap;
uniform vec2 uResolution;
uniform vec2 uTexSize;
uniform float uFitMode; // 0.0 = Fill (cover), 1.0 = Fit (contain)
uniform float uDim;     // 0.0..1.0
uniform float uBlur;    // 0.0..1.0
uniform vec3 uBackdropColor;

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

vec2 mapImageUv(vec2 uv) {
  float viewAspect = uResolution.x / max(1.0, uResolution.y);
  float texAspect = uTexSize.x / max(1.0, uTexSize.y);
  vec2 scale = vec2(1.0);
  if (uFitMode > 0.5) {
    // Fit (contain)
    if (viewAspect > texAspect) {
      scale.x = viewAspect / texAspect;
    } else {
      scale.y = texAspect / viewAspect;
    }
  } else {
    // Fill (cover)
    if (viewAspect > texAspect) {
      scale.y = viewAspect / texAspect;
    } else {
      scale.x = texAspect / viewAspect;
    }
  }
  return (uv - 0.5) * scale + 0.5;
}

void main() {
  if (uHasMap < 0.5) {
    gl_FragColor = vec4(uBackdropColor, 1.0);
    return;
  }

  vec2 imgUv = mapImageUv(vUv);
  if (uFitMode > 0.5 && (imgUv.x < 0.0 || imgUv.x > 1.0 || imgUv.y < 0.0 || imgUv.y > 1.0)) {
    gl_FragColor = vec4(uBackdropColor, 1.0);
    return;
  }

  vec4 col;
  if (uBlur < 0.005) {
    col = texture2D(tMap, clamp(imgUv, 0.001, 0.999));
  } else {
    float radiusUv = uBlur * 0.045;
    float angleOffset = ign(gl_FragCoord.xy) * 6.2831853;
    vec4 acc = vec4(0.0);
    float totalW = 0.0;
    for (int i = 0; i < 16; i++) {
      float fi = float(i);
      float rad = sqrt((fi + 0.5) / 16.0) * radiusUv;
      float theta = fi * 2.39996323 + angleOffset;
      float w = exp(-1.6 * (fi / 16.0));
      vec2 sampleUv = clamp(imgUv + vec2(cos(theta), sin(theta)) * rad, 0.001, 0.999);
      acc += texture2D(tMap, sampleUv) * w;
      totalW += w;
    }
    col = acc / max(0.0001, totalW);
  }

  vec3 dimmed = col.rgb * (1.0 - clamp(uDim, 0.0, 1.0));
  vec3 finalRgb = mix(uBackdropColor, dimmed, col.a);
  gl_FragColor = vec4(finalRgb, 1.0);
}
`;

/**
 * Fullscreen orthographic background pass rendered behind the 3D Comp scene.
 * Supports solid Color, Image (curated presets & uploads with Fill/Fit, Dim, Blur, Backdrop),
 * or any of Raylight's 18 procedural WebGL shaders.
 */
export class BackgroundHost {
  private readonly bgScene = new THREE.Scene();
  private readonly bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new THREE.PlaneGeometry(2, 2);
  private readonly clearColor = new THREE.Color(0x000102);
  private mesh: THREE.Mesh | null = null;
  private activeShaderId: string | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private imageMaterial: THREE.ShaderMaterial | null = null;

  render(
    renderer: THREE.WebGLRenderer,
    background: CompBackground,
    timeSec: number,
    width: number,
    height: number,
    assets: Record<string, MediaAsset> = {},
  ): void {
    if (background.type === 'color') {
      renderer.setClearColor(this.clearColor.set(normalizeBgHex(background.hex)), 1);
      renderer.clear(true, true, true);
      return;
    }

    if (background.type === 'image') {
      if (!this.imageMaterial) {
        this.imageMaterial = new THREE.ShaderMaterial({
          vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
          fragmentShader: IMAGE_BG_FRAGMENT_SHADER,
          depthTest: false,
          depthWrite: false,
          uniforms: {
            tMap: { value: null },
            uHasMap: { value: 0 },
            uResolution: { value: new THREE.Vector2(width, height) },
            uTexSize: { value: new THREE.Vector2(16, 9) },
            uFitMode: { value: 0 },
            uDim: { value: 0 },
            uBlur: { value: 0 },
            uBackdropColor: { value: new THREE.Color(0x000102) },
          },
        });
      }

      const url = resolveImageBackgroundUrl(background, assets);
      const tex = url ? getCachedImageTexture(url) : null;
      const img = tex?.image as { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number } | undefined;
      const texW = img?.naturalWidth ?? img?.width ?? 0;
      const texH = img?.naturalHeight ?? img?.height ?? 0;

      this.imageMaterial.uniforms.tMap.value = tex;
      this.imageMaterial.uniforms.uHasMap.value = tex && texW > 0 && texH > 0 ? 1 : 0;
      this.imageMaterial.uniforms.uResolution.value.set(Math.max(1, width), Math.max(1, height));
      this.imageMaterial.uniforms.uTexSize.value.set(Math.max(1, texW || 16), Math.max(1, texH || 9));
      this.imageMaterial.uniforms.uFitMode.value = background.fit === 'contain' ? 1 : 0;
      this.imageMaterial.uniforms.uDim.value = Math.min(1, Math.max(0, (background.dim ?? 0) / 100));
      this.imageMaterial.uniforms.uBlur.value = Math.min(1, Math.max(0, (background.blur ?? 0) / 100));
      (this.imageMaterial.uniforms.uBackdropColor.value as THREE.Color).set(
        normalizeBgHex(background.backdropHex, '000102'),
      );

      if (!this.mesh) {
        this.mesh = new THREE.Mesh(this.geometry, this.imageMaterial);
        this.bgScene.add(this.mesh);
      } else if (this.mesh.material !== this.imageMaterial) {
        this.mesh.material = this.imageMaterial;
      }

      renderer.autoClear = false;
      renderer.clear(true, true, true);
      renderer.render(this.bgScene, this.bgCamera);
      renderer.clearDepth();
      return;
    }

    const def = getBackgroundShader(background.shaderId);
    if (this.activeShaderId !== def.id || !this.material) {
      this.material?.dispose();
      const palette = Array.from({ length: 5 }, () => new THREE.Color(0x000102));

      this.material = new THREE.ShaderMaterial({
        vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
        fragmentShader: def.fragmentShader,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uResolution: { value: new THREE.Vector2(width, height) },
          uColor: { value: new THREE.Color(normalizeBgHex(def.defaultColor)) },
          uAccent: { value: new THREE.Color(normalizeBgHex(def.defaultAccent, '2E6BE6')) },
          uPalette: { value: palette },
          uP0: { value: 100 },
          uP1: { value: 100 },
          uP2: { value: 100 },
          uP3: { value: 100 },
          uAngle: { value: 0 },
        },
      });

      if (!this.mesh) {
        this.mesh = new THREE.Mesh(this.geometry, this.material);
        this.bgScene.add(this.mesh);
      } else if (this.mesh.material !== this.material) {
        this.mesh.material = this.material;
      }
      this.activeShaderId = def.id;
    }

    if (this.mesh && this.mesh.material !== this.material) {
      this.mesh.material = this.material;
    }

    const resolved = resolveBgShaderUniforms(def, background);
    this.material.uniforms.uTime.value = timeSec * resolved.speed;
    this.material.uniforms.uResolution.value.set(width, height);
    (this.material.uniforms.uColor.value as THREE.Color).set(resolved.color);
    (this.material.uniforms.uAccent.value as THREE.Color).set(resolved.accent);
    const targetPalette = this.material.uniforms.uPalette.value as THREE.Color[];
    for (let i = 0; i < 5; i++) {
      targetPalette[i].set(resolved.palette[i]);
    }
    this.material.uniforms.uP0.value = resolved.params[0];
    this.material.uniforms.uP1.value = resolved.params[1];
    this.material.uniforms.uP2.value = resolved.params[2];
    this.material.uniforms.uP3.value = resolved.params[3];
    this.material.uniforms.uAngle.value = resolved.angle;

    renderer.autoClear = false;
    renderer.clear(true, true, true);
    renderer.render(this.bgScene, this.bgCamera);
    renderer.clearDepth();
  }

  dispose(): void {
    this.material?.dispose();
    this.imageMaterial?.dispose();
    this.geometry.dispose();
    this.material = null;
    this.imageMaterial = null;
    this.mesh = null;
    this.activeShaderId = null;
  }
}
