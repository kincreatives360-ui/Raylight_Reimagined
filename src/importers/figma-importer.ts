import {
  createComponentFromLayer,
  createComponentSet,
} from '@/engine/design-system/components';
import {
  createGradientFillPaint,
  createSolidFillPaint,
  createStrokePaint,
  syncLegacyFill,
  syncLegacyStroke,
} from '@/engine/paint/paint-model';
import { createStarVectorGeometry, parseSvgPathToVectorGeometry } from '@/importers/svg-path-parser';
import { normalizeHex, rgbToHex } from '@/lib/color-utils';
import {
  createDefaultAutoLayoutConfig,
  createDefaultComp,
  createId,
  createLayer,
} from '@/model/factories';
import type {
  AutoLayoutAlign,
  BlendMode,
  CompNode,
  ComponentDefinition,
  ComponentSetDefinition,
  DesignVariable,
  DesignVariableCollection,
  FillPaint,
  GradientKind,
  LayerNode,
  LayoutSizingMode,
  ProjectDocument,
  SharedPaintStyle,
  SharedTextStyle,
  StrokeCap,
  StrokePaint,
  TypographyConfig,
} from '@/model/project-document';

export interface FigmaRgba {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
  a?: number; // 0..1
}

export interface FigmaGradientStopInput {
  position: number;
  color: FigmaRgba | string;
}

export interface FigmaPaintInput {
  type:
    | 'SOLID'
    | 'GRADIENT_LINEAR'
    | 'GRADIENT_RADIAL'
    | 'GRADIENT_ANGULAR'
    | 'GRADIENT_DIAMOND'
    | 'IMAGE';
  visible?: boolean;
  opacity?: number; // 0..1
  color?: FigmaRgba | string;
  blendMode?: string;
  gradientStops?: FigmaGradientStopInput[];
  gradientAngle?: number;
  gradientHandlePositions?: Array<{ x: number; y: number }>;
}

export interface FigmaTextStyleInput {
  fontFamily?: string;
  fontWeight?: number | string;
  fontSize?: number;
  letterSpacing?: number;
  lineHeightPx?: number;
  lineHeightPercentFontSize?: number;
  textAlignHorizontal?: 'LEFT' | 'CENTER' | 'RIGHT' | 'JUSTIFIED';
  textAlignVertical?: 'TOP' | 'CENTER' | 'BOTTOM';
  textCase?: 'ORIGINAL' | 'UPPER' | 'LOWER' | 'TITLE';
  textDecoration?: 'NONE' | 'UNDERLINE' | 'STRIKETHROUGH';
  textAutoResize?: 'WIDTH_AND_HEIGHT' | 'HEIGHT' | 'NONE';
  paragraphSpacing?: number;
  variableAxes?: Record<string, number>;
  openTypeFeatures?: Record<string, boolean>;
}

export interface FigmaNodeInput {
  id?: string;
  name?: string;
  type:
    | 'FRAME'
    | 'RECTANGLE'
    | 'TEXT'
    | 'GROUP'
    | 'ELLIPSE'
    | 'POLYGON'
    | 'STAR'
    | 'LINE'
    | 'VECTOR'
    | 'COMPONENT'
    | 'COMPONENT_SET'
    | 'INSTANCE'
    | (string & {});
  visible?: boolean;
  locked?: boolean;
  opacity?: number; // 0..1
  rotation?: number; // deg
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  cornerRadius?: number;
  rectangleCornerRadii?: [number, number, number, number];
  pointCount?: number;
  innerRadius?: number;
  vectorPaths?: Array<{ data: string; windingRule?: 'NONZERO' | 'EVENODD' }>;
  fillHex?: string;
  fills?: FigmaPaintInput[];
  strokes?: FigmaPaintInput[];
  strokeWeight?: number;
  strokeAlign?: 'INSIDE' | 'CENTER' | 'OUTSIDE';
  strokeCap?: 'NONE' | 'ROUND' | 'SQUARE';
  strokeJoin?: 'MITER' | 'BEVEL' | 'ROUND';
  strokeDashes?: number[];
  strokeMiterAngle?: number;
  individualStrokeWeights?: { top: number; right: number; bottom: number; left: number };
  clipsContent?: boolean;
  isMask?: boolean;
  characters?: string;
  fontSize?: number;
  style?: FigmaTextStyleInput;
  // Auto Layout & Constraints
  layoutMode?: 'NONE' | 'HORIZONTAL' | 'VERTICAL';
  layoutWrap?: 'NO_WRAP' | 'WRAP';
  itemSpacing?: number;
  counterAxisSpacing?: number;
  primaryAxisAlignItems?: 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN';
  counterAxisAlignItems?: 'MIN' | 'CENTER' | 'MAX';
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  primaryAxisSizingMode?: 'FIXED' | 'AUTO';
  counterAxisSizingMode?: 'FIXED' | 'AUTO';
  layoutSizingHorizontal?: 'FIXED' | 'HUG' | 'FILL';
  layoutSizingVertical?: 'FIXED' | 'HUG' | 'FILL';
  layoutGrow?: number;
  layoutPositioning?: 'AUTO' | 'ABSOLUTE';
  constraints?: {
    horizontal?: 'LEFT' | 'RIGHT' | 'LEFT_RIGHT' | 'CENTER' | 'SCALE';
    vertical?: 'TOP' | 'BOTTOM' | 'TOP_BOTTOM' | 'CENTER' | 'SCALE';
  };
  // Components, Variants, Styles & Variables
  componentId?: string;
  variantProperties?: Record<string, string>;
  fillStyleId?: string;
  textStyleId?: string;
  boundVariables?: Record<string, string>;
  children?: FigmaNodeInput[];
}

