import * as THREE from 'three';
import { getBackgroundShader } from '@/engine/shaders/backgrounds';
import { FULLSCREEN_QUAD_VERTEX_SHADER } from '@/engine/shaders/backgrounds/types';
import type { CompBackground } from '@/model/project-document';

function setColorFromHex(target: THREE.Color, hex?: string, fallback = '000102'): THREE.Color {
  const clean = (hex ?? fallback).replace(/^#/, '');
  return target.set(`#${clean}`);
}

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
      renderer.setClearColor(setColorFromHex(this.clearColor, background.hex), 1);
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
        .map((h) => setColorFromHex(new THREE.Color(), h));
      while (palette.length < 5) palette.push(new THREE.Color(0x000102));

      this.material = new THREE.ShaderMaterial({
        vertexShader: FULLSCREEN_QUAD_VERTEX_SHADER,
        fragmentShader: def.fragmentShader,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uResolution: { value: new THREE.Vector2(width, height) },
          uColor: { value: setColorFromHex(new THREE.Color(), def.defaultColor) },
          uAccent: { value: setColorFromHex(new THREE.Color(), def.defaultAccent, '2E6BE6') },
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

    this.material.uniforms.uTime.value = timeSec * speed;
    this.material.uniforms.uResolution.value.set(width, height);
    setColorFromHex(
      this.material.uniforms.uColor.value as THREE.Color,
      typeof params.color === 'string' ? params.color : def.defaultColor,
    );
    setColorFromHex(
      this.material.uniforms.uAccent.value as THREE.Color,
      typeof params.accent === 'string' ? params.accent : def.defaultAccent,
      '2E6BE6',
    );
    const activePalette =
      background.palette && background.palette.length > 0
        ? background.palette
        : (def.defaultPalette ?? ['000102', '2E6BE6', '7C3AED', 'EC4899', '06B6D4']);
    const targetPalette = this.material.uniforms.uPalette.value as THREE.Color[];
    for (let i = 0; i < 5; i++) {
      const hex = activePalette[i] ?? activePalette[activePalette.length - 1] ?? '000102';
      setColorFromHex(targetPalette[i], hex);
    }

    let slot = 0;
    let angleDefault = 0;
    for (let i = 0; i < def.params.length; i++) {
      const p = def.params[i];
      if (p.key === 'speed') continue;
      if (p.key === 'angle') {
        angleDefault = Number(p.defaultValue ?? 0);
        continue;
      }
      if (slot < 4) {
        this.material.uniforms[`uP${slot}`].value = Number(params[p.key] ?? p.defaultValue ?? 100);
        slot++;
      }
    }
    while (slot < 4) {
      this.material.uniforms[`uP${slot}`].value = 100;
      slot++;
    }
    this.material.uniforms.uAngle.value = Number(params.angle ?? angleDefault);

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
