import type {
  LayerNode,
  VectorGeometry,
  VectorHandleOffset,
  VectorPathPoint,
  VectorPointKind,
  VectorSubpath,
} from '@/model/project-document';

const VALID_KINDS = new Set<VectorPointKind>(['corner', 'smooth', 'symmetric']);

function finiteNum(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function coerceHandle(raw: unknown): VectorHandleOffset | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const x = finiteNum(obj.x, Number.NaN);
  const y = finiteNum(obj.y, Number.NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  if (Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6) return undefined;
  return { x, y };
}

/**
 * Converts a legacy v2 `vectorPoints` / `vectorClosed` array into canonical `VectorGeometry`
 * with deterministic, stable IDs so repeated calls or migrations never generate random IDs.
 */
export function normalizeLegacyVectorPoints(
  points: ReadonlyArray<{ x: number; y: number }>,
  closed = true,
  idPrefix = 'vp',
): VectorGeometry {
  const pathPoints: VectorPathPoint[] = points.map((pt, idx) => ({
    id: `${idPrefix}_pt_${idx}`,
    x: finiteNum(pt.x, 0),
    y: finiteNum(pt.y, 0),
    kind: 'corner',
  }));
  return {
    version: 1,
    fillRule: 'nonzero',
    subpaths: pathPoints.length > 0
      ? [{ id: `${idPrefix}_sub_0`, closed: Boolean(closed), points: pathPoints }]
      : [],
  };
}

/**
 * Defensively validates and coerces an untrusted/persisted `VectorGeometry` object.
 * Generates deterministic fallback IDs only when missing (never random per render).
 */
export function coerceVectorGeometry(raw: unknown, idPrefix = 'vp'): VectorGeometry | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.subpaths)) return undefined;

  const subpaths: VectorSubpath[] = [];
  for (let si = 0; si < obj.subpaths.length; si++) {
    const rawSub = obj.subpaths[si];
    if (!rawSub || typeof rawSub !== 'object') continue;
    const subObj = rawSub as Record<string, unknown>;
    if (!Array.isArray(subObj.points)) continue;

    const points: VectorPathPoint[] = [];
    for (let pi = 0; pi < subObj.points.length; pi++) {
      const rawPt = subObj.points[pi];
      if (!rawPt || typeof rawPt !== 'object') continue;
      const ptObj = rawPt as Record<string, unknown>;
      const kind: VectorPointKind = VALID_KINDS.has(ptObj.kind as VectorPointKind)
        ? (ptObj.kind as VectorPointKind)
        : 'corner';
      const handleIn = coerceHandle(ptObj.handleIn);
      const handleOut = coerceHandle(ptObj.handleOut);
      const point: VectorPathPoint = {
        id:
          typeof ptObj.id === 'string' && ptObj.id.length > 0
            ? ptObj.id
            : `${idPrefix}_s${si}_p${pi}`,
        x: finiteNum(ptObj.x, 0),
        y: finiteNum(ptObj.y, 0),
        kind,
      };
      if (handleIn) point.handleIn = handleIn;
      if (handleOut) point.handleOut = handleOut;
      points.push(point);
    }

    if (points.length > 0) {
      subpaths.push({
        id:
          typeof subObj.id === 'string' && subObj.id.length > 0
            ? subObj.id
            : `${idPrefix}_sub_${si}`,
        closed: Boolean(subObj.closed),
        points,
      });
    }
  }

  return {
    version: 1,
    fillRule: obj.fillRule === 'evenodd' ? 'evenodd' : 'nonzero',
    subpaths,
  };
}

/**
 * Resolves a layer's canonical `VectorGeometry`, preferring `layer.vectorGeometry` and
 * falling back transparently to legacy `layer.vectorPoints` / `layer.vectorClosed`.
 */
export function resolveLayerVectorGeometry(layer: Pick<LayerNode, 'id' | 'vectorGeometry' | 'vectorPoints' | 'vectorClosed'>): VectorGeometry | null {
  if (layer.vectorGeometry && layer.vectorGeometry.subpaths.length > 0) {
    return layer.vectorGeometry;
  }
  if (layer.vectorPoints && layer.vectorPoints.length >= 2) {
    return normalizeLegacyVectorPoints(layer.vectorPoints, layer.vectorClosed ?? true, layer.id);
  }
  return null;
}

/**
 * Returns true if the layer has editable vector path geometry (canonical or legacy).
 */
export function hasVectorPath(layer: Pick<LayerNode, 'vectorGeometry' | 'vectorPoints'>): boolean {
  if (layer.vectorGeometry?.subpaths.some((s) => s.points.length >= 2)) return true;
  return Boolean(layer.vectorPoints && layer.vectorPoints.length >= 2);
}
