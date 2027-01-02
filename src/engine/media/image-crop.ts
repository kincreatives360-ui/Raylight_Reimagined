import type { ImageCropConfig, ImageFitMode } from '@/model/project-document';

const VALID_FIT_MODES = new Set<ImageFitMode>(['cover', 'contain', 'stretch', 'native']);

export const DEFAULT_IMAGE_CROP: ImageCropConfig = {
  enabled: false,
  x: 0,
  y: 0,
  width: 1,
  height: 1,
  fit: 'cover',
  focalX: 0.5,
  focalY: 0.5,
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

/**
 * Clamps and validates an `ImageCropConfig` so normalized source crop bounds remain
 * strictly within [0, 1] with non-zero width/height.
 */
export function normalizeImageCrop(raw?: Partial<ImageCropConfig> | null): ImageCropConfig {
  if (!raw) return { ...DEFAULT_IMAGE_CROP };
  const x = clamp(typeof raw.x === 'number' ? raw.x : 0, 0, 0.98);
  const y = clamp(typeof raw.y === 'number' ? raw.y : 0, 0, 0.98);
  const width = clamp(typeof raw.width === 'number' ? raw.width : 1 - x, 0.02, 1 - x);
  const height = clamp(typeof raw.height === 'number' ? raw.height : 1 - y, 0.02, 1 - y);
  const fit: ImageFitMode = VALID_FIT_MODES.has(raw.fit as ImageFitMode) ? (raw.fit as ImageFitMode) : 'cover';
  const focalX = clamp(typeof raw.focalX === 'number' ? raw.focalX : 0.5, 0, 1);
  const focalY = clamp(typeof raw.focalY === 'number' ? raw.focalY : 0.5, 0, 1);
  return {
    enabled: Boolean(raw.enabled),
    x,
    y,
    width,
    height,
    fit,
    focalX,
    focalY,
  };
}

export function coerceImageCrop(raw: unknown): ImageCropConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  return normalizeImageCrop(raw as Partial<ImageCropConfig>);
}

export interface MediaUvPlacement {
  /** Three.js UV bounds (u: 0..1 left-to-right, v: 0..1 bottom-to-top). */
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  /** Fraction of the layer quad occupied by the media (<= 1 for contain/native). */
  drawScaleX: number;
  drawScaleY: number;
  /** Normalized offset inside the layer frame in [-0.5, 0.5] (Three.js +X right, +Y up). */
  drawOffsetX: number;
  drawOffsetY: number;
}

/**
 * Pure non-destructive UV and placement solver for all 4 image fit modes (`cover`, `contain`,
 * `stretch`, `native`) combined with normalized source crop and focal point.
 */
export function computeMediaUvRect(
  frameW: number,
  frameH: number,
  sourceW: number,
  sourceH: number,
  cropInput?: Partial<ImageCropConfig> | null,
): MediaUvPlacement {
  const crop = normalizeImageCrop(cropInput);
  const safeFrameW = Math.max(1, frameW);
  const safeFrameH = Math.max(1, frameH);
  const safeSrcW = Math.max(1, sourceW);
  const safeSrcH = Math.max(1, sourceH);

  // Source sub-rectangle in normalized top-down image coordinates (0..1)
  const cx0 = crop.enabled ? crop.x : 0;
  const cy0 = crop.enabled ? crop.y : 0;
  const cw = crop.enabled ? crop.width : 1;
  const ch = crop.enabled ? crop.height : 1;

  const effW = Math.max(1, safeSrcW * cw);
  const effH = Math.max(1, safeSrcH * ch);
  const frameAspect = safeFrameW / safeFrameH;
  const srcAspect = effW / effH;

  let visU0 = cx0;
  let visU1 = cx0 + cw;
  let visTop0 = cy0;
  let visTop1 = cy0 + ch;
  let drawScaleX = 1;
  let drawScaleY = 1;
  let drawOffsetX = 0;
  let drawOffsetY = 0;

  if (crop.fit === 'stretch') {
    // Full cropped sub-rect stretches to fill the frame
  } else if (crop.fit === 'cover') {
    if (srcAspect > frameAspect + 1e-4) {
      const visibleFrac = frameAspect / srcAspect;
      const span = cw * visibleFrac;
      const maxStart = cx0 + cw - span;
      visU0 = clamp(cx0 + crop.focalX * cw - span * 0.5, cx0, maxStart);
      visU1 = visU0 + span;
    } else if (srcAspect < frameAspect - 1e-4) {
      const visibleFrac = srcAspect / frameAspect;
      const span = ch * visibleFrac;
      const maxStart = cy0 + ch - span;
      visTop0 = clamp(cy0 + crop.focalY * ch - span * 0.5, cy0, maxStart);
      visTop1 = visTop0 + span;
    }
  } else if (crop.fit === 'contain') {
    if (srcAspect > frameAspect + 1e-4) {
      drawScaleY = frameAspect / srcAspect;
      drawOffsetY = (0.5 - crop.focalY) * (1 - drawScaleY);
    } else if (srcAspect < frameAspect - 1e-4) {
      drawScaleX = srcAspect / frameAspect;
      drawOffsetX = (crop.focalX - 0.5) * (1 - drawScaleX);
    }
  } else if (crop.fit === 'native') {
    if (effW <= safeFrameW) {
      drawScaleX = effW / safeFrameW;
      drawOffsetX = (crop.focalX - 0.5) * (1 - drawScaleX);
    } else {
      const visibleFrac = safeFrameW / effW;
      const span = cw * visibleFrac;
      const maxStart = cx0 + cw - span;
      visU0 = clamp(cx0 + crop.focalX * cw - span * 0.5, cx0, maxStart);
      visU1 = visU0 + span;
    }
    if (effH <= safeFrameH) {
      drawScaleY = effH / safeFrameH;
      drawOffsetY = (0.5 - crop.focalY) * (1 - drawScaleY);
    } else {
      const visibleFrac = safeFrameH / effH;
      const span = ch * visibleFrac;
      const maxStart = cy0 + ch - span;
      visTop0 = clamp(cy0 + crop.focalY * ch - span * 0.5, cy0, maxStart);
      visTop1 = visTop0 + span;
    }
  }

  return {
    uMin: visU0,
    uMax: visU1,
    vMin: 1 - visTop1,
    vMax: 1 - visTop0,
    drawScaleX,
    drawScaleY,
    drawOffsetX,
    drawOffsetY,
  };
}

