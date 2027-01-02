import { coerceImageCrop } from '@/engine/media/image-crop';
import { coerceFillPaints, coerceStrokePaints } from '@/engine/paint/paint-model';
import { coerceVectorGeometry } from '@/engine/vector/normalize-vector-geometry';
import { createDefaultComp, createDefaultShot, createProjectDocument } from '@/model/factories';
import {
  CURRENT_SCHEMA_VERSION,
  type AutoLayoutAlign,
  type AutoLayoutAlignSelf,
  type AutoLayoutChildConfig,
  type AutoLayoutConfig,
  type AutoLayoutDirection,
  type CompNode,
  type FrameRate,
  type LayerNode,
  type LayoutSizingConfig,
  type LayoutSizingMode,
  type ProjectDocument,
  type ShotNode,
  type TextPathBinding,
  type TypographyConfig,
} from '@/model/project-document';

const VALID_FPS: readonly FrameRate[] = [24, 25, 30, 50, 60];

function asNumber(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function coerceTextPath(raw: unknown): TextPathBinding | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.layerId !== 'string' || obj.layerId.length === 0) return null;
  const side: TextPathBinding['side'] = obj.side === 'right-to-left' ? 'right-to-left' : 'left-to-right';
  const align: TextPathBinding['align'] =
    obj.align === 'center' || obj.align === 'end' ? obj.align : 'start';
  const startOffset = asNumber(obj.startOffset, 0, -1, 1);
  const baselineOffset =
    typeof obj.baselineOffset === 'number' && Number.isFinite(obj.baselineOffset)
      ? asNumber(obj.baselineOffset, 0, -400, 400)
      : 0;
  return { layerId: obj.layerId, startOffset, side, align, baselineOffset };
}

function coerceTypography(typo: TypographyConfig): TypographyConfig {
  const next: TypographyConfig = { ...typo };
  if (typo.variableAxes && typeof typo.variableAxes === 'object') {
    const cleanAxes: Record<string, number> = {};
    for (const [k, v] of Object.entries(typo.variableAxes)) {
      if (k.length === 4 && typeof v === 'number' && Number.isFinite(v)) {
        cleanAxes[k] = v;
      }
    }
    next.variableAxes = Object.keys(cleanAxes).length > 0 ? cleanAxes : undefined;
  } else {
    delete next.variableAxes;
  }
  if (typo.openTypeFeatures && typeof typo.openTypeFeatures === 'object') {
    const cleanFeat: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(typo.openTypeFeatures)) {
      if (k.length === 4 && typeof v === 'boolean') {
        cleanFeat[k] = v;
      }
    }
    next.openTypeFeatures = Object.keys(cleanFeat).length > 0 ? cleanFeat : undefined;
  } else {
    delete next.openTypeFeatures;
  }
  if (typo.textPath !== undefined) {
    next.textPath = coerceTextPath(typo.textPath);
  }
  return next;
}

const VALID_AL_DIRECTIONS = new Set<AutoLayoutDirection>(['horizontal', 'vertical', 'wrap', 'grid']);
const VALID_AL_ALIGNS = new Set<AutoLayoutAlign>(['start', 'center', 'end']);
const VALID_ALIGN_SELF = new Set<AutoLayoutAlignSelf>(['auto', 'start', 'center', 'end', 'stretch']);
const VALID_SIZING_MODES = new Set<LayoutSizingMode>(['fixed', 'hug', 'fill', 'relative']);

