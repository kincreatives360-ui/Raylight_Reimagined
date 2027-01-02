import { normalizeHex } from '@/lib/color-utils';
import { createId } from '@/model/factories';
import type {
  BlendMode,
  FillPaint,
  GradientKind,
  GradientStop,
  GradientTransform,
  LayerNode,
  StrokeCap,
  StrokePaint,
  StrokeSides,
} from '@/model/project-document';

const VALID_BLEND_MODES = new Set<BlendMode>([
  'Normal',
  'Darken',
  'Multiply',
  'Lighten',
  'Screen',
  'Add',
  'Difference',
]);

const VALID_GRADIENT_KINDS = new Set<GradientKind>([
  'linear-gradient',
  'radial-gradient',
  'angular-gradient',
  'diamond-gradient',
]);

const VALID_CAPS = new Set<StrokeCap>(['butt', 'round', 'square']);

export const DEFAULT_GRADIENT_TRANSFORM: GradientTransform = {
  x: 0.5,
  y: 0.5,
  rotation: 0,
  scaleX: 1,
  scaleY: 1,
};

export const DEFAULT_STROKE_SIDES: StrokeSides = {
  top: true,
  right: true,
  bottom: true,
  left: true,
};

export function createDefaultGradientStops(startHex = '3B82F6', endHex = 'A855F7'): GradientStop[] {
  return [
    { id: createId('gst'), position: 0, color: normalizeHex(startHex) ?? '3B82F6', opacity: 100 },
    { id: createId('gst'), position: 1, color: normalizeHex(endHex) ?? 'A855F7', opacity: 100 },
  ];
}

export function createSolidFillPaint(color = 'D9D9D9', opacity = 100, enabled = true): FillPaint {
  return {
    id: createId('fill'),
    type: 'solid',
    enabled,
    color: normalizeHex(color) ?? 'D9D9D9',
    opacity: clampPct(opacity),
    blendMode: 'Normal',
  };
}

export function createGradientFillPaint(
  kind: GradientKind = 'linear-gradient',
  startHex = '3B82F6',
  endHex = 'A855F7',
): FillPaint {
  return {
    id: createId('fill'),
    type: kind,
    enabled: true,
    opacity: 100,
    blendMode: 'Normal',
    stops: createDefaultGradientStops(startHex, endHex),
    transform: { ...DEFAULT_GRADIENT_TRANSFORM },
  };
}

export function createStrokePaint(overrides?: Partial<StrokePaint>): StrokePaint {
  return {
    id: createId('strk'),
    enabled: true,
    type: 'solid',
    color: 'FFFFFF',
    opacity: 100,
    alignment: 'Inside',
    width: 2,
    style: 'Solid',
    cap: 'round',
    join: 'Round',
    dash: [],
    miterLimit: 4,
    sides: { ...DEFAULT_STROKE_SIDES },
    ...overrides,
  };
}