/**
 * Adapts an existing non-destructive crop when the user replaces a layer's image asset.
 * Preserves the exact normalized crop when aspect ratios are similar, and smoothly
 * re-centers/preserves cropped aspect ratio around the focal point when aspect ratios differ significantly.
 */
export function adaptCropForReplacedImage(
  prevCrop: ImageCropConfig | undefined,
  prevW: number,
  prevH: number,
  nextW: number,
  nextH: number,
): ImageCropConfig {
  const base = normalizeImageCrop(prevCrop);
  if (!base.enabled || prevW <= 0 || prevH <= 0 || nextW <= 0 || nextH <= 0) {
    return base;
  }

  const prevAspect = prevW / prevH;
  const nextAspect = nextW / nextH;
  const ratioDiff = Math.abs(prevAspect - nextAspect) / Math.max(prevAspect, nextAspect);
  if (ratioDiff <= 0.25) {
    return base;
  }

  // Keep the desired cropped visual aspect ratio centered on the existing crop's center
  const targetVisualAspect = (prevW * base.width) / Math.max(1, prevH * base.height);
  const centerX = base.x + base.width * 0.5;
  const centerY = base.y + base.height * 0.5;

  let nextCropW = base.width;
  let nextCropH = (nextW * nextCropW) / Math.max(1e-4, nextH * targetVisualAspect);
  if (nextCropH > 1) {
    nextCropH = 1;
    nextCropW = clamp((nextH * targetVisualAspect) / nextW, 0.05, 1);
  }
  const nextX = clamp(centerX - nextCropW * 0.5, 0, 1 - nextCropW);
  const nextY = clamp(centerY - nextCropH * 0.5, 0, 1 - nextCropH);

  return normalizeImageCrop({
    ...base,
    x: nextX,
    y: nextY,
    width: nextCropW,
    height: nextCropH,
  });
}

/**
 * Computes a centered crop rectangle matching a target aspect ratio (e.g. 16/9, 1, 4/3).
 */
export function computeAspectCropRect(
  sourceW: number,
  sourceH: number,
  targetAspect: number,
): Pick<ImageCropConfig, 'x' | 'y' | 'width' | 'height'> {
  const srcAspect = Math.max(1, sourceW) / Math.max(1, sourceH);
  if (srcAspect > targetAspect) {
    const width = clamp(targetAspect / srcAspect, 0.05, 1);
    return { x: (1 - width) * 0.5, y: 0, width, height: 1 };
  }
  const height = clamp(srcAspect / targetAspect, 0.05, 1);
  return { x: 0, y: (1 - height) * 0.5, width: 1, height };
}

export function hashImageCrop(crop?: ImageCropConfig): string {
  if (!crop) return 'default';
  return `${crop.enabled ? 1 : 0}:${crop.fit}:${crop.x.toFixed(4)},${crop.y.toFixed(4)},${crop.width.toFixed(4)},${crop.height.toFixed(4)}:${crop.focalX.toFixed(3)},${crop.focalY.toFixed(3)}`;
}