function coerceAutoLayout(raw: unknown): AutoLayoutConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const direction: AutoLayoutDirection = VALID_AL_DIRECTIONS.has(obj.direction as AutoLayoutDirection)
    ? (obj.direction as AutoLayoutDirection)
    : 'horizontal';
  const alignX: AutoLayoutAlign = VALID_AL_ALIGNS.has(obj.alignX as AutoLayoutAlign)
    ? (obj.alignX as AutoLayoutAlign)
    : 'start';
  const alignY: AutoLayoutAlign = VALID_AL_ALIGNS.has(obj.alignY as AutoLayoutAlign)
    ? (obj.alignY as AutoLayoutAlign)
    : 'start';
  const distribution: AutoLayoutConfig['distribution'] =
    obj.distribution === 'space-between' ? 'space-between' : 'packed';
  const rawGrid = obj.grid && typeof obj.grid === 'object' ? (obj.grid as Record<string, unknown>) : null;
  const grid = rawGrid
    ? {
        columns: Math.round(asNumber(rawGrid.columns, 2, 1, 24)),
        rows:
          typeof rawGrid.rows === 'number' && Number.isFinite(rawGrid.rows) && rawGrid.rows >= 1
            ? Math.round(asNumber(rawGrid.rows, 1, 1, 24))
            : null,
        columnGap: asNumber(rawGrid.columnGap, asNumber(obj.gap, 16, 0, 1000), 0, 1000),
        rowGap: asNumber(rawGrid.rowGap, asNumber(obj.crossGap, 16, 0, 1000), 0, 1000),
      }
    : undefined;
  return {
    enabled: Boolean(obj.enabled),
    direction,
    alignX,
    alignY,
    gap: asNumber(obj.gap, 16, 0, 1000),
    crossGap: asNumber(obj.crossGap, asNumber(obj.gap, 16, 0, 1000), 0, 1000),
    distribution,
    paddingX: asNumber(obj.paddingX, 0, 0, 1000),
    paddingY: asNumber(obj.paddingY, 0, 0, 1000),
    individualPadding: Boolean(obj.individualPadding),
    paddingTop: asNumber(obj.paddingTop, 0, 0, 1000),
    paddingRight: asNumber(obj.paddingRight, 0, 0, 1000),
    paddingBottom: asNumber(obj.paddingBottom, 0, 0, 1000),
    paddingLeft: asNumber(obj.paddingLeft, 0, 0, 1000),
    ...(grid ? { grid } : {}),
  };
}

function coerceAutoLayoutChild(raw: unknown): AutoLayoutChildConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const placement: AutoLayoutChildConfig['placement'] = obj.placement === 'ignore' ? 'ignore' : 'flow';
  const out: AutoLayoutChildConfig = { placement };
  if (typeof obj.grow === 'number' && Number.isFinite(obj.grow)) {
    out.grow = asNumber(obj.grow, 1, 0, 100);
  }
  if (typeof obj.shrink === 'number' && Number.isFinite(obj.shrink)) {
    out.shrink = asNumber(obj.shrink, 0, 0, 100);
  }
  if (VALID_ALIGN_SELF.has(obj.alignSelf as AutoLayoutAlignSelf)) {
    out.alignSelf = obj.alignSelf as AutoLayoutAlignSelf;
  }
  if (typeof obj.colSpan === 'number' && Number.isFinite(obj.colSpan)) {
    out.colSpan = Math.round(asNumber(obj.colSpan, 1, 1, 24));
  }
  if (typeof obj.rowSpan === 'number' && Number.isFinite(obj.rowSpan)) {
    out.rowSpan = Math.round(asNumber(obj.rowSpan, 1, 1, 24));
  }
  return out;
}

function coerceLayoutSizing(raw: unknown): LayoutSizingConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const optBound = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.min(8000, v) : null;
  return {
    widthMode: VALID_SIZING_MODES.has(obj.widthMode as LayoutSizingMode)
      ? (obj.widthMode as LayoutSizingMode)
      : 'fixed',
    heightMode: VALID_SIZING_MODES.has(obj.heightMode as LayoutSizingMode)
      ? (obj.heightMode as LayoutSizingMode)
      : 'fixed',
    minWidth: optBound(obj.minWidth),
    maxWidth: optBound(obj.maxWidth),
    minHeight: optBound(obj.minHeight),
    maxHeight: optBound(obj.maxHeight),
  };
}

function coerceLayers(rawLayers: unknown): LayerNode[] {
  if (!Array.isArray(rawLayers)) return [];
  return rawLayers.map((raw) => {
    if (!raw || typeof raw !== 'object') return raw as LayerNode;
    const layer = raw as LayerNode;
    const next: LayerNode = { ...layer };
    if (layer.vectorGeometry !== undefined) {
      const coerced = coerceVectorGeometry(layer.vectorGeometry, layer.id || 'vp');
      if (coerced) next.vectorGeometry = coerced;
      else delete next.vectorGeometry;
    }
    if (layer.fills !== undefined) {
      const coercedFills = coerceFillPaints(layer.fills, `${layer.id || 'l'}_fill`);
      if (coercedFills) next.fills = coercedFills;
      else delete next.fills;
    }
    if (layer.strokes !== undefined) {
      const coercedStrokes = coerceStrokePaints(layer.strokes, `${layer.id || 'l'}_strk`);
      if (coercedStrokes) next.strokes = coercedStrokes;
      else delete next.strokes;
    }
    if (layer.imageCrop !== undefined) {
      const coercedCrop = coerceImageCrop(layer.imageCrop);
      if (coercedCrop) next.imageCrop = coercedCrop;
      else delete next.imageCrop;
    }
    if (layer.autoLayout !== undefined) {
      const coercedAl = coerceAutoLayout(layer.autoLayout);
      if (coercedAl) next.autoLayout = coercedAl;
      else delete next.autoLayout;
    }
    if (layer.autoLayoutChild !== undefined) {
      const coercedChild = coerceAutoLayoutChild(layer.autoLayoutChild);
      if (coercedChild) next.autoLayoutChild = coercedChild;
      else delete next.autoLayoutChild;
    }
    if (layer.layoutSizing !== undefined) {
      const coercedSizing = coerceLayoutSizing(layer.layoutSizing);
      if (coercedSizing) next.layoutSizing = coercedSizing;
      else delete next.layoutSizing;
    }
    if (layer.typography && typeof layer.typography === 'object') {
      next.typography = coerceTypography(layer.typography);
    }
    if (Array.isArray(layer.children)) {
      next.children = coerceLayers(layer.children);
    }
    return next;
  });
}

