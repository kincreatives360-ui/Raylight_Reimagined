import type { Material } from 'three';

/** Preserve render state when replacing a shared shader with a node material. */
export function copyNativeMaterialState(source: Material, target: Material, alphaTest: number): void {
  target.transparent = source.transparent;
  target.depthWrite = source.depthWrite;
  target.depthTest = source.depthTest;
  target.side = source.side;
  target.blending = source.blending;
  target.blendEquation = source.blendEquation;
  target.blendSrc = source.blendSrc;
  target.blendDst = source.blendDst;
  target.blendEquationAlpha = source.blendEquationAlpha;
  target.blendSrcAlpha = source.blendSrcAlpha;
  target.blendDstAlpha = source.blendDstAlpha;
  target.premultipliedAlpha = source.premultipliedAlpha;
  target.alphaTest = alphaTest;
}
