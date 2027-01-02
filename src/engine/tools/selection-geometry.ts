import { round2 } from '@/lib/math-eval';
import type { LayerNode } from '@/model/project-document';

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type AlignAxis = 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom';
export type AlignTargetMode = 'selection' | 'key-object' | 'canvas';
export type DistributeAxis = 'horizontal' | 'vertical';
export type FlipAxis = 'horizontal' | 'vertical';

export interface LayerPositionPatch {
  id: string;
  x: number;
  y: number;
}

export interface LayerFlipPatch {
  id: string;
  x: number;
  y: number;
  tiltX: number;
  tiltY: number;
  rotation: number;
}

export interface SmartSelectionRun {
  axis: 'horizontal' | 'vertical';
  orderedIds: string[];
  averageGap: number;
  isUniform: boolean;
  gaps: Array<{
    afterId: string;
    beforeId: string;
    gap: number;
    midX: number;
    midY: number;
  }>;
}

export type MixedValue<T> = { mixed: true } | { mixed: false; value: T };

export function boundsCenter(b: Bounds): { x: number; y: number } {
  return { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
}

export function boundsWidth(b: Bounds): number {
  return b.right - b.left;
}

export function boundsHeight(b: Bounds): number {
  return b.bottom - b.top;
}

export function translateBounds(b: Bounds, dx: number, dy: number): Bounds {
  return {
    left: b.left + dx,
    right: b.right + dx,
    top: b.top + dy,
    bottom: b.bottom + dy,
  };
}

/**
 * Computes a layer's axis-aligned visual bounding box in its parent's coordinate space,
 * properly accounting for `scale` and 2D Z `rotation` (in degrees).
 */
export function getLayerVisualBounds(layer: LayerNode): Bounds {
  const t = layer.transform;
  const s = Math.max(0.001, (t.scale ?? 100) / 100);
  const w = Math.max(1, t.width * s);
  const h = Math.max(1, t.height * s);
  const rad = ((t.rotation ?? 0) * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const halfW = (w * absCos + h * absSin) / 2;
  const halfH = (w * absSin + h * absCos) / 2;
  return {
    left: t.x - halfW,
    right: t.x + halfW,
    top: t.y - halfH,
    bottom: t.y + halfH,
  };
}

export function unionBounds(boundsList: readonly Bounds[]): Bounds | null {
  if (boundsList.length === 0) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const b of boundsList) {
    if (b.left < left) left = b.left;
    if (b.top < top) top = b.top;
    if (b.right > right) right = b.right;
    if (b.bottom > bottom) bottom = b.bottom;
  }
  return { left, top, right, bottom };
}

export function filterEditableLayers(layers: readonly LayerNode[]): LayerNode[] {
  return layers.filter(
    (l) => l.visible && !l.locked && l.type !== 'effects' && l.type !== 'audio',
  );
}

/**
 * Computes aligned X/Y positions for editable layers using their visual (rotation-aware) bounds.
 * - 1 layer or `mode === 'canvas'`: aligns to comp bounds `[-compW/2, compW/2] × [-compH/2, compH/2]`.
 * - 2+ layers & `mode === 'selection'`: aligns to the union bounds of the selection.
 * - 2+ layers & `mode === 'key-object'`: aligns all other layers to the key object's bounds (key object stays fixed).
 */
export function computeAlignTransforms(
  layers: readonly LayerNode[],
  axis: AlignAxis,
  compSize: { width: number; height: number },
  mode: AlignTargetMode = 'selection',
  keyLayerId?: string | null,
): LayerPositionPatch[] {
  const editable = filterEditableLayers(layers);
  if (editable.length === 0) return [];

  const entries = editable.map((layer) => ({ layer, bounds: getLayerVisualBounds(layer) }));

  let reference: Bounds;
  if (editable.length === 1 || mode === 'canvas') {
    reference = {
      left: -compSize.width / 2,
      right: compSize.width / 2,
      top: -compSize.height / 2,
      bottom: compSize.height / 2,
    };
  } else if (mode === 'key-object') {
    const keyEntry = entries.find((e) => e.layer.id === keyLayerId) ?? entries[0];
    reference = keyEntry.bounds;
  } else {
    reference = unionBounds(entries.map((e) => e.bounds))!;
  }

  const refCenter = boundsCenter(reference);

  return entries.map(({ layer, bounds }) => {
    let dx = 0;
    let dy = 0;
    const center = boundsCenter(bounds);

    switch (axis) {
      case 'left':
        dx = reference.left - bounds.left;
        break;
      case 'center-h':
        dx = refCenter.x - center.x;
        break;
      case 'right':
        dx = reference.right - bounds.right;
        break;
      case 'top':
        dy = reference.top - bounds.top;
        break;
      case 'center-v':
        dy = refCenter.y - center.y;
        break;
      case 'bottom':
        dy = reference.bottom - bounds.bottom;
        break;
    }

    return {
      id: layer.id,
      x: round2(layer.transform.x + dx),
      y: round2(layer.transform.y + dy),
    };
  });
}

/**
 * Pure 1D edge-to-edge distribution helper.
 */
export function distributePositions(
  items: Array<{ id: string; start: number; size: number }>,
): Array<{ id: string; start: number }> {
  if (items.length < 3) return items.map(({ id, start }) => ({ id, start }));
  const sorted = [...items].sort((a, b) => a.start - b.start);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const span = last.start + last.size - first.start;
  const totalItemSize = sorted.reduce((sum, item) => sum + item.size, 0);
  const gap = (span - totalItemSize) / (sorted.length - 1);
  let cursor = first.start + first.size + gap;
  return [
    { id: first.id, start: first.start },
    ...sorted.slice(1, -1).map((item) => {
      const result = { id: item.id, start: round2(cursor) };
      cursor += item.size + gap;
      return result;
    }),
    { id: last.id, start: last.start },
  ];
}

/**
 * Distributes 3+ unlocked visible layers with equal edge-to-edge gaps along horizontal or vertical axis,
 * preserving each layer's rotated visual bounds.
 */
export function computeDistributeTransforms(
  layers: readonly LayerNode[],
  axis: DistributeAxis,
): LayerPositionPatch[] {
  const editable = filterEditableLayers(layers);
  if (editable.length < 3) return [];

  const entries = editable.map((layer) => ({ layer, bounds: getLayerVisualBounds(layer) }));
  const items = entries.map(({ layer, bounds }) => ({
    id: layer.id,
    start: axis === 'horizontal' ? bounds.left : bounds.top,
    size: axis === 'horizontal' ? boundsWidth(bounds) : boundsHeight(bounds),
  }));

  const distributed = distributePositions(items);
  const byId = new Map(distributed.map((d) => [d.id, d.start]));

  return entries.map(({ layer, bounds }) => {
    const nextStart = byId.get(layer.id) ?? (axis === 'horizontal' ? bounds.left : bounds.top);
    const dx = axis === 'horizontal' ? nextStart - bounds.left : 0;
    const dy = axis === 'vertical' ? nextStart - bounds.top : 0;
    return {
      id: layer.id,
      x: round2(layer.transform.x + dx),
      y: round2(layer.transform.y + dy),
    };
  });
}

/**
 * Reflects selected layer(s) horizontally or vertically:
 * - Single layer: flips orientation about its local center while preserving X/Y & dimensions.
 * - Multi-selection: mirrors each layer's position across the selection's centerline AND reflects its orientation.
 */
export function computeFlipTransforms(
  layers: readonly LayerNode[],
  axis: FlipAxis,
): LayerFlipPatch[] {
  const editable = filterEditableLayers(layers);
  if (editable.length === 0) return [];

  const entries = editable.map((layer) => ({ layer, bounds: getLayerVisualBounds(layer) }));
  const groupBounds = unionBounds(entries.map((e) => e.bounds))!;
  const center = boundsCenter(groupBounds);

  return entries.map(({ layer }) => {
    const t = layer.transform;
    const nextX =
      editable.length > 1 && axis === 'horizontal'
        ? round2(center.x - (t.x - center.x))
        : t.x;
    const nextY =
      editable.length > 1 && axis === 'vertical'
        ? round2(center.y - (t.y - center.y))
        : t.y;
    const nextTiltY = axis === 'horizontal' ? ((t.tiltY + 180) % 360) : t.tiltY;
    const nextTiltX = axis === 'vertical' ? ((t.tiltX + 180) % 360) : t.tiltX;
    const nextRotation = round2(-t.rotation);
    return {
      id: layer.id,
      x: nextX,
      y: nextY,
      tiltX: nextTiltX,
      tiltY: nextTiltY,
      rotation: Object.is(nextRotation, -0) ? 0 : nextRotation,
    };
  });
}

/**
 * Arrow-key nudge delta: 1 document unit normally, 10 with Shift.
 */
export function computeNudgeDelta(
  key: string,
  shiftKey: boolean,
): { dx: number; dy: number } | null {
  const step = shiftKey ? 10 : 1;
  switch (key) {
    case 'ArrowLeft':
      return { dx: -step, dy: 0 };
    case 'ArrowRight':
      return { dx: step, dy: 0 };
    case 'ArrowUp':
      return { dx: 0, dy: -step };
    case 'ArrowDown':
      return { dx: 0, dy: step };
    default:
      return null;
  }
}

/**
 * Detects whether 2+ editable layers form a coherent horizontal or vertical Smart Selection run.
 */
export function detectSmartSelection(layers: readonly LayerNode[]): SmartSelectionRun | null {
  const editable = filterEditableLayers(layers);
  if (editable.length < 2) return null;

  const entries = editable.map((layer) => ({ layer, bounds: getLayerVisualBounds(layer) }));
  const totalBounds = unionBounds(entries.map((e) => e.bounds))!;
  const spanX = boundsWidth(totalBounds);
  const spanY = boundsHeight(totalBounds);
  const axis: 'horizontal' | 'vertical' = spanX >= spanY ? 'horizontal' : 'vertical';

  const sorted = [...entries].sort((a, b) =>
    axis === 'horizontal'
      ? boundsCenter(a.bounds).x - boundsCenter(b.bounds).x
      : boundsCenter(a.bounds).y - boundsCenter(b.bounds).y,
  );

  const gaps: SmartSelectionRun['gaps'] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const gap =
      axis === 'horizontal'
        ? b.bounds.left - a.bounds.right
        : b.bounds.top - a.bounds.bottom;
    const midX =
      axis === 'horizontal'
        ? (a.bounds.right + b.bounds.left) / 2
        : (boundsCenter(a.bounds).x + boundsCenter(b.bounds).x) / 2;
    const midY =
      axis === 'vertical'
        ? (a.bounds.bottom + b.bounds.top) / 2
        : (boundsCenter(a.bounds).y + boundsCenter(b.bounds).y) / 2;
    gaps.push({
      afterId: a.layer.id,
      beforeId: b.layer.id,
      gap: round2(gap),
      midX: round2(midX),
      midY: round2(midY),
    });
  }

  const avg = round2(gaps.reduce((s, g) => s + g.gap, 0) / Math.max(1, gaps.length));
  const isUniform = gaps.every((g) => Math.abs(g.gap - avg) <= 1.5);

  return {
    axis,
    orderedIds: sorted.map((e) => e.layer.id),
    averageGap: avg,
    isUniform,
    gaps,
  };
}

