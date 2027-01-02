import {
  resolveLayerStylesAndVariables,
  type DesignSystemContext,
} from '@/engine/design-system/styles-and-variables';
import {
  resolveLayerFills,
  resolveLayerStrokes,
  setTopSolidFillColor,
  syncLegacyFill,
  syncLegacyStroke,
} from '@/engine/paint/paint-model';
import { clonePlain } from '@/lib/clone-plain';
import { cloneLayerWithFreshIds } from '@/lib/layer-tree-ops';
import { createId } from '@/model/factories';
import type {
  ComponentDefinition,
  ComponentPropertyDef,
  ComponentSetDefinition,
  InstanceNodeOverride,
  LayerNode,
  ProjectDocument,
} from '@/model/project-document';

const MAX_INSTANCE_DEPTH = 8;

function stampSourceNodeIds(node: LayerNode): LayerNode {
  const out = clonePlain(node);
  const walk = (n: LayerNode) => {
    if (!n.sourceNodeId) n.sourceNodeId = n.id;
    if (n.children?.length) {
      for (const c of n.children) walk(c);
    }
  };
  walk(out);
  return out;
}

/**
 * Creates a reusable `ComponentDefinition` from an existing `LayerNode` tree,
 * preserving stable source node IDs for deterministic instance overrides.
 */
export function createComponentFromLayer(
  layer: LayerNode,
  name?: string,
  opts?: {
    componentSetId?: string | null;
    variantValues?: Record<string, string>;
    properties?: ComponentPropertyDef[];
  },
): ComponentDefinition {
  const source = stampSourceNodeIds(layer);
  delete source.componentInstance;
  source.transform.x = 0;
  source.transform.y = 0;
  return {
    id: createId('cmp'),
    name: name || layer.name || 'Component',
    componentSetId: opts?.componentSetId ?? null,
    variantValues: opts?.variantValues,
    source,
    properties: opts?.properties,
  };
}

/**
 * Builds a `ComponentSetDefinition` (variant group) and its child `ComponentDefinition`s
 * from a list of variant definitions, computing `variantAxes` automatically.
 */
export function createComponentSet(
  name: string,
  variants: Array<{
    name?: string;
    variantValues: Record<string, string>;
    layer: LayerNode;
    properties?: ComponentPropertyDef[];
  }>,
): { componentSet: ComponentSetDefinition; components: ComponentDefinition[] } {
  const setId = createId('cset');
  const axesMap = new Map<string, Set<string>>();
  const components: ComponentDefinition[] = [];

  for (const v of variants) {
    for (const [axis, val] of Object.entries(v.variantValues)) {
      let set = axesMap.get(axis);
      if (!set) {
        set = new Set<string>();
        axesMap.set(axis, set);
      }
      set.add(val);
    }
    const label =
      v.name ||
      Object.entries(v.variantValues)
        .map(([k, val]) => `${k}=${val}`)
        .join(', ');
    components.push(
      createComponentFromLayer(v.layer, `${name} / ${label}`, {
        componentSetId: setId,
        variantValues: { ...v.variantValues },
        properties: v.properties,
      }),
    );
  }

  const variantAxes: Record<string, string[]> = {};
  for (const [axis, vals] of axesMap.entries()) {
    variantAxes[axis] = Array.from(vals);
  }

  const componentSet: ComponentSetDefinition = {
    id: setId,
    name,
    variantAxes,
    defaultComponentId: components[0]?.id ?? '',
    componentIds: components.map((c) => c.id),
  };

  return { componentSet, components };
}

/**
 * Finds the best-matching variant `ComponentDefinition` inside a `ComponentSetDefinition`
 * for the requested `variantSelection` (exact match first, then highest axis overlap, then default).
 */