function clampPct(v: number): number {
  if (!Number.isFinite(v)) return 100;
  return Math.min(100, Math.max(0, v));
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

/**
 * Returns stops sorted ascending by position with positions clamped to [0, 1] and valid hex/opacity.
 */
export function sortAndClampStops(stops: readonly GradientStop[]): GradientStop[] {
  if (stops.length === 0) {
    return [
      { id: 'gst_0', position: 0, color: '3B82F6', opacity: 100 },
      { id: 'gst_1', position: 1, color: 'A855F7', opacity: 100 },
    ];
  }
  return [...stops]
    .map((s, idx) => ({
      id: s.id || `gst_${idx}`,
      position: clamp01(s.position),
      color: normalizeHex(s.color) ?? 'FFFFFF',
      opacity: clampPct(s.opacity),
    }))
    .sort((a, b) => a.position - b.position);
}

/**
 * Resolves the canonical ordered fill paint stack for a layer, falling back transparently
 * to the legacy scalar `layer.fill` when `layer.fills` is absent.
 */
export function resolveLayerFills(layer: Pick<LayerNode, 'id' | 'fill' | 'fills'>): FillPaint[] {
  if (Array.isArray(layer.fills)) return layer.fills;
  if (!layer.fill) return [];
  return [
    {
      id: `${layer.id}_fill_0`,
      type: 'solid',
      enabled: Boolean(layer.fill.enabled),
      color: normalizeHex(layer.fill.color) ?? 'D9D9D9',
      opacity: clampPct(layer.fill.opacity),
      blendMode: 'Normal',
    },
  ];
}

/**
 * Resolves the canonical ordered stroke paint stack for a layer, falling back transparently
 * to the legacy scalar `layer.stroke` when `layer.strokes` is absent.
 */
export function resolveLayerStrokes(layer: Pick<LayerNode, 'id' | 'stroke' | 'strokes'>): StrokePaint[] {
  if (Array.isArray(layer.strokes)) return layer.strokes;
  const s = layer.stroke;
  if (!s) return [];
  return [
    {
      id: `${layer.id}_stroke_0`,
      enabled: Boolean(s.enabled),
      type: 'solid',
      color: normalizeHex(s.color) ?? 'D9D9D9',
      opacity: clampPct(s.opacity),
      alignment: s.alignment,
      width: Math.max(0, s.width),
      style: s.style,
      cap: s.cap ?? (s.join === 'Round' ? 'round' : 'butt'),
      join: s.join,
      dash: Array.isArray(s.dash) ? s.dash.filter((d) => Number.isFinite(d) && d > 0) : [],
      miterLimit: typeof s.miterLimit === 'number' && Number.isFinite(s.miterLimit) ? Math.max(1, s.miterLimit) : 4,
      sides: s.sides ? { ...s.sides } : { ...DEFAULT_STROKE_SIDES },
    },
  ];
}

/**
 * Ensures `layer.fills` is initialized from legacy `layer.fill` before multi-fill edits.
 */
export function ensureLayerFills(layer: LayerNode): FillPaint[] {
  if (!Array.isArray(layer.fills)) {
    layer.fills = resolveLayerFills(layer);
  }
  return layer.fills;
}

/**
 * Sets the topmost enabled solid fill color on a layer (initializing `layer.fills` if needed)
 * and keeps legacy `layer.fill` synchronized.
 */
export function setTopSolidFillColor(layer: LayerNode, rawHex: string): void {
  const hex = normalizeHex(rawHex);
  if (!hex) return;
  const fills = ensureLayerFills(layer);
  for (let i = fills.length - 1; i >= 0; i--) {
    const f = fills[i];
    if (f.enabled && f.type === 'solid') {
      f.color = hex;
      syncLegacyFill(layer);
      return;
    }
  }
  fills.push(createSolidFillPaint(hex, 100, true));
  syncLegacyFill(layer);
}

/**
 * Ensures `layer.strokes` is initialized from legacy `layer.stroke` before multi-stroke edits.
 */
export function ensureLayerStrokes(layer: LayerNode): StrokePaint[] {
  if (!Array.isArray(layer.strokes)) {
    layer.strokes = resolveLayerStrokes(layer);
  }
  return layer.strokes;
}

/**
 * Keeps legacy `layer.fill` synchronized with the topmost enabled fill paint
 * (stack order is bottom-to-top, so the last enabled paint is visually topmost).
 */
export function syncLegacyFill(layer: LayerNode): void {
  if (!Array.isArray(layer.fills)) return;
  let primary: FillPaint | undefined;
  for (let i = layer.fills.length - 1; i >= 0; i--) {
    if (layer.fills[i].enabled) {
      primary = layer.fills[i];
      break;
    }
  }
  if (!primary) primary = layer.fills[layer.fills.length - 1];
  if (!primary) {
    layer.fill.enabled = false;
    return;
  }
  layer.fill.enabled = primary.enabled;
  layer.fill.opacity = primary.opacity;
  if (primary.type === 'solid') {
    layer.fill.color = primary.color;
  } else if (primary.type !== 'image' && primary.stops.length > 0) {
    layer.fill.color = primary.stops[0].color;
  }
}

/**
 * Keeps legacy `layer.stroke` synchronized with the topmost enabled stroke paint.
 */
export function syncLegacyStroke(layer: LayerNode): void {
  if (!Array.isArray(layer.strokes)) return;
  let primary: StrokePaint | undefined;
  for (let i = layer.strokes.length - 1; i >= 0; i--) {
    if (layer.strokes[i].enabled) {
      primary = layer.strokes[i];
      break;
    }
  }
  if (!primary) primary = layer.strokes[layer.strokes.length - 1];
  if (!primary) {
    layer.stroke.enabled = false;
    return;
  }
  layer.stroke.enabled = primary.enabled;
  layer.stroke.color = primary.color;
  layer.stroke.opacity = primary.opacity;
  layer.stroke.alignment = primary.alignment;
  layer.stroke.width = primary.width;
  layer.stroke.style = primary.style;
  layer.stroke.join = primary.join;
  layer.stroke.cap = primary.cap;
  layer.stroke.dash = [...primary.dash];
  layer.stroke.miterLimit = primary.miterLimit;
  layer.stroke.sides = primary.sides ? { ...primary.sides } : undefined;
}

function coerceGradientTransform(raw: unknown): GradientTransform {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_GRADIENT_TRANSFORM };
  const obj = raw as Record<string, unknown>;
  const num = (k: string, fb: number) =>
    typeof obj[k] === 'number' && Number.isFinite(obj[k]) ? (obj[k] as number) : fb;
  return {
    x: num('x', 0.5),
    y: num('y', 0.5),
    rotation: num('rotation', 0),
    scaleX: Math.max(0.05, num('scaleX', 1)),
    scaleY: Math.max(0.05, num('scaleY', 1)),
  };
}

