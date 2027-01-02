import {
  createSolidFillPaint,
  createStrokePaint,
  ensureLayerStrokes,
  resolveLayerFills,
  setTopSolidFillColor,
  syncLegacyFill,
  syncLegacyStroke,
} from '@/engine/paint/paint-model';
import { normalizeHex } from '@/lib/color-utils';
import { createId } from '@/model/factories';
import type {
  DesignVariable,
  DesignVariableCollection,
  LayerNode,
  ProjectDocument,
  SharedPaintStyle,
  SharedTextStyle,
} from '@/model/project-document';

export type DesignSystemContext = Pick<
  ProjectDocument,
  'components' | 'componentSets' | 'paintStyles' | 'textStyles' | 'variableCollections' | 'variables'
>;

export function resolveVariableValue(
  ctx: DesignSystemContext | undefined | null,
  variableId: string | undefined | null,
  modeOverride?: string,
): string | number | boolean | undefined {
  if (!ctx || !variableId || !ctx.variables?.length) return undefined;
  const variable = ctx.variables.find((v) => v.id === variableId);
  if (!variable) return undefined;

  const collection = ctx.variableCollections?.find((c) => c.id === variable.collectionId);
  const targetMode = modeOverride ?? collection?.activeMode;
  if (targetMode && targetMode in variable.valuesByMode) {
    return variable.valuesByMode[targetMode];
  }
  const firstKey = Object.keys(variable.valuesByMode)[0];
  return firstKey !== undefined ? variable.valuesByMode[firstKey] : undefined;
}

export function createPaintStyleFromLayer(layer: LayerNode, name?: string): SharedPaintStyle {
  const fills = structuredClone(resolveLayerFills(layer));
  return {
    id: createId('pstyle'),
    name: name || `${layer.name} Fill`,
    fills: fills.length > 0 ? fills : [createSolidFillPaint(layer.fill.color, layer.fill.opacity, true)],
  };
}

export function createTextStyleFromLayer(layer: LayerNode, name?: string): SharedTextStyle | null {
  const typo = layer.typography;
  if (!typo) return null;
  return {
    id: createId('tstyle'),
    name: name || `${layer.name} Type`,
    fontFamily: typo.fontFamily,
    weight: typo.weight,
    fontSize: typo.fontSize,
    letterSpacing: typo.letterSpacing,
    lineHeight: typo.lineHeight,
    textCase: typo.textCase,
    decoration: typo.decoration,
    variableAxes: typo.variableAxes ? { ...typo.variableAxes } : undefined,
    openTypeFeatures: typo.openTypeFeatures ? { ...typo.openTypeFeatures } : undefined,
  };
}

export function setVariableCollectionMode(
  doc: DesignSystemContext,
  collectionId: string,
  mode: string,
): boolean {
  const col: DesignVariableCollection | undefined = doc.variableCollections?.find((c) => c.id === collectionId);
  if (!col || !col.modes.includes(mode)) return false;
  col.activeMode = mode;
  return true;
}

function hasAnyStyleOrVariableBinding(layer: LayerNode): boolean {
  if (layer.fillStyleId || layer.textStyleId) return true;
  if (layer.variableBindings && Object.keys(layer.variableBindings).length > 0) return true;
  if (layer.children?.some((c) => hasAnyStyleOrVariableBinding(c))) return true;
  return false;
}

/**
 * Pure, non-mutating resolver that applies linked `fillStyleId`, `textStyleId`, and
 * mode-aware `variableBindings` recursively across a layer subtree.
 * Returns the original layer reference untouched if no bindings exist (zero overhead).
 */
