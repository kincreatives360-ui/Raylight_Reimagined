import * as THREE from 'three';
import { applyPerLayerEffects } from '@/engine/shaders/layer-effects/LayerEffectsApplier';
import { renderTextToCanvas } from '@/engine/text/TextLayoutEngine';
import { applyBlendMode } from '@/engine/webgl/BlendModes';
import type { LayerNode } from '@/model/project-document';

const CRISP_TEXT_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * GPU fwidth()-sharpened anti-aliased glyph shader for crisp infinite-zoom 3D typography
 * without bilinear smear under steep camera tilt or zoom.
 */
const CRISP_TEXT_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap;
uniform float uOpacity;
void main() {
  vec4 tex = texture2D(tMap, vUv);
  float w = max(0.02, fwidth(tex.a) * 0.75);
  float sharpA = smoothstep(0.5 - w, 0.5 + w, tex.a);
  float a = mix(tex.a, sharpA, 0.55) * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(tex.rgb, a);
}
`;

const SHIMMER_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tMap;
uniform float uPhase;
uniform float uIntensity;
void main() {
  float glyphAlpha = texture2D(tMap, vUv).a;
  float sweepX = mix(-0.18, 1.18, uPhase);
  float diagonalX = vUv.x + (vUv.y - 0.5) * 0.38;
  float spread = mix(0.16, 0.32, clamp((uIntensity - 1.0) * 0.5, 0.0, 1.0));
  float band = 1.0 - smoothstep(0.035, spread, abs(diagonalX - sweepX));
  float alpha = glyphAlpha * band * min(1.0, uIntensity * 0.9);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(vec3(1.0), alpha);
}
`;

export function createTextActor(layer: LayerNode, useLitMaterial = true, timeSec = 0): THREE.Group {
  const group = new THREE.Group();
  group.name = layer.id;
  group.userData.layerId = layer.id;

  const typo = layer.typography;
  if (!typo) return group;

  const w = Math.max(32, layer.transform.width);
  const h = Math.max(32, layer.transform.height);
  const depth = Math.max(0, layer.transform.depth);
  const canvas = renderTextToCanvas(typo, w, h, layer.fill.color);

  const texture = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 8;
    texture.userData.ownedByScene = true;
    texture.needsUpdate = true;
  }

  const geom = depth > 0.5 ? new THREE.BoxGeometry(w, h, depth) : new THREE.PlaneGeometry(w, h);
  const mat =
    useLitMaterial || depth > 0.5
      ? new THREE.MeshStandardMaterial({
          map: texture ?? null,
          color: texture ? new THREE.Color('#ffffff') : new THREE.Color(`#${layer.fill.color.replace(/^#/, '')}`),
          transparent: true,
          opacity: layer.opacity / 100,
          roughness: 0.4,
          metalness: 0.05,
          side: THREE.DoubleSide,
        })
      : texture
        ? new THREE.ShaderMaterial({
            vertexShader: CRISP_TEXT_VERT,
            fragmentShader: CRISP_TEXT_FRAG,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: {
              tMap: { value: texture },
              uOpacity: { value: layer.opacity / 100 },
            },
          })
        : new THREE.MeshBasicMaterial({
            color: new THREE.Color(`#${layer.fill.color.replace(/^#/, '')}`),
            transparent: true,
            opacity: layer.opacity / 100,
            side: THREE.DoubleSide,
          });

  applyBlendMode(mat, layer.blendMode);
  if (mat instanceof THREE.ShaderMaterial) mat.userData.nativeShaderKind = 'text';

  const mesh = new THREE.Mesh(geom, mat);
  mesh.userData.layerId = layer.id;
  group.add(mesh);

  if (texture && layer.textShimmer) {
    const shimmerMaterial = new THREE.ShaderMaterial({
      vertexShader: CRISP_TEXT_VERT,
      fragmentShader: SHIMMER_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        tMap: { value: texture },
        uPhase: { value: layer.textShimmer.phase },
        uIntensity: { value: layer.textShimmer.intensity },
      },
    });
    const shimmer = new THREE.Mesh(new THREE.PlaneGeometry(w, h), shimmerMaterial);
    shimmerMaterial.userData.nativeShaderKind = 'text-shimmer';
    shimmer.name = `${layer.id}-text-shimmer`;
    shimmer.position.z = depth > 0.5 ? depth / 2 + 0.02 : 0.02;
    shimmer.renderOrder = mesh.renderOrder + 1;
    shimmer.userData.layerId = layer.id;
    shimmer.userData.isTextShimmer = true;
    group.add(shimmer);
  }

  applyPerLayerEffects(group, mesh, layer, {
    width: w,
    height: h,
    texture: texture ?? null,
    fillHex: layer.fill.color,
    timeSec,
  });
  return group;
}
