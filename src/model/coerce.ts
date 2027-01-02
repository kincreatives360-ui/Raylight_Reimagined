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
  type ComponentDefinition,
  type ComponentInstanceRef,
  type ComponentSetDefinition,
  type DesignVariable,
  type DesignVariableCollection,
  type DesignVariableType,
  type FrameRate,
  type LayerNode,
  type LayerVariableBindings,
  type LayoutSizingConfig,
  type LayoutSizingMode,
  type ProjectDocument,
  type SharedPaintStyle,
  type SharedTextStyle,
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

const VALID_VAR_TYPES = new Set<DesignVariableType>(['color', 'number', 'string', 'boolean']);

function coerceComponentInstance(raw: unknown): ComponentInstanceRef | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.componentId !== 'string' || obj.componentId.length === 0) return undefined;
  const out: ComponentInstanceRef = {
    componentId: obj.componentId,
    componentSetId: typeof obj.componentSetId === 'string' && obj.componentSetId.length > 0 ? obj.componentSetId : null,
  };
  if (obj.variantSelection && typeof obj.variantSelection === 'object') {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.variantSelection as Record<string, unknown>)) {
      if (typeof v === 'string') clean[k] = v;
    }
    if (Object.keys(clean).length > 0) out.variantSelection = clean;
  }
  if (obj.propertyValues && typeof obj.propertyValues === 'object') {
    const clean: Record<string, string | boolean | number> = {};
    for (const [k, v] of Object.entries(obj.propertyValues as Record<string, unknown>)) {
      if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) {
        clean[k] = v;
      }
    }
    if (Object.keys(clean).length > 0) out.propertyValues = clean;
  }
  if (obj.overrides && typeof obj.overrides === 'object') {
    out.overrides = obj.overrides as ComponentInstanceRef['overrides'];
  }
  return out;
}