export interface FigmaDocumentInput {
  frame: FigmaNodeInput;
  paintStyles?: Array<{ id?: string; name: string; fills: FigmaPaintInput[] }>;
  textStyles?: Array<{ id?: string; name: string; style: FigmaTextStyleInput }>;
  variableCollections?: Array<{ id?: string; name: string; modes: string[]; activeMode?: string }>;
  variables?: Array<{
    id?: string;
    name: string;
    collectionId: string;
    type: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN';
    valuesByMode: Record<string, string | number | boolean | FigmaRgba>;
  }>;
}

export interface FigmaImportWarning {
  nodeName: string;
  nodeType: string;
  message: string;
}

export interface FigmaImportResult {
  comp: CompNode;
  components: ComponentDefinition[];
  componentSets: ComponentSetDefinition[];
  paintStyles: SharedPaintStyle[];
  textStyles: SharedTextStyle[];
  variableCollections: DesignVariableCollection[];
  variables: DesignVariable[];
  warnings: FigmaImportWarning[];
}

function parseColorHex(color: FigmaRgba | string | undefined, fallback = 'D9D9D9'): { hex: string; alpha: number } {
  if (!color) return { hex: fallback, alpha: 1 };
  if (typeof color === 'string') {
    return { hex: normalizeHex(color) ?? fallback, alpha: 1 };
  }
  const r = Math.round(Math.min(1, Math.max(0, color.r)) * 255);
  const g = Math.round(Math.min(1, Math.max(0, color.g)) * 255);
  const b = Math.round(Math.min(1, Math.max(0, color.b)) * 255);
  return { hex: rgbToHex({ r, g, b }), alpha: typeof color.a === 'number' ? Math.min(1, Math.max(0, color.a)) : 1 };
}

function mapBlendMode(raw?: string): BlendMode {
  switch (raw) {
    case 'DARKEN':
      return 'Darken';
    case 'MULTIPLY':
      return 'Multiply';
    case 'LIGHTEN':
      return 'Lighten';
    case 'SCREEN':
      return 'Screen';
    case 'LINEAR_DODGE':
    case 'ADD':
      return 'Add';
    case 'DIFFERENCE':
      return 'Difference';
    default:
      return 'Normal';
  }
}

function mapPaint(p: FigmaPaintInput): FillPaint | null {
  const enabled = p.visible !== false;
  const opacityPct = Math.round(Math.min(1, Math.max(0, p.opacity ?? 1)) * 100);
  const blendMode = mapBlendMode(p.blendMode);

  if (p.type === 'SOLID') {
    const { hex, alpha } = parseColorHex(p.color);
    const fill = createSolidFillPaint(hex, Math.round(opacityPct * alpha), enabled);
    fill.blendMode = blendMode;
    return fill;
  }

  const gradMap: Partial<Record<FigmaPaintInput['type'], GradientKind>> = {
    GRADIENT_LINEAR: 'linear-gradient',
    GRADIENT_RADIAL: 'radial-gradient',
    GRADIENT_ANGULAR: 'angular-gradient',
    GRADIENT_DIAMOND: 'diamond-gradient',
  };
  const kind = gradMap[p.type];
  if (!kind) return null;

  const paint = createGradientFillPaint(kind);
  paint.enabled = enabled;
  paint.opacity = opacityPct;
  paint.blendMode = blendMode;
  if (paint.type !== 'solid' && paint.type !== 'image') {
    if (p.gradientStops && p.gradientStops.length >= 2) {
      paint.stops = p.gradientStops.map((s) => {
        const parsed = parseColorHex(s.color);
        return {
          id: createId('gst'),
          position: Math.min(1, Math.max(0, s.position)),
          color: parsed.hex,
          opacity: Math.round(parsed.alpha * 100),
        };
      });
    }
    if (typeof p.gradientAngle === 'number' && Number.isFinite(p.gradientAngle)) {
      paint.transform.rotation = p.gradientAngle;
    } else if (p.gradientHandlePositions && p.gradientHandlePositions.length >= 2) {
      const h0 = p.gradientHandlePositions[0];
      const h1 = p.gradientHandlePositions[1];
      paint.transform.rotation = Math.round((Math.atan2(h1.y - h0.y, h1.x - h0.x) * 180) / Math.PI);
    }
  }
  return paint;
}

