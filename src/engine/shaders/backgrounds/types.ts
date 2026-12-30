import type { BackgroundShaderId } from '@/model/project-document';

export interface ShaderParamSpec {
  key: string;
  label: string;
  unit: string;
  defaultValue: number;
  min: number;
  max: number;
  step?: number;
}

export interface BackgroundShaderDefinition {
  id: BackgroundShaderId;
  defaultColor?: string;
  defaultAccent?: string;
  defaultPalette?: string[];
  looks?: string[];
  defaultLook?: string;
  params: ShaderParamSpec[];
  fragmentShader: string;
}

/** Shared fullscreen quad vertex shader for all 18 Raylight background shaders. */
export const FULLSCREEN_QUAD_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;