function coerceVariableBindings(raw: unknown): LayerVariableBindings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const keys: Array<keyof LayerVariableBindings> = [
    'fillColor',
    'strokeColor',
    'opacity',
    'cornerRadius',
    'gap',
    'paddingX',
    'paddingY',
    'text',
  ];
  const out: LayerVariableBindings = {};
  for (const key of keys) {
    if (typeof obj[key] === 'string' && (obj[key] as string).length > 0) {
      out[key] = obj[key] as string;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function coerceComponents(raw: unknown): ComponentDefinition[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ComponentDefinition[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    if (!obj.source || typeof obj.source !== 'object') continue;
    const coercedSource = coerceLayers([obj.source])[0];
    if (!coercedSource) continue;
    const variantValues: Record<string, string> = {};
    if (obj.variantValues && typeof obj.variantValues === 'object') {
      for (const [k, v] of Object.entries(obj.variantValues as Record<string, unknown>)) {
        if (typeof v === 'string') variantValues[k] = v;
      }
    }
    out.push({
      id: asString(obj.id, `cmp_${i}`),
      name: asString(obj.name, coercedSource.name || 'Component'),
      description: typeof obj.description === 'string' ? obj.description : undefined,
      componentSetId: typeof obj.componentSetId === 'string' ? obj.componentSetId : null,
      variantValues: Object.keys(variantValues).length > 0 ? variantValues : undefined,
      source: coercedSource,
      properties: Array.isArray(obj.properties) ? (obj.properties as ComponentDefinition['properties']) : undefined,
    });
  }
  return out;
}

function coerceComponentSets(raw: unknown): ComponentSetDefinition[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ComponentSetDefinition[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const componentIds = Array.isArray(obj.componentIds)
      ? obj.componentIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
    const variantAxes: Record<string, string[]> = {};
    if (obj.variantAxes && typeof obj.variantAxes === 'object') {
      for (const [k, v] of Object.entries(obj.variantAxes as Record<string, unknown>)) {
        if (Array.isArray(v)) {
          variantAxes[k] = v.filter((opt): opt is string => typeof opt === 'string');
        }
      }
    }
    out.push({
      id: asString(obj.id, `cset_${i}`),
      name: asString(obj.name, 'Component Set'),
      variantAxes,
      defaultComponentId: asString(obj.defaultComponentId, componentIds[0] ?? ''),
      componentIds,
    });
  }
  return out;
}

function coercePaintStyles(raw: unknown): SharedPaintStyle[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: SharedPaintStyle[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const fills = coerceFillPaints(obj.fills, `pstyle_${i}`);
    if (!fills || fills.length === 0) continue;
    out.push({
      id: asString(obj.id, `pstyle_${i}`),
      name: asString(obj.name, `Color Style ${i + 1}`),
      fills,
    });
  }
  return out;
}

function coerceTextStyles(raw: unknown): SharedTextStyle[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: SharedTextStyle[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    out.push({
      id: asString(obj.id, `tstyle_${i}`),
      name: asString(obj.name, `Text Style ${i + 1}`),
      fontFamily: asString(obj.fontFamily, 'Manrope Variable'),
      weight: asString(obj.weight, 'Regular'),
      fontSize: asNumber(obj.fontSize, 24, 4, 400),
      letterSpacing: asNumber(obj.letterSpacing, 0, -20, 100),
      lineHeight: asNumber(obj.lineHeight, 1.2, 0.5, 4),
      textCase: typeof obj.textCase === 'string' ? (obj.textCase as TypographyConfig['textCase']) : undefined,
      decoration: typeof obj.decoration === 'string' ? (obj.decoration as TypographyConfig['decoration']) : undefined,
      variableAxes:
        obj.variableAxes && typeof obj.variableAxes === 'object'
          ? (obj.variableAxes as Record<string, number>)
          : undefined,
      openTypeFeatures:
        obj.openTypeFeatures && typeof obj.openTypeFeatures === 'object'
          ? (obj.openTypeFeatures as Record<string, boolean>)
          : undefined,
    });
  }
  return out;
}

function coerceVariableCollections(raw: unknown): DesignVariableCollection[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: DesignVariableCollection[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const modes = Array.isArray(obj.modes)
      ? obj.modes.filter((m): m is string => typeof m === 'string' && m.length > 0)
      : ['Default'];
    const safeModes = modes.length > 0 ? modes : ['Default'];
    const activeMode =
      typeof obj.activeMode === 'string' && safeModes.includes(obj.activeMode)
        ? obj.activeMode
        : safeModes[0];
    out.push({
      id: asString(obj.id, `vcol_${i}`),
      name: asString(obj.name, `Collection ${i + 1}`),
      modes: safeModes,
      activeMode,
    });
  }
  return out;
}

function coerceVariables(raw: unknown): DesignVariable[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: DesignVariable[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type: DesignVariableType = VALID_VAR_TYPES.has(obj.type as DesignVariableType)
      ? (obj.type as DesignVariableType)
      : 'string';
    const valuesByMode: Record<string, string | number | boolean> = {};
    if (obj.valuesByMode && typeof obj.valuesByMode === 'object') {
      for (const [mode, val] of Object.entries(obj.valuesByMode as Record<string, unknown>)) {
        if (typeof val === 'string' || typeof val === 'boolean' || (typeof val === 'number' && Number.isFinite(val))) {
          valuesByMode[mode] = val;
        }
      }
    }
    out.push({
      id: asString(obj.id, `var_${i}`),
      name: asString(obj.name, `Variable ${i + 1}`),
      collectionId: asString(obj.collectionId, 'default'),
      type,
      valuesByMode,
    });
  }
  return out;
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
    if (layer.componentInstance !== undefined) {
      const ci = coerceComponentInstance(layer.componentInstance);
      if (ci) next.componentInstance = ci;
      else delete next.componentInstance;
    }
    if (layer.variableBindings !== undefined) {
      const vb = coerceVariableBindings(layer.variableBindings);
      if (vb) next.variableBindings = vb;
      else delete next.variableBindings;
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
    ...(obj.components !== undefined ? { components: coerceComponents(obj.components) } : {}),
    ...(obj.componentSets !== undefined ? { componentSets: coerceComponentSets(obj.componentSets) } : {}),
    ...(obj.paintStyles !== undefined ? { paintStyles: coercePaintStyles(obj.paintStyles) } : {}),
    ...(obj.textStyles !== undefined ? { textStyles: coerceTextStyles(obj.textStyles) } : {}),
    ...(obj.variableCollections !== undefined
      ? { variableCollections: coerceVariableCollections(obj.variableCollections) }
      : {}),
    ...(obj.variables !== undefined ? { variables: coerceVariables(obj.variables) } : {}),
  };
}