export function resolveVariantComponent(
  ctx: DesignSystemContext | undefined | null,
  componentSetId: string,
  selection?: Record<string, string>,
): ComponentDefinition | null {
  if (!ctx?.components?.length || !ctx.componentSets?.length) return null;
  const set = ctx.componentSets.find((s) => s.id === componentSetId);
  if (!set) return null;
  const members = set.componentIds
    .map((id) => ctx.components?.find((c) => c.id === id))
    .filter((c): c is ComponentDefinition => Boolean(c));
  if (members.length === 0) return null;

  if (!selection || Object.keys(selection).length === 0) {
    return members.find((m) => m.id === set.defaultComponentId) ?? members[0];
  }

  const entries = Object.entries(selection);
  let best = members.find((m) => m.id === set.defaultComponentId) ?? members[0];
  let bestScore = -1;

  for (const member of members) {
    const vals = member.variantValues ?? {};
    let score = 0;
    for (const [axis, targetVal] of entries) {
      if (vals[axis] === targetVal) score += 1;
    }
    if (score === entries.length) return member;
    if (score > bestScore) {
      bestScore = score;
      best = member;
    }
  }
  return best;
}

function applyNodeOverride(node: LayerNode, override: InstanceNodeOverride): void {
  if (typeof override.visible === 'boolean') node.visible = override.visible;
  if (typeof override.opacity === 'number' && Number.isFinite(override.opacity)) {
    node.opacity = Math.min(100, Math.max(0, override.opacity));
  }
  if (typeof override.cornerRadius === 'number' && Number.isFinite(override.cornerRadius)) {
    node.cornerRadius = Math.min(100, Math.max(0, override.cornerRadius));
  }
  if (typeof override.assetId === 'string') node.assetId = override.assetId;
  if (typeof override.text === 'string' && node.typography) {
    node.typography.text = override.text;
  }
  if (Array.isArray(override.fills)) {
    node.fills = structuredClone(override.fills);
    syncLegacyFill(node);
  } else if (typeof override.fillColor === 'string') {
    setTopSolidFillColor(node, override.fillColor);
  }
  if (Array.isArray(override.strokes)) {
    node.strokes = structuredClone(override.strokes);
    syncLegacyStroke(node);
  }
  if (typeof override.componentId === 'string' && node.componentInstance) {
    node.componentInstance = {
      ...node.componentInstance,
      componentId: override.componentId,
    };
  }
}

function cloneSourceChildrenForInstance(
  sourceChildren: LayerNode[] | undefined,
  instanceId: string,
): LayerNode[] | undefined {
  if (!sourceChildren) return undefined;
  const mapNode = (src: LayerNode): LayerNode => {
    const stableKey = src.sourceNodeId || src.id;
    const copy: LayerNode = structuredClone(src);
    copy.id = `${instanceId}__${stableKey}`;
    copy.sourceNodeId = stableKey;
    if (copy.children?.length) {
      copy.children = copy.children.map(mapNode);
    }
    return copy;
  };
  return sourceChildren.map(mapNode);
}

/**
 * Creates a live linked `LayerNode` instance bound to a `ComponentDefinition` (or `ComponentSetDefinition`).
 */
export function instantiateComponent(
  componentId: string,
  ctx: DesignSystemContext,
  opts?: {
    name?: string;
    x?: number;
    y?: number;
    variantSelection?: Record<string, string>;
  },
): LayerNode | null {
  const direct = ctx.components?.find((c) => c.id === componentId) ?? null;
  const fromSet = direct?.componentSetId && opts?.variantSelection
    ? resolveVariantComponent(ctx, direct.componentSetId, opts.variantSelection)
    : direct;
  const def = fromSet ?? direct;
  if (!def) return null;

  const instanceId = createId('inst');
  const root: LayerNode = structuredClone(def.source);
  root.id = instanceId;
  root.sourceNodeId = def.source.sourceNodeId || def.source.id;
  root.name = opts?.name || def.name;
  root.transform.x = opts?.x ?? 0;
  root.transform.y = opts?.y ?? 0;
  root.children = cloneSourceChildrenForInstance(def.source.children, instanceId);
  root.componentInstance = {
    componentId: def.id,
    componentSetId: def.componentSetId ?? null,
    variantSelection: def.variantValues ? { ...def.variantValues } : opts?.variantSelection,
    propertyValues: {},
    overrides: {},
  };
  return root;
}