export function resolveLayerStylesAndVariables(
  layer: LayerNode,
  ctx: DesignSystemContext | undefined | null,
): LayerNode {
  if (!ctx || !hasAnyStyleOrVariableBinding(layer)) return layer;

  const clone: LayerNode = structuredClone(layer);

  const applyRecursive = (node: LayerNode) => {
    // 1. Shared Paint Style
    if (node.fillStyleId && ctx.paintStyles?.length) {
      const style = ctx.paintStyles.find((s) => s.id === node.fillStyleId);
      if (style && style.fills.length > 0) {
        node.fills = structuredClone(style.fills);
        syncLegacyFill(node);
      }
    }

    // 2. Shared Text Style
    if (node.textStyleId && node.typography && ctx.textStyles?.length) {
      const style = ctx.textStyles.find((s) => s.id === node.textStyleId);
      if (style) {
        node.typography.fontFamily = style.fontFamily;
        node.typography.weight = style.weight;
        node.typography.fontSize = style.fontSize;
        node.typography.letterSpacing = style.letterSpacing;
        node.typography.lineHeight = style.lineHeight;
        if (style.textCase) node.typography.textCase = style.textCase;
        if (style.decoration) node.typography.decoration = style.decoration;
        if (style.variableAxes) node.typography.variableAxes = { ...style.variableAxes };
        if (style.openTypeFeatures) node.typography.openTypeFeatures = { ...style.openTypeFeatures };
      }
    }

    // 3. Mode-Aware Design Variable Bindings
    const vb = node.variableBindings;
    if (vb) {
      if (vb.fillColor) {
        const val = resolveVariableValue(ctx, vb.fillColor);
        if (typeof val === 'string') {
          setTopSolidFillColor(node, val);
        }
      }
      if (vb.strokeColor) {
        const val = resolveVariableValue(ctx, vb.strokeColor);
        if (typeof val === 'string') {
          const hex = normalizeHex(val);
          if (hex) {
            const strokes = ensureLayerStrokes(node);
            if (strokes.length > 0) {
              const top = [...strokes].reverse().find((s) => s.enabled) ?? strokes[strokes.length - 1];
              top.color = hex;
            } else {
              strokes.push(createStrokePaint({ color: hex, width: 2 }));
            }
            syncLegacyStroke(node);
          }
        }
      }
      if (vb.opacity) {
        const val = resolveVariableValue(ctx, vb.opacity);
        if (typeof val === 'number' && Number.isFinite(val)) {
          node.opacity = Math.min(100, Math.max(0, val));
        }
      }
      if (vb.cornerRadius) {
        const val = resolveVariableValue(ctx, vb.cornerRadius);
        if (typeof val === 'number' && Number.isFinite(val)) {
          node.cornerRadius = Math.min(100, Math.max(0, val));
        }
      }
      if (vb.gap && node.autoLayout) {
        const val = resolveVariableValue(ctx, vb.gap);
        if (typeof val === 'number' && Number.isFinite(val)) {
          node.autoLayout.gap = Math.max(0, val);
        }
      }
      if (vb.paddingX && node.autoLayout) {
        const val = resolveVariableValue(ctx, vb.paddingX);
        if (typeof val === 'number' && Number.isFinite(val)) {
          const clamped = Math.max(0, val);
          node.autoLayout.paddingX = clamped;
          node.autoLayout.paddingLeft = clamped;
          node.autoLayout.paddingRight = clamped;
        }
      }
      if (vb.paddingY && node.autoLayout) {
        const val = resolveVariableValue(ctx, vb.paddingY);
        if (typeof val === 'number' && Number.isFinite(val)) {
          const clamped = Math.max(0, val);
          node.autoLayout.paddingY = clamped;
          node.autoLayout.paddingTop = clamped;
          node.autoLayout.paddingBottom = clamped;
        }
      }
      if (vb.text && node.typography) {
        const val = resolveVariableValue(ctx, vb.text);
        if (typeof val === 'string') {
          node.typography.text = val;
        }
      }
    }

    if (node.children?.length) {
      for (const child of node.children) applyRecursive(child);
    }
  };

  applyRecursive(clone);
  return clone;
}

/**
 * Deterministic revision signature of all shared styles, variables, active modes, and components
 * so `SceneGraphBuilder` invalidates automatically whenever any shared definition changes.
 */
export function computeDesignSystemRevision(ctx: DesignSystemContext | undefined | null): string {
  if (!ctx) return 'empty';
  const hasAny =
    (ctx.components?.length ?? 0) > 0 ||
    (ctx.componentSets?.length ?? 0) > 0 ||
    (ctx.paintStyles?.length ?? 0) > 0 ||
    (ctx.textStyles?.length ?? 0) > 0 ||
    (ctx.variables?.length ?? 0) > 0;
  if (!hasAny) return 'empty';
  const modesSig = (ctx.variableCollections ?? []).map((c) => `${c.id}:${c.activeMode}`).join(',');
  const varsSig = (ctx.variables ?? []).map((v: DesignVariable) => `${v.id}:${JSON.stringify(v.valuesByMode)}`).join(',');
  const psSig = (ctx.paintStyles ?? []).map((s) => `${s.id}:${JSON.stringify(s.fills)}`).join(',');
  const tsSig = (ctx.textStyles ?? [])
    .map(
      (s) =>
        `${s.id}:${s.fontFamily}:${s.weight}:${s.fontSize}:${s.letterSpacing}:${s.lineHeight}:${s.textCase ?? ''}:${s.decoration ?? ''}:${JSON.stringify(s.variableAxes ?? {})}:${JSON.stringify(s.openTypeFeatures ?? {})}`,
    )
    .join(',');
  const setSig = (ctx.componentSets ?? [])
    .map((s) => `${s.id}:${s.defaultComponentId}:${s.componentIds.join('.')}`)
    .join(',');
  const cmpSig = (ctx.components ?? []).map((c) => `${c.id}:${c.name}:${JSON.stringify(c.variantValues ?? {})}:${JSON.stringify(c.source)}`).join(',');
  return `${modesSig}|${varsSig}|${psSig}|${tsSig}|${setSig}|${cmpSig}`;
}