/**
 * Computes new X/Y positions applying a uniform edge-to-edge `gap` across a Smart Selection run,
 * anchoring the first item in the run.
 */
export function computeSmartSelectionGapTransforms(
  layers: readonly LayerNode[],
  gap: number,
  axisOverride?: 'horizontal' | 'vertical',
): LayerPositionPatch[] {
  const run = detectSmartSelection(layers);
  if (!run) return [];
  const axis = axisOverride ?? run.axis;
  const byId = new Map(layers.map((l) => [l.id, l]));
  const ordered = run.orderedIds
    .map((id) => byId.get(id))
    .filter((l): l is LayerNode => Boolean(l));
  if (ordered.length < 2) return [];

  const firstBounds = getLayerVisualBounds(ordered[0]);
  let cursor = axis === 'horizontal' ? firstBounds.right : firstBounds.bottom;
  const out: LayerPositionPatch[] = [
    { id: ordered[0].id, x: ordered[0].transform.x, y: ordered[0].transform.y },
  ];

  for (let i = 1; i < ordered.length; i++) {
    const layer = ordered[i];
    const b = getLayerVisualBounds(layer);
    const targetStart = cursor + gap;
    const dx = axis === 'horizontal' ? targetStart - b.left : 0;
    const dy = axis === 'vertical' ? targetStart - b.top : 0;
    out.push({
      id: layer.id,
      x: round2(layer.transform.x + dx),
      y: round2(layer.transform.y + dy),
    });
    cursor = targetStart + (axis === 'horizontal' ? boundsWidth(b) : boundsHeight(b));
  }

  return out;
}

/**
 * Resolves a numeric property across multiple layers into either a shared number or `{ mixed: true }`.
 */
export function resolveMixedNumber(
  values: readonly number[],
  epsilon = 0.05,
): MixedValue<number> {
  if (values.length === 0) return { mixed: true };
  const first = values[0];
  for (let i = 1; i < values.length; i++) {
    if (Math.abs(values[i] - first) > epsilon) return { mixed: true };
  }
  return { mixed: false, value: first };
}

/**
 * Resolves a string/enum property across multiple layers into either a shared value or `{ mixed: true }`.
 */
export function resolveMixedString<T extends string>(values: readonly T[]): MixedValue<T> {
  if (values.length === 0) return { mixed: true };
  const first = values[0];
  for (let i = 1; i < values.length; i++) {
    if (values[i] !== first) return { mixed: true };
  }
  return { mixed: false, value: first };
}