function coerceShot(raw: unknown, index: number): ShotNode {
  const fallback = createDefaultShot(`Shot ${index + 1}`);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<ShotNode>;
  return {
    ...fallback,
    ...obj,
    id: asString(obj.id, fallback.id),
    name: asString(obj.name, fallback.name),
    duration: asNumber(obj.duration, fallback.duration, 0.1, 3600),
    layers: Array.isArray(obj.layers) ? coerceLayers(obj.layers) : fallback.layers,
    lights: Array.isArray(obj.lights) ? obj.lights : fallback.lights,
    room:
      obj.room && typeof obj.room === 'object'
        ? { ...fallback.room, ...obj.room }
        : fallback.room,
    camera:
      obj.camera && typeof obj.camera === 'object'
        ? { ...fallback.camera, ...obj.camera }
        : fallback.camera,
  };
}

function coerceComp(raw: unknown, index: number): CompNode {
  const fallback = createDefaultComp(`Comp ${index + 1}`);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<CompNode>;

  const fps = VALID_FPS.includes(obj.fps as FrameRate) ? (obj.fps as FrameRate) : 30;
  const shots = Array.isArray(obj.shots)
    ? obj.shots.map((s, i) => coerceShot(s, i))
    : fallback.shots;
  return {
    ...fallback,
    ...obj,
    id: asString(obj.id, fallback.id),
    name: asString(obj.name, fallback.name),
    width: asNumber(obj.width, 1920, 64, 7680),
    height: asNumber(obj.height, 1080, 64, 4320),
    fps,
    lensMm: asNumber(obj.lensMm, 39, 12, 200),
    shots,
    markers: Array.isArray(obj.markers) ? obj.markers : [],
  };
}

/**
 * Defensively coerces untrusted/partial persisted JSON into a valid ProjectDocument.
 * Mirrors Raylight's observed `coerce-project-document` module.
 */
export function coerceProjectDocument(raw: unknown): ProjectDocument {
  const fallback = createProjectDocument();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<ProjectDocument>;

  const rawCanvas = (obj.canvas ?? {}) as Partial<ProjectDocument['canvas']>;
  const comps = Array.isArray(rawCanvas.comps)
    ? rawCanvas.comps.map((c, i) => coerceComp(c, i))
    : fallback.canvas.comps;

  return {
    ...fallback,
    ...obj,
    id: asString(obj.id, fallback.id),
    schemaVersion: asNumber(obj.schemaVersion, CURRENT_SCHEMA_VERSION, 1),
    name: asString(obj.name, fallback.name),
    workspaceId: asString(obj.workspaceId, fallback.workspaceId),
    folderId: typeof obj.folderId === 'string' ? obj.folderId : null,
    starred: Boolean(obj.starred),
    canvas: {
      zoom: asNumber(rawCanvas.zoom, 0.2, 0.05, 16),
      pan: {
        x: asNumber(rawCanvas.pan?.x, 0),
        y: asNumber(rawCanvas.pan?.y, 0),
      },
      layoutGridSize: asNumber(rawCanvas.layoutGridSize, 10, 2, 256),
      layoutGridVisible: Boolean(rawCanvas.layoutGridVisible),
      looseLayers: Array.isArray(rawCanvas.looseLayers) ? coerceLayers(rawCanvas.looseLayers) : [],
      comps,
    },
    assets: obj.assets && typeof obj.assets === 'object' ? obj.assets : {},
    comments: Array.isArray(obj.comments) ? obj.comments : [],
  };
}
