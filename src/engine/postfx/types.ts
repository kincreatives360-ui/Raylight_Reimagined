export interface DofRenderContext {
  cameraNear: number;
  cameraFar: number;
  focusDistPx: number;
  lensMm: number;
  sceneSizeCm: number;
  highlightsAbove: number;
  showGuide: boolean;
}

export interface EffectMaskRegion {
  mode: 1 | 2 | 3;
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
  feather: number;
  invert: boolean;
}