function coerceStops(raw: unknown, idPrefix: string): GradientStop[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [
      { id: `${idPrefix}_st_0`, position: 0, color: '3B82F6', opacity: 100 },
      { id: `${idPrefix}_st_1`, position: 1, color: 'A855F7', opacity: 100 },
    ];
  }
  const parsed: GradientStop[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    parsed.push({
      id: typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : `${idPrefix}_st_${i}`,
      position: clamp01(typeof obj.position === 'number' ? obj.position : i / Math.max(1, raw.length - 1)),
      color: normalizeHex(typeof obj.color === 'string' ? obj.color : 'FFFFFF') ?? 'FFFFFF',
      opacity: clampPct(typeof obj.opacity === 'number' ? obj.opacity : 100),
    });
  }
  return sortAndClampStops(parsed);
}

export function coerceFillPaints(raw: unknown, idPrefix = 'fill'): FillPaint[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: FillPaint[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : `${idPrefix}_${i}`;
    const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : true;
    const opacity = clampPct(typeof obj.opacity === 'number' ? obj.opacity : 100);
    const blendMode: BlendMode = VALID_BLEND_MODES.has(obj.blendMode as BlendMode)
      ? (obj.blendMode as BlendMode)
      : 'Normal';

    if (VALID_GRADIENT_KINDS.has(obj.type as GradientKind)) {
      out.push({
        id,
        type: obj.type as GradientKind,
        enabled,
        opacity,
        blendMode,
        stops: coerceStops(obj.stops, id),
        transform: coerceGradientTransform(obj.transform),
      });
    } else if (obj.type === 'image') {
      const fit = obj.fit === 'contain' || obj.fit === 'tile' ? obj.fit : 'cover';
      out.push({
        id,
        type: 'image',
        enabled,
        opacity,
        blendMode,
        assetId: typeof obj.assetId === 'string' ? obj.assetId : '',
        fit,
      });
    } else {
      out.push({
        id,
        type: 'solid',
        enabled,
        color: normalizeHex(typeof obj.color === 'string' ? obj.color : 'D9D9D9') ?? 'D9D9D9',
        opacity,
        blendMode,
      });
    }
  }
  return out;
}