/**
 * Pure, cycle-safe resolver for a `ComponentInstance` layer against its source `ComponentDefinition`
 * (or selected `ComponentSetDefinition` variant).
 * - Preserves the instance's own transform, animations, constraints, layoutSizing, and explicit overrides.
 * - Handles nested component instances and missing/deleted source components gracefully.
 */
export function resolveComponentInstance(
  instanceLayer: LayerNode,
  ctx: DesignSystemContext | undefined | null,
  depth = 0,
): LayerNode {
  const ref = instanceLayer.componentInstance;
  if (!ref || !ctx || depth >= MAX_INSTANCE_DEPTH) return instanceLayer;

  let def: ComponentDefinition | null = null;
  if (ref.componentSetId && ref.variantSelection) {
    def = resolveVariantComponent(ctx, ref.componentSetId, ref.variantSelection);
  }
  if (!def) {
    def = ctx.components?.find((c) => c.id === ref.componentId) ?? null;
  }
  // Deleted source component: fall back safely to the instance's cached layer tree
  if (!def) return instanceLayer;

  const resolved: LayerNode = structuredClone(def.source);
  resolved.id = instanceLayer.id;
  resolved.sourceNodeId = def.source.sourceNodeId || def.source.id;
  resolved.name = instanceLayer.name;
  resolved.visible = instanceLayer.visible;
  resolved.locked = instanceLayer.locked;
  resolved.pinnedToTop = instanceLayer.pinnedToTop;
  resolved.clipStart = instanceLayer.clipStart;
  resolved.clipDuration = instanceLayer.clipDuration;
  resolved.animations = structuredClone(instanceLayer.animations);
  resolved.entrance = instanceLayer.entrance ? structuredClone(instanceLayer.entrance) : undefined;
  resolved.exit = instanceLayer.exit ? structuredClone(instanceLayer.exit) : undefined;
  resolved.constraints = instanceLayer.constraints ? { ...instanceLayer.constraints } : resolved.constraints;
  resolved.autoLayoutChild = instanceLayer.autoLayoutChild
    ? { ...instanceLayer.autoLayoutChild }
    : resolved.autoLayoutChild;
  resolved.layoutSizing = instanceLayer.layoutSizing ? { ...instanceLayer.layoutSizing } : resolved.layoutSizing;
  if (instanceLayer.fillStyleId !== undefined) resolved.fillStyleId = instanceLayer.fillStyleId;
  if (instanceLayer.textStyleId !== undefined) resolved.textStyleId = instanceLayer.textStyleId;
  if (instanceLayer.variableBindings) {
    resolved.variableBindings = {
      ...(resolved.variableBindings ?? {}),
      ...instanceLayer.variableBindings,
    };
  }
  resolved.componentInstance = structuredClone(ref);
  resolved.componentInstance.componentId = def.id;

  // Preserve instance placement/rotation/scale; inherit variant's width/height when variant switched
  const variantSwitched = def.id !== ref.componentId;
  resolved.transform = {
    ...resolved.transform,
    x: instanceLayer.transform.x,
    y: instanceLayer.transform.y,
    z: instanceLayer.transform.z,
    rotation: instanceLayer.transform.rotation,
    tiltX: instanceLayer.transform.tiltX,
    tiltY: instanceLayer.transform.tiltY,
    scale: instanceLayer.transform.scale,
    width: variantSwitched ? def.source.transform.width : instanceLayer.transform.width,
    height: variantSwitched ? def.source.transform.height : instanceLayer.transform.height,
  };

  resolved.children = cloneSourceChildrenForInstance(def.source.children, instanceLayer.id);

  // Apply root overrides
  const overrides = ref.overrides ?? {};
  const rootOverride = overrides['__root__'] ?? overrides[resolved.sourceNodeId];
  if (rootOverride) applyNodeOverride(resolved, rootOverride);

  // Apply exposed text/boolean propertyValues and descendant overrides (resolving nested instances BEFORE visual overrides!)
  const propValues = ref.propertyValues ?? {};
  const applyTreeOverridesAndNested = (node: LayerNode, isRoot: boolean): LayerNode => {
    let cur = node;
    const key = cur.sourceNodeId || cur.id;
    const ov = !isRoot ? overrides[key] : undefined;

    // 1. If a nested instance has a componentId swap override, apply swap before resolving nested source
    if (ov?.componentId && cur.componentInstance) {
      cur.componentInstance = {
        ...cur.componentInstance,
        componentId: ov.componentId,
      };
    }

    // 2. Resolve nested component instance first so outer overrides win over the nested component's defaults
    if (!isRoot && cur.componentInstance) {
      cur = resolveComponentInstance(cur, ctx, depth + 1);
    }

    // 3. Apply outer visual/text/visibility overrides and exposed propertyValues
    if (ov) applyNodeOverride(cur, ov);
    if (cur.typography && typeof propValues[cur.name] === 'string') {
      cur.typography.text = propValues[cur.name] as string;
    }
    if (typeof propValues[cur.name] === 'boolean') {
      cur.visible = propValues[cur.name] as boolean;
    }

    if (cur.children?.length) {
      cur.children = cur.children.map((child) => applyTreeOverridesAndNested(child, false));
    }
    return cur;
  };

  applyTreeOverridesAndNested(resolved, true);
  return resolved;
}

