import * as THREE from 'three';
import { getBackgroundShader } from '@/engine/shaders/backgrounds';
import {
  FULLSCREEN_QUAD_VERTEX_SHADER,
  normalizeBgHex,
  resolveBgShaderUniforms,
} from '@/engine/shaders/backgrounds/types';
import type { CompBackground } from '@/model/project-document';

/**
 * Fullscreen orthographic background pass rendered behind the 3D Comp scene.
 * Supports solid Color, Image, or any of Raylight's 18 procedural WebGL shaders.
 */
export class BackgroundHost {
  private readonly bgScene = new THREE.Scene();
  private readonly bgCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new THREE.PlaneGeometry(2, 2);
  private readonly clearColor = new THREE.Color(0x000102);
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
      renderer.setClearColor(this.clearColor.set(normalizeBgHex(background.hex)), 1);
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

      if (this.mesh) this.bgScene.remove(this.mesh);
      this.mesh = new THREE.Mesh(this.geometry, this.material);
      this.bgScene.add(this.mesh);
      this.activeShaderId = def.id;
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
    this.geometry.dispose();
    this.material = null;
    this.mesh = null;
    this.activeShaderId = null;
  }
}
