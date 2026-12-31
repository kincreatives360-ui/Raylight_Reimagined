import type { TypographyConfig } from '@/model/project-document';

/**
 * Applies Raylight's `Type settings` text transformations:
 * `Case` (Uppercase, Lowercase, Title case) and `List style` (Bulleted, Numbered).
 */
export function formatTypographyText(config: TypographyConfig): string {
  let text = config.text;

  if (config.textCase === 'Uppercase') {
    text = text.toUpperCase();
  } else if (config.textCase === 'Lowercase') {
    text = text.toLowerCase();
  } else if (config.textCase === 'Title case') {
    text = text.replace(/\b\w/g, (c) => c.toUpperCase());
  }

  if (config.listStyle === 'Bulleted list') {
    text = text
      .split('\n')
      .map((line) => (line.trim() ? `• ${line}` : line))
      .join('\n');
  } else if (config.listStyle === 'Numbered list') {
    let idx = 1;
    text = text
      .split('\n')
      .map((line) => (line.trim() ? `${idx++}. ${line}` : line))
      .join('\n');
  }

  return text;
}

const WEIGHT_MAP: Record<string, number> = {
  Thin: 100,
  ExtraLight: 200,
  Light: 300,
  Regular: 400,
  Medium: 500,
  SemiBold: 600,
  Bold: 700,
  ExtraBold: 800,
  Black: 900,
};

export function resolveFontWeight(weight: string): number {
  return WEIGHT_MAP[weight] ?? (Number(weight) || 500);
}

/**
 * Renders crisp high-DPI Canvas2D text matching Raylight's Typography inspector.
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

  const fontWeight = resolveFontWeight(config.weight);
  ctx.font = `${fontWeight} ${config.fontSize}px "${config.fontFamily}", "Manrope Variable", sans-serif`;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${config.letterSpacing}px`;
  }
  ctx.fillStyle = `#${colorHex.replace(/^#/, '')}`;
  ctx.textBaseline = 'middle';

  const align = config.alignH === 'justify' ? 'left' : config.alignH;
  ctx.textAlign = align;

  const formatted = formatTypographyText(config);
  const lines = formatted.split('\n');
  const linePx = config.fontSize * config.lineHeight;
  const totalHeight = lines.length * linePx + Math.max(0, lines.length - 1) * config.paragraphSpacing;

  let startY = h / 2 - totalHeight / 2 + linePx / 2;
  if (config.alignV === 'top') startY = linePx / 2;
  else if (config.alignV === 'bottom') startY = h - totalHeight + linePx / 2;

  const anchorX = align === 'center' ? w / 2 : align === 'right' ? w - 4 : 4;

  lines.forEach((rawLine, idx) => {
    const line = config.truncate && rawLine.length > 48 ? `${rawLine.slice(0, 45)}…` : rawLine;
    const y = startY + idx * (linePx + config.paragraphSpacing);
    ctx.fillText(line, anchorX, y);

    if (config.decoration !== 'none') {
      const metrics = ctx.measureText(line);
      const lineW = metrics.width;
      const startX =
        align === 'center' ? anchorX - lineW / 2 : align === 'right' ? anchorX - lineW : anchorX;
      const decoY = config.decoration === 'underline' ? y + config.fontSize * 0.42 : y;
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = Math.max(2, config.fontSize * 0.06);
      ctx.beginPath();
      ctx.moveTo(startX, decoY);
      ctx.lineTo(startX + lineW, decoY);
      ctx.stroke();
    }
  });

  return canvas;
}