function mapFontWeight(weight?: number | string): string {
  if (typeof weight === 'string') return weight;
  if (typeof weight !== 'number') return 'Regular';
  if (weight <= 250) return 'Light';
  if (weight <= 450) return 'Regular';
  if (weight <= 550) return 'Medium';
  if (weight <= 650) return 'SemiBold';
  if (weight <= 800) return 'Bold';
  return 'Black';
}

function mapAlign(raw?: 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN'): AutoLayoutAlign {
  if (raw === 'CENTER') return 'center';
  if (raw === 'MAX') return 'end';
  return 'start';
}

function mapSizingMode(raw?: 'FIXED' | 'HUG' | 'FILL'): LayoutSizingMode {
  if (raw === 'HUG') return 'hug';
  if (raw === 'FILL') return 'fill';
  return 'fixed';
}

function parseVariantNamePairs(name: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of name.split(',')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      const k = part.slice(0, eq).trim();
      const v = part.slice(eq + 1).trim();
      if (k && v) out[k] = v;
    }
  }
  return out;
}

function applyTypographyStyle(typo: TypographyConfig, style?: FigmaTextStyleInput, fontSizeFallback?: number): void {
  if (fontSizeFallback) typo.fontSize = fontSizeFallback;
  if (!style) return;
  if (style.fontFamily) typo.fontFamily = style.fontFamily;
  if (style.fontWeight !== undefined) typo.weight = mapFontWeight(style.fontWeight);
  if (style.fontSize) typo.fontSize = style.fontSize;
  if (typeof style.letterSpacing === 'number') typo.letterSpacing = style.letterSpacing;
  if (typeof style.lineHeightPx === 'number' && typo.fontSize > 0) {
    typo.lineHeight = Math.round((style.lineHeightPx / typo.fontSize) * 100) / 100;
  } else if (typeof style.lineHeightPercentFontSize === 'number') {
    typo.lineHeight = Math.round((style.lineHeightPercentFontSize / 100) * 100) / 100;
  }
  if (style.textAlignHorizontal) {
    typo.alignH =
      style.textAlignHorizontal === 'CENTER'
        ? 'center'
        : style.textAlignHorizontal === 'RIGHT'
          ? 'right'
          : style.textAlignHorizontal === 'JUSTIFIED'
            ? 'justify'
            : 'left';
  }
  if (style.textAlignVertical) {
    typo.alignV =
      style.textAlignVertical === 'TOP'
        ? 'top'
        : style.textAlignVertical === 'BOTTOM'
          ? 'bottom'
          : 'middle';
  }
  if (style.textCase) {
    typo.textCase =
      style.textCase === 'UPPER'
        ? 'Uppercase'
        : style.textCase === 'LOWER'
          ? 'Lowercase'
          : style.textCase === 'TITLE'
            ? 'Title case'
            : 'As typed';
  }
  if (style.textDecoration) {
    typo.decoration =
      style.textDecoration === 'UNDERLINE'
        ? 'underline'
        : style.textDecoration === 'STRIKETHROUGH'
          ? 'strikethrough'
          : 'none';
  }
  if (style.textAutoResize) {
    typo.resize =
      style.textAutoResize === 'WIDTH_AND_HEIGHT'
        ? 'Auto'
        : style.textAutoResize === 'HEIGHT'
          ? 'Auto height'
          : 'Fixed';
  }
  if (typeof style.paragraphSpacing === 'number') typo.paragraphSpacing = style.paragraphSpacing;
  if (style.variableAxes) typo.variableAxes = { ...style.variableAxes };
  if (style.openTypeFeatures) typo.openTypeFeatures = { ...style.openTypeFeatures };
}