/**
 * Records an explicit per-node override on a component instance (keyed by stable source node ID).
 */
export function setInstanceOverride(
  instanceLayer: LayerNode,
  sourceNodeId: string,
  patch: InstanceNodeOverride,
): void {
  if (!instanceLayer.componentInstance) return;
  if (!instanceLayer.componentInstance.overrides) {
    instanceLayer.componentInstance.overrides = {};
  }
  const prev = instanceLayer.componentInstance.overrides[sourceNodeId] ?? {};
  instanceLayer.componentInstance.overrides[sourceNodeId] = { ...prev, ...patch };
}

export function resetInstanceOverrides(instanceLayer: LayerNode): void {
  if (!instanceLayer.componentInstance) return;
  instanceLayer.componentInstance.overrides = {};
  instanceLayer.componentInstance.propertyValues = {};
}

/**
 * Finds the nearest ancestor (or self) that owns a `componentInstance` binding for `layerId`.
 */
export function findOwningComponentInstance(
  shotLayers: LayerNode[],
  layerId: string,
): LayerNode | null {
  const findOwner = (nodes: LayerNode[], activeInstance: LayerNode | null): LayerNode | null => {
    for (const node of nodes) {
      const nextOwner = node.componentInstance ? node : activeInstance;
      if (node.id === layerId) return nextOwner;
      if (node.children?.length) {
        const hit = findOwner(node.children, nextOwner);
        if (hit) return hit;
      }
    }
    return null;
  };
  return findOwner(shotLayers, null);
}

/**
 * Finds the nearest ancestor (or self) that owns a `componentInstance` binding for `layerId`,
 * compares `before` vs `after`, and records any changed overridable properties into
 * `owner.componentInstance.overrides` so edits in the Inspector survive source re-resolution.
 */
export function recordInstanceEditsAsOverrides(
  shotLayers: LayerNode[],
  editedLayerId: string,
  before: LayerNode,
  after: LayerNode,
): void {
  const owner = findOwningComponentInstance(shotLayers, editedLayerId);
  if (!owner?.componentInstance) return;

  const isRoot = owner.id === editedLayerId;
  const overrideKey = isRoot ? '__root__' : after.sourceNodeId || after.id;
  const patch: InstanceNodeOverride = {};

  if (after.visible !== before.visible) patch.visible = after.visible;
  if (after.opacity !== before.opacity) patch.opacity = after.opacity;
  if (after.cornerRadius !== before.cornerRadius) patch.cornerRadius = after.cornerRadius;
  if (after.assetId !== before.assetId && typeof after.assetId === 'string') patch.assetId = after.assetId;
  if (after.typography && before.typography && after.typography.text !== before.typography.text) {
    patch.text = after.typography.text;
  }
  if (JSON.stringify(after.fills ?? null) !== JSON.stringify(before.fills ?? null) && after.fills) {
    patch.fills = clonePlain(after.fills);
  } else if (
    after.fill.color !== before.fill.color ||
    after.fill.opacity !== before.fill.opacity ||
    after.fill.enabled !== before.fill.enabled
  ) {
    patch.fills = clonePlain(resolveLayerFills(after));
  }
  if (JSON.stringify(after.strokes ?? null) !== JSON.stringify(before.strokes ?? null) && after.strokes) {
    patch.strokes = clonePlain(after.strokes);
  } else if (
    after.stroke.color !== before.stroke.color ||
    after.stroke.width !== before.stroke.width ||
    after.stroke.enabled !== before.stroke.enabled ||
    after.stroke.opacity !== before.stroke.opacity
  ) {
    patch.strokes = clonePlain(resolveLayerStrokes(after));
  }

  if (Object.keys(patch).length > 0) {
    setInstanceOverride(owner, overrideKey, patch);
  }
}