export function coerceStrokePaints(raw: unknown, idPrefix = 'strk'): StrokePaint[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: StrokePaint[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : `${idPrefix}_${i}`;
    const type: StrokePaint['type'] = VALID_GRADIENT_KINDS.has(obj.type as GradientKind)
      ? (obj.type as GradientKind)
      : 'solid';
    const alignment: StrokePaint['alignment'] =
      obj.alignment === 'Center' || obj.alignment === 'Outside' ? obj.alignment : 'Inside';
    const style: StrokePaint['style'] = obj.style === 'Dashed' ? 'Dashed' : 'Solid';
    const cap: StrokeCap = VALID_CAPS.has(obj.cap as StrokeCap) ? (obj.cap as StrokeCap) : 'round';
    const join: StrokePaint['join'] =
      obj.join === 'Miter' || obj.join === 'Bevel' ? obj.join : 'Round';
    const dash = Array.isArray(obj.dash)
      ? obj.dash.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
      : [];
    const rawSides = obj.sides as Partial<StrokeSides> | undefined;
    const sides: StrokeSides | undefined =
      rawSides && typeof rawSides === 'object'
        ? {
            top: rawSides.top !== false,
            right: rawSides.right !== false,
            bottom: rawSides.bottom !== false,
            left: rawSides.left !== false,
          }
        : undefined;

    out.push({
      id,
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
      type,
      color: normalizeHex(typeof obj.color === 'string' ? obj.color : 'FFFFFF') ?? 'FFFFFF',
      opacity: clampPct(typeof obj.opacity === 'number' ? obj.opacity : 100),
      stops: type !== 'solid' ? coerceStops(obj.stops, id) : undefined,
      transform: type !== 'solid' ? coerceGradientTransform(obj.transform) : undefined,
      alignment,
      width: Math.max(0, typeof obj.width === 'number' && Number.isFinite(obj.width) ? obj.width : 1),
      style,
      cap,
      join,
      dash,
      miterLimit: Math.max(
        1,
        typeof obj.miterLimit === 'number' && Number.isFinite(obj.miterLimit) ? obj.miterLimit : 4,
      ),
      sides,
    });
  }
  return out;
}

/**
 * Deterministic paint stack hash for SceneGraphBuilder cache invalidation.
 */
export function hashLayerPaints(layer: Pick<LayerNode, 'fill' | 'fills' | 'stroke' | 'strokes'>): string {
  const f = layer.fills ? JSON.stringify(layer.fills) : `${layer.fill.enabled ? 1 : 0}:${layer.fill.color}:${layer.fill.opacity}`;
  const s = layer.strokes ? JSON.stringify(layer.strokes) : `${layer.stroke.enabled ? 1 : 0}:${layer.stroke.color}:${layer.stroke.width}:${layer.stroke.style}:${layer.stroke.alignment}:${layer.stroke.join}:${layer.stroke.cap ?? ''}:${(layer.stroke.dash ?? []).join(',')}`;
  return `${f}|${s}`;
}

/**
 * Formats a FillPaint into a CSS `background` preview string for inspector swatches.
 */
export function fillPaintToCssPreview(paint: FillPaint): string {
  if (paint.type === 'solid') return `#${normalizeHex(paint.color) ?? 'D9D9D9'}`;
  if (paint.type === 'image') return 'repeating-conic-gradient(#444 0% 25%, #222 0% 50%) 50% / 8px 8px';
  const stops = sortAndClampStops(paint.stops)
    .map((s) => {
      const hex = normalizeHex(s.color) ?? 'FFFFFF';
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      const a = Math.round(s.opacity) / 100;
      return `rgba(${r},${g},${b},${a}) ${Math.round(s.position * 100)}%`;
    })
    .join(', ');
  if (paint.type === 'radial-gradient' || paint.type === 'diamond-gradient') {
    return `radial-gradient(circle, ${stops})`;
  }
  if (paint.type === 'angular-gradient') {
    return `conic-gradient(from ${Math.round(paint.transform.rotation)}deg, ${stops})`;
  }
  return `linear-gradient(${Math.round(paint.transform.rotation + 90)}deg, ${stops})`;
}