function applyPaintsAndCommon(layer: LayerNode, node: FigmaNodeInput, parentW: number, parentH: number, isRootChild: boolean): void {
  const w = node.width ?? layer.transform.width;
  const h = node.height ?? layer.transform.height;
  layer.transform.width = Math.max(4, w);
  layer.transform.height = Math.max(4, h);
  if (isRootChild || node.x !== undefined || node.y !== undefined) {
    layer.transform.x = (node.x ?? 0) + w / 2 - parentW / 2;
    layer.transform.y = (node.y ?? 0) + h / 2 - parentH / 2;
  }
  if (typeof node.rotation === 'number') layer.transform.rotation = node.rotation;
  if (typeof node.visible === 'boolean') layer.visible = node.visible;
  if (typeof node.locked === 'boolean') layer.locked = node.locked;
  if (typeof node.opacity === 'number') layer.opacity = Math.round(Math.min(1, Math.max(0, node.opacity)) * 100);

  // Corner radii (uniform or per-corner)
  if (node.rectangleCornerRadii) {
    const [tl, tr, br, bl] = node.rectangleCornerRadii;
    layer.individualCorners = true;
    layer.cornerRadii = {
      tl: Math.min(100, Math.max(0, tl)),
      tr: Math.min(100, Math.max(0, tr)),
      br: Math.min(100, Math.max(0, br)),
      bl: Math.min(100, Math.max(0, bl)),
    };
    layer.cornerRadius = Math.min(100, Math.max(0, tl));
  } else if (typeof node.cornerRadius === 'number') {
    layer.cornerRadius = Math.min(100, Math.max(0, node.cornerRadius));
  }

  // Fills
  if (Array.isArray(node.fills) && node.fills.length > 0) {
    const mapped = node.fills.map(mapPaint).filter((f): f is FillPaint => Boolean(f));
    if (mapped.length > 0) {
      layer.fills = mapped;
      syncLegacyFill(layer);
    }
  } else if (node.fillHex) {
    const clean = node.fillHex.replace(/^#/, '');
    layer.fill.color = clean;
    layer.fill.enabled = true;
  }

  // Strokes
  if (Array.isArray(node.strokes) && node.strokes.length > 0) {
    const alignment: StrokePaint['alignment'] =
      node.strokeAlign === 'CENTER' ? 'Center' : node.strokeAlign === 'OUTSIDE' ? 'Outside' : 'Inside';
    const cap: StrokeCap =
      node.strokeCap === 'SQUARE' ? 'square' : node.strokeCap === 'ROUND' ? 'round' : 'butt';
    const join: StrokePaint['join'] =
      node.strokeJoin === 'MITER' ? 'Miter' : node.strokeJoin === 'BEVEL' ? 'Bevel' : 'Round';
    const dash = Array.isArray(node.strokeDashes) ? node.strokeDashes.filter((n) => n > 0) : [];
    const sides = node.individualStrokeWeights
      ? {
          top: node.individualStrokeWeights.top > 0,
          right: node.individualStrokeWeights.right > 0,
          bottom: node.individualStrokeWeights.bottom > 0,
          left: node.individualStrokeWeights.left > 0,
        }
      : undefined;

    const miterLimit =
      typeof node.strokeMiterAngle === 'number' && Number.isFinite(node.strokeMiterAngle) && node.strokeMiterAngle > 0
        ? Math.min(20, Math.max(1, Math.round((1 / Math.sin(Math.min(179, node.strokeMiterAngle) * (Math.PI / 360))) * 100) / 100))
        : 4;

    layer.strokes = node.strokes.map((sp) => {
      const parsed = parseColorHex(sp.color, 'FFFFFF');
      return createStrokePaint({
        enabled: sp.visible !== false,
        color: parsed.hex,
        opacity: Math.round((sp.opacity ?? 1) * parsed.alpha * 100),
        width: Math.max(0, node.strokeWeight ?? 1),
        alignment,
        style: dash.length > 0 ? 'Dashed' : 'Solid',
        cap,
        join,
        miterLimit,
        dash,
        sides,
      });
    });
    syncLegacyStroke(layer);
  }

  // Mask
  if (node.isMask) {
    layer.mask.enabled = true;
    layer.mask.visible = true;
    layer.mask.shape = node.type === 'ELLIPSE' ? 'ellipse' : 'rectangle';
  }

  // Child layout sizing & placement
  if (node.layoutSizingHorizontal || node.layoutSizingVertical) {
    layer.layoutSizing = {
      widthMode: mapSizingMode(node.layoutSizingHorizontal),
      heightMode: mapSizingMode(node.layoutSizingVertical),
    };
  }
  if (node.layoutPositioning === 'ABSOLUTE' || typeof node.layoutGrow === 'number') {
    layer.autoLayoutChild = {
      placement: node.layoutPositioning === 'ABSOLUTE' ? 'ignore' : 'flow',
      ...(typeof node.layoutGrow === 'number' && node.layoutGrow > 0 ? { grow: node.layoutGrow } : {}),
    };
  }
  if (node.constraints) {
    const hMap = {
      LEFT: 'Left',
      RIGHT: 'Right',
      LEFT_RIGHT: 'Left & right',
      CENTER: 'Center',
      SCALE: 'Scale',
    } as const;
    const vMap = {
      TOP: 'Top',
      BOTTOM: 'Bottom',
      TOP_BOTTOM: 'Top & bottom',
      CENTER: 'Center',
      SCALE: 'Scale',
    } as const;
    layer.constraints = {
      horizontal: hMap[node.constraints.horizontal ?? 'LEFT'] ?? 'Left',
      vertical: vMap[node.constraints.vertical ?? 'TOP'] ?? 'Top',
    };
  }

  // Style & variable bindings (omit undefined entries so Object.keys stays exact)
  if (node.fillStyleId) layer.fillStyleId = node.fillStyleId;
  if (node.textStyleId) layer.textStyleId = node.textStyleId;
  if (node.boundVariables && Object.keys(node.boundVariables).length > 0) {
    const bv = node.boundVariables;
    const mapped: NonNullable<LayerNode['variableBindings']> = {};
    const fillColor = bv.fills ?? bv.fillColor;
    const strokeColor = bv.strokes ?? bv.strokeColor;
    const gap = bv.itemSpacing ?? bv.gap;
    const paddingX = bv.paddingLeft ?? bv.paddingX;
    const paddingY = bv.paddingTop ?? bv.paddingY;
    const text = bv.characters ?? bv.text;
    if (typeof fillColor === 'string' && fillColor) mapped.fillColor = fillColor;
    if (typeof strokeColor === 'string' && strokeColor) mapped.strokeColor = strokeColor;
    if (typeof bv.opacity === 'string' && bv.opacity) mapped.opacity = bv.opacity;
    if (typeof bv.cornerRadius === 'string' && bv.cornerRadius) mapped.cornerRadius = bv.cornerRadius;
    if (typeof gap === 'string' && gap) mapped.gap = gap;
    if (typeof paddingX === 'string' && paddingX) mapped.paddingX = paddingX;
    if (typeof paddingY === 'string' && paddingY) mapped.paddingY = paddingY;
    if (typeof text === 'string' && text) mapped.text = text;
    if (Object.keys(mapped).length > 0) {
      layer.variableBindings = mapped;
    }
  }
}

function applyFrameAutoLayout(frame: LayerNode, node: FigmaNodeInput): void {
  if (node.clipsContent !== undefined) frame.clipContent = Boolean(node.clipsContent);
  if (!node.layoutMode || node.layoutMode === 'NONE') return;

  const al = createDefaultAutoLayoutConfig(true);
  al.direction =
    node.layoutWrap === 'WRAP'
      ? 'wrap'
      : node.layoutMode === 'VERTICAL'
        ? 'vertical'
        : 'horizontal';
  al.gap = Math.max(0, node.itemSpacing ?? 0);
  al.crossGap = Math.max(0, node.counterAxisSpacing ?? al.gap);
  al.distribution = node.primaryAxisAlignItems === 'SPACE_BETWEEN' ? 'space-between' : 'packed';

  if (node.layoutMode === 'VERTICAL') {
    al.alignY = mapAlign(node.primaryAxisAlignItems);
    al.alignX = mapAlign(node.counterAxisAlignItems);
  } else {
    al.alignX = mapAlign(node.primaryAxisAlignItems);
    al.alignY = mapAlign(node.counterAxisAlignItems);
  }

  const pt = Math.max(0, node.paddingTop ?? 0);
  const pr = Math.max(0, node.paddingRight ?? 0);
  const pb = Math.max(0, node.paddingBottom ?? 0);
  const pl = Math.max(0, node.paddingLeft ?? 0);
  if (pt !== pb || pl !== pr) {
    al.individualPadding = true;
    al.paddingTop = pt;
    al.paddingRight = pr;
    al.paddingBottom = pb;
    al.paddingLeft = pl;
  } else {
    al.paddingX = pl;
    al.paddingY = pt;
    al.paddingTop = pt;
    al.paddingBottom = pb;
    al.paddingLeft = pl;
    al.paddingRight = pr;
  }
  frame.autoLayout = al;

  if (!frame.layoutSizing) {
    const primMode: LayoutSizingMode = node.primaryAxisSizingMode === 'AUTO' ? 'hug' : 'fixed';
    const counterMode: LayoutSizingMode = node.counterAxisSizingMode === 'AUTO' ? 'hug' : 'fixed';
    frame.layoutSizing =
      node.layoutMode === 'VERTICAL'
        ? { widthMode: counterMode, heightMode: primMode }
        : { widthMode: primMode, heightMode: counterMode };
  }
}

/**
 * Full clean-room Figma JSON -> Raylight document importer preserving shapes, cubic Bézier
 * vector paths, multi-fills/strokes, typography, masks, Auto Layout, constraints,
 * components/variants/instances, shared styles, design variables, and unknown-node warnings.
 */
export function importFigmaDocument(input: FigmaNodeInput | FigmaDocumentInput): FigmaImportResult {
  const docInput: FigmaDocumentInput = 'frame' in input ? input : { frame: input };
  const rootFrame = docInput.frame;

  const comp = createDefaultComp(rootFrame.name || 'Imported Figma Screen');
  comp.kind = 'screen';
  comp.width = Math.max(64, Math.round(rootFrame.width ?? 1440));
  comp.height = Math.max(64, Math.round(rootFrame.height ?? 900));

  const components: ComponentDefinition[] = [];
  const componentSets: ComponentSetDefinition[] = [];
  const figmaIdToComponentId = new Map<string, string>();
  const figmaIdToSetId = new Map<string, string>();
  const warnings: FigmaImportWarning[] = [];

  // Map top-level styles & variables
  const paintStyles: SharedPaintStyle[] = (docInput.paintStyles ?? []).map((ps, idx) => ({
    id: ps.id || createId(`pstyle_${idx}`),
    name: ps.name,
    fills: ps.fills.map(mapPaint).filter((f): f is FillPaint => Boolean(f)),
  }));

  const textStyles: SharedTextStyle[] = (docInput.textStyles ?? []).map((ts, idx) => {
    const tmp = createLayer('text').typography!;
    applyTypographyStyle(tmp, ts.style);
    return {
      id: ts.id || createId(`tstyle_${idx}`),
      name: ts.name,
      fontFamily: tmp.fontFamily,
      weight: tmp.weight,
      fontSize: tmp.fontSize,
      letterSpacing: tmp.letterSpacing,
      lineHeight: tmp.lineHeight,
      textCase: tmp.textCase,
      decoration: tmp.decoration,
      variableAxes: tmp.variableAxes,
      openTypeFeatures: tmp.openTypeFeatures,
    };
  });

  const variableCollections: DesignVariableCollection[] = (docInput.variableCollections ?? []).map((vc, idx) => {
    const modes = vc.modes.length > 0 ? vc.modes : ['Default'];
    return {
      id: vc.id || createId(`vcol_${idx}`),
      name: vc.name,
      modes,
      activeMode: vc.activeMode && modes.includes(vc.activeMode) ? vc.activeMode : modes[0],
    };
  });

  const variables: DesignVariable[] = (docInput.variables ?? []).map((v, idx) => {
    const type: DesignVariable['type'] =
      v.type === 'COLOR' ? 'color' : v.type === 'FLOAT' ? 'number' : v.type === 'BOOLEAN' ? 'boolean' : 'string';
    const valuesByMode: Record<string, string | number | boolean> = {};
    for (const [mode, val] of Object.entries(v.valuesByMode)) {
      if (type === 'color') {
        valuesByMode[mode] = parseColorHex(val as FigmaRgba | string).hex;
      } else if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
        valuesByMode[mode] = val;
      }
    }
    return {
      id: v.id || createId(`var_${idx}`),
      name: v.name,
      collectionId: v.collectionId,
      type,
      valuesByMode,
    };
  });

  const hasFrameSemantics = (node: FigmaNodeInput): boolean =>
    Boolean(
      (node.layoutMode && node.layoutMode !== 'NONE') ||
        node.clipsContent ||
        (node.fills && node.fills.length > 0) ||
        node.fillHex ||
        (node.strokes && node.strokes.length > 0) ||
        node.cornerRadius ||
        node.rectangleCornerRadii,
    );

  const convert = (node: FigmaNodeInput, parentW: number, parentH: number, isRootChild: boolean): LayerNode => {
    const w = node.width ?? (node.type === 'TEXT' ? 320 : 200);
    const h = node.height ?? (node.type === 'TEXT' ? 60 : 120);

    if (node.type === 'TEXT') {
      const t = createLayer('text', node.name || 'Text');
      applyPaintsAndCommon(t, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      if (t.typography) {
        t.typography.text = node.characters ?? node.name ?? 'Text';
        applyTypographyStyle(t.typography, node.style, node.fontSize);
      }
      return t;
    }

    if (node.type === 'ELLIPSE') {
      const e = createLayer('ellipse', node.name || 'Ellipse');
      applyPaintsAndCommon(e, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      return e;
    }

    if (node.type === 'LINE') {
      const l = createLayer('line', node.name || 'Line');
      applyPaintsAndCommon(l, { ...node, width: w, height: Math.max(4, node.height ?? 4) }, parentW, parentH, isRootChild);
      return l;
    }

    if (node.type === 'POLYGON') {
      const p = createLayer('polygon', node.name || 'Polygon');
      p.polygonSides = Math.max(3, Math.round(node.pointCount ?? 3));
      applyPaintsAndCommon(p, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      return p;
    }

    if (node.type === 'STAR') {
      const s = createLayer('polygon', node.name || 'Star');
      applyPaintsAndCommon(s, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      s.vectorGeometry = createStarVectorGeometry(w, h, node.pointCount ?? 5, node.innerRadius ?? 0.45);
      return s;
    }

    if (node.type === 'VECTOR') {
      const v = createLayer('rectangle', node.name || 'Vector');
      applyPaintsAndCommon(v, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      if (node.vectorPaths && node.vectorPaths.length > 0) {
        const parsed = parseSvgPathToVectorGeometry(node.vectorPaths, w * 0.5, h * 0.5);
        if (parsed) v.vectorGeometry = parsed;
      }
      return v;
    }

    if (node.type === 'RECTANGLE') {
      const r = createLayer('rectangle', node.name || 'Rectangle');
      applyPaintsAndCommon(r, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      return r;
    }

    if (node.type === 'COMPONENT_SET') {
      const setChildren = node.children ?? [];
      const variants = setChildren.map((child) => {
        const variantLayer = createLayer('frame', child.name || 'Variant');
        const cw = child.width ?? 160;
        const ch = child.height ?? 48;
        applyPaintsAndCommon(variantLayer, { ...child, width: cw, height: ch }, w, h, false);
        applyFrameAutoLayout(variantLayer, child);
        if (child.children) {
          variantLayer.children = child.children.map((gc) => convert(gc, cw, ch, false));
        }
        const variantValues =
          child.variantProperties && Object.keys(child.variantProperties).length > 0
            ? child.variantProperties
            : parseVariantNamePairs(child.name || '');
        return {
          name: child.name || 'Variant',
          variantValues: Object.keys(variantValues).length > 0 ? variantValues : { Variant: child.name || 'Default' },
          layer: variantLayer,
          figmaId: child.id,
        };
      });
      const built = createComponentSet(node.name || 'Component Set', variants);
      componentSets.push(built.componentSet);
      components.push(...built.components);
      if (node.id) figmaIdToSetId.set(node.id, built.componentSet.id);
      variants.forEach((v, idx) => {
        if (v.figmaId && built.components[idx]) {
          figmaIdToComponentId.set(v.figmaId, built.components[idx].id);
        }
      });
      const container = createLayer('group', node.name || 'Component Set');
      applyPaintsAndCommon(container, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      container.children = variants.map((v) => v.layer);
      return container;
    }

    if (node.type === 'COMPONENT') {
      const cmpFrame = createLayer('frame', node.name || 'Component');
      applyPaintsAndCommon(cmpFrame, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      applyFrameAutoLayout(cmpFrame, node);
      if (node.children) cmpFrame.children = node.children.map((c) => convert(c, w, h, false));
      const def = createComponentFromLayer(cmpFrame, node.name || 'Component', {
        variantValues: node.variantProperties,
      });
      components.push(def);
      if (node.id) figmaIdToComponentId.set(node.id, def.id);
      return cmpFrame;
    }

    if (node.type === 'INSTANCE') {
      const inst = createLayer('frame', node.name || 'Instance');
      applyPaintsAndCommon(inst, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      applyFrameAutoLayout(inst, node);
      if (node.children) inst.children = node.children.map((c) => convert(c, w, h, false));
      const mappedCompId = (node.componentId && figmaIdToComponentId.get(node.componentId)) || node.componentId || '';
      const owningComp = components.find((c) => c.id === mappedCompId);
      inst.componentInstance = {
        componentId: mappedCompId,
        componentSetId: owningComp?.componentSetId ?? (node.componentId ? figmaIdToSetId.get(node.componentId) ?? null : null),
        variantSelection: node.variantProperties ? { ...node.variantProperties } : undefined,
        overrides: {},
      };
      return inst;
    }

    if (node.type === 'GROUP' || node.type === 'FRAME') {
      if (node.type === 'FRAME' && hasFrameSemantics(node)) {
        const f = createLayer('frame', node.name || 'Frame');
        applyPaintsAndCommon(f, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
        applyFrameAutoLayout(f, node);
        if (node.children) {
          f.children = node.children.map((c) => convert(c, w, h, false));
        }
        return f;
      }
      if (node.children) {
        const g = createLayer('group', node.name || 'Group');
        g.children = node.children.map((c) => convert(c, comp.width, comp.height, true));
        return g;
      }
      // Empty plain FRAME without semantics falls back cleanly to rectangle
      const r = createLayer('rectangle', node.name || 'Rectangle');
      applyPaintsAndCommon(r, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
      return r;
    }

    // Unknown node type: emit structured warning and preserve bounds + children without silent rectangle conversion
    warnings.push({
      nodeName: node.name || 'Unnamed node',
      nodeType: String(node.type),
      message: `Unsupported Figma node type "${String(node.type)}" preserved as container group.`,
    });
    const fallbackGroup = createLayer('group', node.name || String(node.type));
    applyPaintsAndCommon(fallbackGroup, { ...node, width: w, height: h }, parentW, parentH, isRootChild);
    if (node.children?.length) {
      fallbackGroup.children = node.children.map((c) => convert(c, w, h, false));
    }
    return fallbackGroup;
  };

  comp.shots[0].layers = (rootFrame.children ?? []).map((child) => convert(child, comp.width, comp.height, true));

  // Second-pass link resolution: fixes forward-referenced INSTANCE nodes that appeared before
  // their COMPONENT or COMPONENT_SET definition in the Figma tree (including nested instances)
  const relinkInstances = (nodes: LayerNode[]) => {
    for (const node of nodes) {
      const ref = node.componentInstance;
      if (ref) {
        const mappedCompId = figmaIdToComponentId.get(ref.componentId);
        if (mappedCompId) ref.componentId = mappedCompId;
        if (!ref.componentSetId) {
          const owningComp = components.find((c) => c.id === ref.componentId);
          ref.componentSetId =
            owningComp?.componentSetId ?? figmaIdToSetId.get(ref.componentId) ?? null;
          // If componentId pointed directly at a COMPONENT_SET Figma ID, bind to its default variant
          if (!owningComp && ref.componentSetId) {
            const set = componentSets.find((s) => s.id === ref.componentSetId);
            if (set?.defaultComponentId) ref.componentId = set.defaultComponentId;
          }
        }
      }
      if (node.children?.length) relinkInstances(node.children);
    }
  };
  relinkInstances(comp.shots[0].layers);
  for (const cmp of components) {
    if (cmp.source.children?.length) relinkInstances(cmp.source.children);
  }

  return {
    comp,
    components,
    componentSets,
    paintStyles,
    textStyles,
    variableCollections,
    variables,
    warnings,
  };
}

/**
 * Merges a full `FigmaImportResult` (screen comp, components, component sets, shared styles,
 * and mode-aware design variables) into a mutable `ProjectDocument` draft.
 */
export function mergeFigmaImportIntoDocument(doc: ProjectDocument, result: FigmaImportResult): void {
  doc.canvas.comps.push(result.comp);
  if (result.components.length > 0) {
    if (!doc.components) doc.components = [];
    doc.components.push(...result.components);
  }
  if (result.componentSets.length > 0) {
    if (!doc.componentSets) doc.componentSets = [];
    doc.componentSets.push(...result.componentSets);
  }
  if (result.paintStyles.length > 0) {
    if (!doc.paintStyles) doc.paintStyles = [];
    doc.paintStyles.push(...result.paintStyles);
  }
  if (result.textStyles.length > 0) {
    if (!doc.textStyles) doc.textStyles = [];
    doc.textStyles.push(...result.textStyles);
  }
  if (result.variableCollections.length > 0) {
    if (!doc.variableCollections) doc.variableCollections = [];
    doc.variableCollections.push(...result.variableCollections);
  }
  if (result.variables.length > 0) {
    if (!doc.variables) doc.variables = [];
    doc.variables.push(...result.variables);
  }
}

/**
 * Backwards-compatible clean-room Figma JSON -> Raylight CompNode importer.
 */
export function importFigmaFrame(frame: FigmaNodeInput): CompNode {
  return importFigmaDocument(frame).comp;
}
