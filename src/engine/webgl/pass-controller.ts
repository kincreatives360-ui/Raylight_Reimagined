import * as THREE from 'three';

export type RenderPassName = 'beauty' | 'clay' | 'depth' | 'normal';

export const VALID_RENDER_PASSES: readonly RenderPassName[] = [
  'beauty',
  'clay',
  'depth',
  'normal',
] as const;

export interface PassController {
  applyPass: (scene: THREE.Scene, renderer: THREE.WebGLRenderer, pass: RenderPassName) => RenderPassName;
  restoreBeauty: (scene: THREE.Scene, renderer: THREE.WebGLRenderer) => void;
  setDepthRange: (near: number, far: number) => void;
  getPass: () => RenderPassName;
  dispose: () => void;
}

/**
 * Dual-Cinema anti-bleed render pass controller (`beauty | clay | depth | normal`)
 * supporting `InstancedMesh` and `SkinnedMesh` via Three.js shader chunks.
 */
export function createPassController(depthNear = 10, depthFar = 6000): PassController {
  const clayMat = new THREE.MeshStandardMaterial({
    color: 0xdcdfe5,
    roughness: 0.92,
    metalness: 0.0,
  });

  const depthMat = new THREE.ShaderMaterial({
    uniforms: {
      uDepthNear: { value: depthNear },
      uDepthFar: { value: depthFar },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying float vViewDepth;
      void main() {
        #include <begin_vertex>
        #include <skinbase_vertex>
        #include <skinning_vertex>
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        vViewDepth = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDepthNear;
      uniform float uDepthFar;
      varying float vViewDepth;
      void main() {
        float d = clamp((vViewDepth - uDepthNear) / max(0.05, uDepthFar - uDepthNear), 0.0, 1.0);
        gl_FragColor = vec4(vec3(1.0 - d), 1.0);
      }
    `,
  });

  const normalMat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vViewNormal;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        vec3 nLocal = objectNormal;
        #ifdef USE_INSTANCING
          nLocal = mat3(instanceMatrix) * nLocal;
        #endif
        vViewNormal = normalize(normalMatrix * nLocal);
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
        #endif
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vViewNormal;
      void main() {
        vec3 n = normalize(vViewNormal);
        gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
      }
    `,
  });

  let currentPass: RenderPassName = 'beauty';
  let savedToneMapping: THREE.ToneMapping | null = null;
  let savedExposure = 1.0;

  return {
    applyPass(scene, renderer, pass) {
      const next: RenderPassName = VALID_RENDER_PASSES.includes(pass) ? pass : 'beauty';
      if (savedToneMapping === null) {
        savedToneMapping = renderer.toneMapping;
        savedExposure = renderer.toneMappingExposure;
      }
      currentPass = next;

      if (next === 'clay') {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.0;
        scene.overrideMaterial = clayMat;
      } else if (next === 'depth') {
        renderer.toneMapping = THREE.NoToneMapping;
        scene.overrideMaterial = depthMat;
      } else if (next === 'normal') {
        renderer.toneMapping = THREE.NoToneMapping;
        scene.overrideMaterial = normalMat;
      } else {
        renderer.toneMapping = savedToneMapping;
        renderer.toneMappingExposure = savedExposure;
        scene.overrideMaterial = null;
      }
      return currentPass;
    },
    restoreBeauty(scene, renderer) {
      currentPass = 'beauty';
      scene.overrideMaterial = null;
      if (savedToneMapping !== null) {
        renderer.toneMapping = savedToneMapping;
        renderer.toneMappingExposure = savedExposure;
      }
    },
    setDepthRange(near, far) {
      const n = Math.max(0.05, near);
      const f = Math.max(n + 1, far);
      depthMat.uniforms.uDepthNear.value = n;
      depthMat.uniforms.uDepthFar.value = f;
    },
    getPass: () => currentPass,
    dispose() {
      clayMat.dispose();
      depthMat.dispose();
      normalMat.dispose();
    },
  };
}
