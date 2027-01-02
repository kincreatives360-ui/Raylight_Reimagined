import {
  createFallbackMeasureFn,
  formatTypographyText,
  type TextMeasureFn,
} from '@/engine/text/measure-text';
import { resolveVariableAxis } from '@/engine/text/variable-fonts';
import type { Vec2 } from '@/engine/vector/vector-bounds';
import { sampleSubpathPolyline } from '@/engine/vector/vector-to-shape';
import type { TextPathBinding, TypographyConfig, VectorGeometry } from '@/model/project-document';

export interface PositionedPathGlyph {
  char: string;
  /** Position in path-local document coordinates (+X right, +Y down). */
  x: number;
  y: number;
  /** Tangent angle in radians in document coordinates (+X right, +Y down). */
  angleRad: number;
  advance: number;
}

export interface TextOnPathLayout {
  glyphs: PositionedPathGlyph[];
  pathLength: number;
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
    centerX: number;
    centerY: number;
  };
}

interface ArcTable {
  pts: Vec2[];
  cumLen: number[];
  totalLength: number;
  closed: boolean;
}

function buildArcTable(pts: Vec2[], closed: boolean): ArcTable | null {
  if (pts.length < 2) return null;
  const ring = closed ? [...pts, pts[0]] : pts;
  const cumLen: number[] = [0];
  let acc = 0;
  for (let i = 1; i < ring.length; i++) {
    acc += Math.hypot(ring[i].x - ring[i - 1].x, ring[i].y - ring[i - 1].y);
    cumLen.push(acc);
  }
  if (acc <= 1e-4) return null;
  return { pts: ring, cumLen, totalLength: acc, closed };
}

function sampleArcTableAt(
  table: ArcTable,
  rawDist: number,
): { x: number; y: number; tx: number; ty: number; angleRad: number } {
  const { pts, cumLen, totalLength, closed } = table;
  let dist = rawDist;
  if (closed) {
    dist = ((dist % totalLength) + totalLength) % totalLength;
  }

  // Extrapolate cleanly along start/end tangent when open path is exceeded
  if (!closed && dist <= 0) {
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    return {
      x: pts[0].x + tx * dist,
      y: pts[0].y + ty * dist,
      tx,
      ty,
      angleRad: Math.atan2(ty, tx),
    };
  }
  if (!closed && dist >= totalLength) {
    const n = pts.length;
    const dx = pts[n - 1].x - pts[n - 2].x;
    const dy = pts[n - 1].y - pts[n - 2].y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const extra = dist - totalLength;
    return {
      x: pts[n - 1].x + tx * extra,
      y: pts[n - 1].y + ty * extra,
      tx,
      ty,
      angleRad: Math.atan2(ty, tx),
    };
  }

  // Binary search segment containing dist
  let lo = 0;
  let hi = cumLen.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cumLen[mid] <= dist) lo = mid;
    else hi = mid - 1;
  }
  const segStart = cumLen[lo];
  const segEnd = cumLen[lo + 1];
  const segLen = Math.max(1e-5, segEnd - segStart);
  const t = Math.min(1, Math.max(0, (dist - segStart) / segLen));

  const a = pts[lo];
  const b = pts[lo + 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dLen = Math.hypot(dx, dy) || 1;
  const tx = dx / dLen;
  const ty = dy / dLen;

  return {
    x: a.x + dx * t,
    y: a.y + dy * t,
    tx,
    ty,
    angleRad: Math.atan2(ty, tx),
  };
}

/**
 * Computes arc-length parameterized glyph positions and tangent rotations along the
 * primary subpath of `vectorGeom`. Returns `null` if the path has fewer than 2 points.
 */
export function computeTextOnPathGlyphs(
  config: TypographyConfig,
  vectorGeom: VectorGeometry | null | undefined,
  binding: TextPathBinding,
  measureOverride?: TextMeasureFn,
): TextOnPathLayout | null {
  if (!vectorGeom || vectorGeom.subpaths.length === 0) return null;
  const subpath = vectorGeom.subpaths[0];
  if (subpath.points.length < 2) return null;

  const polyline = sampleSubpathPolyline(subpath, 36);
  const table = buildArcTable(polyline, subpath.closed);
  if (!table) return null;

  const flatText = formatTypographyText(config).replace(/\s*\n+\s*/g, ' ');
  const chars = Array.from(flatText);
  if (chars.length === 0) {
    return {
      glyphs: [],
      pathLength: table.totalLength,
      bounds: { minX: 0, minY: 0, maxX: 32, maxY: 32, width: 32, height: 32, centerX: 0, centerY: 0 },
    };
  }

  const widthScale = resolveVariableAxis(config, 'wdth', 100) / 100;
  const measure = measureOverride ?? createFallbackMeasureFn(config.fontSize, 0, widthScale);
  const advances = chars.map((ch) => Math.max(1, measure(ch)) + config.letterSpacing);
  const totalTextLen = advances.reduce((sum, a) => sum + a, 0) - config.letterSpacing;

  const alignBase =
    binding.align === 'center'
      ? (table.totalLength - totalTextLen) * 0.5
      : binding.align === 'end'
        ? table.totalLength - totalTextLen
        : 0;
  const startDist = alignBase + binding.startOffset * table.totalLength;
  const baselineOffset = binding.baselineOffset ?? 0;
  const rtl = binding.side === 'right-to-left';

  const glyphs: PositionedPathGlyph[] = [];
  let cursor = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const adv = advances[i];
    const midCursor = startDist + cursor + (adv - config.letterSpacing) * 0.5;
    const sampleDist = rtl ? table.totalLength - midCursor : midCursor;
    const sample = sampleArcTableAt(table, sampleDist);

    // Outward/upward normal perpendicular to tangent in document Y-down coords
    const nx = rtl ? -sample.ty : sample.ty;
    const ny = rtl ? sample.tx : -sample.tx;
    const gx = sample.x + nx * baselineOffset;
    const gy = sample.y + ny * baselineOffset;
    const angleRad = rtl ? sample.angleRad + Math.PI : sample.angleRad;

    glyphs.push({ char: ch, x: gx, y: gy, angleRad, advance: adv });

    if (gx < minX) minX = gx;
    if (gx > maxX) maxX = gx;
    if (gy < minY) minY = gy;
    if (gy > maxY) maxY = gy;

    cursor += adv;
  }

  const pad = Math.max(24, config.fontSize * 1.15);
  minX -= pad;
  minY -= pad;
  maxX += pad;
  maxY += pad;

  const width = Math.max(32, Math.ceil(maxX - minX));
  const height = Math.max(32, Math.ceil(maxY - minY));

  return {
    glyphs,
    pathLength: table.totalLength,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width,
      height,
      centerX: (minX + maxX) * 0.5,
      centerY: (minY + maxY) * 0.5,
    },
  };
}
