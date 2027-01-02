import { formatTypographyText, layoutText } from '@/engine/text/measure-text';
import { computeTextOnPathGlyphs } from '@/engine/text/text-on-path';
import {
  buildFontFeatureSettings,
  buildFontVariationSettings,
  resolveEffectiveFontWeight,
  resolveVariableAxis,
} from '@/engine/text/variable-fonts';
import type { TextPathBinding, TypographyConfig, VectorGeometry } from '@/model/project-document';

export { formatTypographyText };

function applyCanvasTypographyStyle(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  config: TypographyConfig,
  colorHex: string,
): number {
  const fontWeight = resolveEffectiveFontWeight(config);
  const slantDeg = resolveVariableAxis(config, 'slnt', 0);
  const widthScale = resolveVariableAxis(config, 'wdth', 100) / 100;
  const smallCaps = Boolean(config.openTypeFeatures?.smcp);

  const variationStr = buildFontVariationSettings(config);
  const featureStr = buildFontFeatureSettings(config);
  if (canvas.style) {
    canvas.style.fontVariationSettings = variationStr;
    canvas.style.fontFeatureSettings = featureStr;
  }

  const stylePrefix = slantDeg < -0.5 ? `oblique ${Math.abs(slantDeg)}deg ` : '';
  const variantPrefix = smallCaps ? 'small-caps ' : '';
  ctx.font = `${stylePrefix}${variantPrefix}${fontWeight} ${config.fontSize}px "${config.fontFamily}", "Manrope Variable", sans-serif`;

  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${config.letterSpacing}px`;
  }
  ctx.fillStyle = `#${colorHex.replace(/^#/, '')}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  return widthScale;
}

/**
 * Renders crisp high-DPI Canvas2D text matching Raylight's Typography inspector:
 * - True word wrapping (`Auto`, `Pretty`, `Balance`) and `resize` (`Auto`, `Auto height`, `Fixed`)
 * - True `justify` inter-word distribution
 * - Measured ellipsis `truncate`
 * - Variable font axes (`wght`, `wdth`, `slnt`, `opsz`) and OpenType features
 */
export function renderTextToCanvas(
  config: TypographyConfig,
  width: number,
  height: number,
  colorHex: string,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;

  const w = Math.max(32, Math.round(width));
  const h = Math.max(32, Math.round(height));
  // Adaptive high-DPI super-sampling (up to 4x, capped at 2048px) for crisp 3D zoom & tilt
  const dpr = Math.max(2, Math.min(4, Math.floor(2048 / Math.max(w, h))));
  const canvas = document.createElement('canvas');
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const widthScale = applyCanvasTypographyStyle(canvas, ctx, config, colorHex);
  const measure = (text: string) => ctx.measureText(text).width * widthScale;
  const layout = layoutText(config, w, h, measure);

  for (const line of layout.lines) {
    if (!line.text) continue;
    ctx.save();
    if (Math.abs(widthScale - 1) > 0.005) {
      ctx.translate(line.x, line.y);
      ctx.scale(widthScale, 1);
      if (line.isJustified) {
        for (const word of line.words) {
          ctx.fillText(word.text, (word.x - line.x) / widthScale, 0);
        }
      } else {
        ctx.fillText(line.text, 0, 0);
      }
    } else if (line.isJustified) {
      for (const word of line.words) {
        ctx.fillText(word.text, word.x, line.y);
      }
    } else {
      ctx.fillText(line.text, line.x, line.y);
    }
    ctx.restore();

    if (config.decoration !== 'none' && line.width > 0) {
      const decoY = config.decoration === 'underline' ? line.y + config.fontSize * 0.42 : line.y;
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = Math.max(2, config.fontSize * 0.06);
      ctx.beginPath();
      ctx.moveTo(line.x, decoY);
      ctx.lineTo(line.x + line.width, decoY);
      ctx.stroke();
    }
  }

  return canvas;
}

export interface RenderedPathTextResult {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  centerOffsetX: number;
  centerOffsetY: number;
}

/**
 * Renders glyphs rotated and positioned along a cubic Bézier `VectorGeometry` path onto
 * a high-DPI Canvas2D texture sized tightly to the path's glyph bounds.
 */
export function renderTextOnPathToCanvas(
  config: TypographyConfig,
  vectorGeom: VectorGeometry,
  binding: TextPathBinding,
  colorHex: string,
): RenderedPathTextResult | null {
  if (typeof document === 'undefined') return null;

  const probeCanvas = document.createElement('canvas');
  const probeCtx = probeCanvas.getContext('2d');
  if (!probeCtx) return null;
  const widthScale = applyCanvasTypographyStyle(probeCanvas, probeCtx, config, colorHex);
  const measureChar = (ch: string) => probeCtx.measureText(ch).width * widthScale;

  const pathLayout = computeTextOnPathGlyphs(config, vectorGeom, binding, measureChar);
  if (!pathLayout) return null;

  const w = Math.max(32, Math.round(pathLayout.bounds.width));
  const h = Math.max(32, Math.round(pathLayout.bounds.height));
  const dpr = Math.max(2, Math.min(4, Math.floor(2048 / Math.max(w, h))));
  const canvas = document.createElement('canvas');
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  applyCanvasTypographyStyle(canvas, ctx, config, colorHex);
  ctx.textAlign = 'center';

  const originX = pathLayout.bounds.minX;
  const originY = pathLayout.bounds.minY;

  for (const glyph of pathLayout.glyphs) {
    ctx.save();
    ctx.translate(glyph.x - originX, glyph.y - originY);
    ctx.rotate(glyph.angleRad);
    if (Math.abs(widthScale - 1) > 0.005) {
      ctx.scale(widthScale, 1);
    }
    ctx.fillText(glyph.char, 0, 0);
    ctx.restore();
  }

  return {
    canvas,
    width: w,
    height: h,
    centerOffsetX: pathLayout.bounds.centerX,
    centerOffsetY: pathLayout.bounds.centerY,
  };
}
