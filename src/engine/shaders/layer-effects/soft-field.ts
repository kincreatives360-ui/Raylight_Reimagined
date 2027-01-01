import * as THREE from 'three';
import { normalizeBgHex } from '@/engine/shaders/backgrounds/types';
import { SDF_SOFT_FIELD_FRAG, SDF_SOFT_FIELD_VERT } from './shaders';

export function createSoftFieldMesh(opts: {
  w: number;
  h: number;
  cornerRadius: number;
  isEllipse: boolean;
  blur: number;
  spread: number;
  colorHex: string;
  opacity: number;
  isRing?: boolean;
  additive?: boolean;
  sweepAngle?: number;
  sweepStrength?: number;
}): THREE.Mesh {
  const blur = Math.max(2, opts.blur);
  const pad = blur * 2.6 + Math.max(0, opts.spread) * 2 + 12;
  const quadW = opts.w + pad * 2;
  const quadH = opts.h + pad * 2;

  const geom = new THREE.PlaneGeometry(quadW, quadH);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SDF_SOFT_FIELD_VERT,
    fragmentShader: SDF_SOFT_FIELD_FRAG,
    transparent: true,
    depthWrite: false,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uQuadSize: { value: new THREE.Vector2(quadW, quadH) },
      uHalfBox: {
        value: new THREE.Vector2(
          Math.max(2, opts.w * 0.5 + opts.spread),
          Math.max(2, opts.h * 0.5 + opts.spread),
        ),
      },
      uRadius: { value: Math.max(0, opts.cornerRadius + opts.spread * 0.5) },
      uBlur: { value: blur },
      uIsEllipse: { value: opts.isEllipse ? 1 : 0 },
      uIsRing: { value: opts.isRing ? 1 : 0 },
      uColor: { value: new THREE.Color(normalizeBgHex(opts.colorHex)) },
      uOpacity: { value: opts.opacity },
      uSweepAngle: { value: opts.sweepAngle ?? 0 },
      uSweepStrength: { value: opts.sweepStrength ?? 0 },
    },
  });
  mat.userData.nativeShaderKind = 'soft-field';

  return new THREE.Mesh(geom, mat);
}

