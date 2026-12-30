import * as THREE from 'three';
import { getBackgroundShader } from '@/engine/shaders/backgrounds';
import { FULLSCREEN_QUAD_VERTEX_SHADER } from '@/engine/shaders/backgrounds/types';
import type { CompBackground } from '@/model/project-document';

function hexToColor(hex?: string, fallback = '000102'): THREE.Color {
  const clean = (hex ?? fallback).replace(/^#/, '');
  return new THREE.Color(`#${clean}`);
}

/**
 * Fullscreen orthographic background pass rendered behind the 3D Comp scene.
 * Supports solid Color, Image, or any of Raylight's 18 procedural WebGL shaders.
 */
export class BackgroundHost {
  private readonly bgScene = new THREE.Scene();
  private readonly bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new THREE.PlaneGeometry(2, 2);
  private mesh: THREE.Mesh | null = null;
  private activeShaderId: string | null = null;
  private material: THREE.ShaderMaterial | null = null;

  render(
    renderer: THREE.WebGLRenderer,
    background: CompBackground,
    timeSec: number,
    width: number,
    height: number,
  ): void {
    if (background.type === 'color') {
      renderer.setClearColor(hexToColor(background.hex), 1);
      renderer.clear(true, true, true);
      return;
    }

    if (background.type === 'image') {
      renderer.setClearColor(0x000102, 1);
      renderer.clear(true, true, true);
      return;
    }

    const def = getBackgroundShader(background.shaderId);
    if (this.activeShaderId !== def.id || !this.material) {
      this.material?.dispose();
      const palette = (background.palette ?? def.defaultPalette ?? ['000102', '2E6BE6', '7C3AED', 'EC4899', '06B6D4'])
        .slice(0, 5)
        .map((h) => hexToColor(h));
      while (palette.length < 5) palette.push(new THREE.Color(0x000102));

      this.material = new THREE.ShaderMaterial({
        vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
        fragmentShader: def.fragmentShader,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uResolution: { value: new THREE.Vector2(width, height) },
          uColor: { value: hexToColor(def.defaultColor) },
          uAccent: { value: hexToColor(def.defaultAccent, '2E6BE6') },
          uPalette: { value: palette },
          uP0: { value: 100 },
          uP1: { value: 100 },
          uP2: { value: 100 },
          uP3: { value: 100 },
          uAngle: { value: 0 },
        },
      });

      if (this.mesh) this.bgScene.remove(this.mesh);
      this.mesh = new THREE.Mesh(this.geometry, this.material);
      this.bgScene.add(this.mesh);
      this.activeShaderId = def.id;
    }

    const params = background.params ?? {};
    const speed = Number(params.speed ?? 1);
    const nonSpeed = def.params.filter((p) => p.key !== 'speed' && p.key !== 'angle');

    this.material.uniforms.uTime.value = timeSec * speed;
    this.material.uniforms.uResolution.value.set(width, height);
    if (typeof params.color === 'string') this.material.uniforms.uColor.value.copy(hexToColor(params.color));
    if (typeof params.accent === 'string') this.material.uniforms.uAccent.value.copy(hexToColor(params.accent));
    if (background.palette && background.palette.length > 0) {
      const targetPalette = this.material.uniforms.uPalette.value as THREE.Color[];
      for (let i = 0; i < 5; i++) {
        const hex = background.palette[i] ?? background.palette[background.palette.length - 1] ?? '000102';
        targetPalette[i].copy(hexToColor(hex));
      }
    }
    this.material.uniforms.uP0.value = Number(params[nonSpeed[0]?.key] ?? nonSpeed[0]?.defaultValue ?? 100);
    this.material.uniforms.uP1.value = Number(params[nonSpeed[1]?.key] ?? nonSpeed[1]?.defaultValue ?? 100);
    this.material.uniforms.uP2.value = Number(params[nonSpeed[2]?.key] ?? nonSpeed[2]?.defaultValue ?? 100);
    this.material.uniforms.uP3.value = Number(params[nonSpeed[3]?.key] ?? nonSpeed[3]?.defaultValue ?? 100);
    const angleSpec = def.params.find((p) => p.key === 'angle');
    this.material.uniforms.uAngle.value = Number(params.angle ?? angleSpec?.defaultValue ?? 0);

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
    this.activeShaderId = null;
  }
}