/**
 * Detaches a component instance into independent, freely editable layers with fresh IDs.
 */
export function detachComponentInstance(
  instanceLayer: LayerNode,
  ctx?: DesignSystemContext | null,
): LayerNode {
  const resolved = ctx ? resolveComponentInstance(instanceLayer, ctx) : clonePlain(instanceLayer);
  const detached = cloneLayerWithFreshIds(resolved, new Map(), 0, false);
  detached.id = instanceLayer.id;
  detached.name = instanceLayer.name;
  const stripMeta = (n: LayerNode) => {
    delete n.componentInstance;
    delete n.sourceNodeId;
    if (n.children?.length) {
      for (const c of n.children) stripMeta(c);
    }
  };
  stripMeta(detached);
  return detached;
}

/**
 * Propagates source component updates to all linked instances (including nested instances)
 * across a `ProjectDocument` while preserving every instance's transform, animations,
 * variant selection, and explicit overrides.
 */
export function syncInstancesOfComponent(doc: ProjectDocument, componentId: string): number {
  let updatedCount = 0;
  const matchesTarget = (ref: LayerNode['componentInstance'] | undefined): boolean => {
    if (!ref) return false;
    if (ref.componentId === componentId) return true;
    return Boolean(
      ref.componentSetId &&
        doc.componentSets?.some(
          (s) => s.id === ref.componentSetId && s.componentIds.includes(componentId),
        ),
    );
  };
  const containsNestedMatch = (node: LayerNode): boolean => {
    if (matchesTarget(node.componentInstance)) return true;
    return Boolean(node.children?.some((c) => containsNestedMatch(c)));
  };

  const walk = (layers: LayerNode[]) => {
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      if (layer.componentInstance && containsNestedMatch(layer)) {
        layers[i] = resolveComponentInstance(layer, doc);
        updatedCount += 1;
      } else if (layer.children?.length) {
        walk(layer.children);
      }
    }
  };

  for (const comp of doc.canvas.comps) {
    for (const shot of comp.shots) {
      walk(shot.layers);
    }
  }
  walk(doc.canvas.looseLayers);
  return updatedCount;
}

function hasDesignSystemReference(layer: LayerNode): boolean {
  if (layer.componentInstance || layer.fillStyleId || layer.textStyleId) return true;
  if (layer.variableBindings && Object.keys(layer.variableBindings).length > 0) return true;
  if (layer.children?.some((c) => hasDesignSystemReference(c))) return true;
  return false;
}

/**
 * Unified pure design-system resolution entry point for rendering, selection, and export:
 * resolves component instances (including variants and nested instances) followed by
 * shared paint/text styles and mode-aware design variables.
 */
export function resolveLayerDesignSystem(
  layer: LayerNode,
  ctx: DesignSystemContext | undefined | null,
): LayerNode {
  if (!ctx || !hasDesignSystemReference(layer)) return layer;

  const resolveTree = (node: LayerNode): LayerNode => {
    let cur = node.componentInstance ? resolveComponentInstance(node, ctx) : node;
    if (cur.children?.length) {
      let changed = false;
      const nextChildren = cur.children.map((c) => {
        const rc = resolveTree(c);
        if (rc !== c) changed = true;
        return rc;
      });
      if (changed) {
        cur = cur === node ? { ...cur, children: nextChildren } : ((cur.children = nextChildren), cur);
      }
    }
    return cur;
  };

  const withInstances = resolveTree(layer);
  return resolveLayerStylesAndVariables(withInstances, ctx);
}
