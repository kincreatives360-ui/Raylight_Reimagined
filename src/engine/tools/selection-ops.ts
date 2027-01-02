import { syncLegacyStroke } from '@/engine/paint/paint-model';
import {
  computeAlignTransforms,
  computeDistributeTransforms,
  computeFlipTransforms,
  computeSmartSelectionGapTransforms,
  detectSmartSelection,
  filterEditableLayers,
  type AlignAxis,
  type AlignTargetMode,
  type DistributeAxis,
  type FlipAxis,
} from '@/engine/tools/selection-geometry';
import { findLayerById, findParentLayerById } from '@/lib/layer-tree-ops';
import type { LayerNode, ShotNode } from '@/model/project-document';

function collectLayersByIds(shot: ShotNode, ids: readonly string[]): LayerNode[] {
  const result: LayerNode[] = [];
  for (const id of ids) {
    const hit = findLayerById(shot.layers, id);
    if (hit) result.push(hit);
  }
  return result;
}

/**
 * Returns true when `layer` is positioned dynamically as a flow child inside an enabled Auto Layout frame.
 * Direct x/y mutations (align, distribute, nudge, smart-selection) must skip flow children so their
 * fallback coordinates are never silently corrupted while Auto Layout owns placement.
 */
export function isAutoLayoutFlowChild(shot: ShotNode, layer: LayerNode): boolean {
  const parent = findParentLayerById(shot.layers, layer.id);
  if (!parent || parent.type !== 'frame' || !parent.autoLayout?.enabled) return false;
  return layer.autoLayoutChild?.placement !== 'ignore';
}

function collectPositionEditableLayers(
  shot: ShotNode,
  ids: readonly string[],
  requireSharedParent: boolean,
): { layers: LayerNode[]; sharedParent: LayerNode | null } {
  const editable = filterEditableLayers(collectLayersByIds(shot, ids)).filter(
    (layer) => !isAutoLayoutFlowChild(shot, layer),
  );
  if (editable.length === 0) return { layers: [], sharedParent: null };
  const firstParent = findParentLayerById(shot.layers, editable[0].id);
  if (!requireSharedParent) return { layers: editable, sharedParent: firstParent };
  const firstParentId = firstParent?.id ?? null;
  const sameParent = editable.filter(
    (layer) => (findParentLayerById(shot.layers, layer.id)?.id ?? null) === firstParentId,
  );
  return { layers: sameParent, sharedParent: firstParent };
}

export function alignSelectedLayersInShot(
  shot: ShotNode,
  selectedIds: readonly string[],
  axis: AlignAxis,
  compSize: { width: number; height: number },
  mode: AlignTargetMode = 'selection',
  keyLayerId?: string | null,
): number {
  const { layers, sharedParent } = collectPositionEditableLayers(shot, selectedIds, mode !== 'canvas');
  if (layers.length === 0) return 0;

  // In canvas mode, align each layer against its own container bounds (parent frame if nested, else comp)
  if (mode === 'canvas') {
    let changed = 0;
    for (const layer of layers) {
      const parent = findParentLayerById(shot.layers, layer.id);
      const containerSize =
        parent && parent.type === 'frame'
          ? { width: parent.transform.width, height: parent.transform.height }
          : compSize;
      const patches = computeAlignTransforms([layer], axis, containerSize, 'canvas');
      for (const p of patches) {
        if (layer.transform.x !== p.x || layer.transform.y !== p.y) {
          layer.transform.x = p.x;
          layer.transform.y = p.y;
          changed++;
        }
      }
    }
    return changed;
  }

  const containerSize =
    sharedParent && sharedParent.type === 'frame'
      ? { width: sharedParent.transform.width, height: sharedParent.transform.height }
      : compSize;
  const patches = computeAlignTransforms(layers, axis, containerSize, mode, keyLayerId);
  let changed = 0;
  for (const p of patches) {
    const layer = findLayerById(shot.layers, p.id);
    if (!layer || layer.locked || !layer.visible) continue;
    if (layer.transform.x !== p.x || layer.transform.y !== p.y) {
      layer.transform.x = p.x;
      layer.transform.y = p.y;
      changed++;
    }
  }
  return changed;
}

export function distributeSelectedLayersInShot(
  shot: ShotNode,
  selectedIds: readonly string[],
  axis: DistributeAxis,
): number {
  const { layers } = collectPositionEditableLayers(shot, selectedIds, true);
  if (layers.length < 3) return 0;
  const patches = computeDistributeTransforms(layers, axis);
  let changed = 0;
  for (const p of patches) {
    const layer = findLayerById(shot.layers, p.id);
    if (!layer || layer.locked || !layer.visible) continue;
    if (layer.transform.x !== p.x || layer.transform.y !== p.y) {
      layer.transform.x = p.x;
      layer.transform.y = p.y;
      changed++;
    }
  }
  return changed;
}

export function flipSelectedLayersInShot(
  shot: ShotNode,
  selectedIds: readonly string[],
  axis: FlipAxis,
): number {
  const layers = collectLayersByIds(shot, selectedIds);
  const patches = computeFlipTransforms(layers, axis);
  for (const p of patches) {
    const layer = findLayerById(shot.layers, p.id);
    if (!layer || layer.locked || !layer.visible) continue;
    const flowChild = isAutoLayoutFlowChild(shot, layer);
    if (!flowChild) {
      layer.transform.x = p.x;
      layer.transform.y = p.y;
    }
    layer.transform.tiltX = p.tiltX;
    layer.transform.tiltY = p.tiltY;
    layer.transform.rotation = p.rotation;
  }
  return patches.length;
}

export function nudgeSelectedLayersInShot(
  shot: ShotNode,
  selectedIds: readonly string[],
  dx: number,
  dy: number,
): number {
  const { layers: editable } = collectPositionEditableLayers(shot, selectedIds, false);
  for (const layer of editable) {
    layer.transform.x = Math.round((layer.transform.x + dx) * 100) / 100;
    layer.transform.y = Math.round((layer.transform.y + dy) * 100) / 100;
  }
  return editable.length;
}

export function applySmartSelectionGapInShot(
  shot: ShotNode,
  selectedIds: readonly string[],
  gap: number,
): number {
  const { layers } = collectPositionEditableLayers(shot, selectedIds, true);
  if (layers.length < 2) return 0;
  const patches = computeSmartSelectionGapTransforms(layers, gap);
  for (const p of patches) {
    const layer = findLayerById(shot.layers, p.id);
    if (!layer || layer.locked || !layer.visible) continue;
    layer.transform.x = p.x;
    layer.transform.y = p.y;
  }
  return patches.length;
}

export function tidySmartSelectionInShot(
  shot: ShotNode,
  selectedIds: readonly string[],
): number {
  const { layers } = collectPositionEditableLayers(shot, selectedIds, true);
  if (layers.length < 2) return 0;
  const run = detectSmartSelection(layers);
  if (!run) return 0;
  const targetGap = Math.max(0, Math.round(run.averageGap));
  const patches = computeSmartSelectionGapTransforms(layers, targetGap, run.axis);
  const firstLayer = findLayerById(shot.layers, run.orderedIds[0]);
  const crossAlign = firstLayer ? (run.axis === 'horizontal' ? firstLayer.transform.y : firstLayer.transform.x) : null;

  for (const p of patches) {
    const layer = findLayerById(shot.layers, p.id);
    if (!layer || layer.locked || !layer.visible) continue;
    layer.transform.x = run.axis === 'vertical' && crossAlign !== null ? crossAlign : p.x;
    layer.transform.y = run.axis === 'horizontal' && crossAlign !== null ? crossAlign : p.y;
  }
  return patches.length;
}

/**
 * Scales a layer proportionally (Figma/Raylight `K` Scale tool):
 * scales width, height, multi-strokes + dash arrays, vector paths, text font size,
 * Auto Layout padding/gaps/grid gaps, and nested children cleanly by `factor`.
 */
export function scaleLayerProportionally(
  layer: LayerNode,
  factor: number,
): void {
  if (layer.locked || !Number.isFinite(factor) || factor <= 0) return;
  const clamped = Math.max(0.05, Math.min(20, factor));
  const prevW = layer.transform.width;
  const prevH = layer.transform.height;
  const nextW = Math.max(4, Math.round(prevW * clamped * 100) / 100);
  const nextH = Math.max(4, Math.round(prevH * clamped * 100) / 100);
  layer.transform.width = nextW;
  layer.transform.height = nextH;

  // Scale all Milestone C multi-strokes (width + dash arrays) and keep legacy stroke synced
  if (layer.strokes && layer.strokes.length > 0) {
    for (const s of layer.strokes) {
      s.width = Math.max(0.2, Math.round(s.width * clamped * 100) / 100);
      if (s.dash && s.dash.length > 0) {
        s.dash = s.dash.map((d) => Math.max(0.5, Math.round(d * clamped * 100) / 100));
      }
    }
    syncLegacyStroke(layer);
  } else if (layer.stroke.enabled) {
    layer.stroke.width = Math.max(0.2, Math.round(layer.stroke.width * clamped * 100) / 100);
  }

  // Scale Milestone B cubic Bézier VectorGeometry coordinates & handles proportionally
  if (layer.vectorGeometry) {
    for (const sp of layer.vectorGeometry.subpaths) {
      for (const pt of sp.points) {
        pt.x = Math.round(pt.x * clamped * 100) / 100;
        pt.y = Math.round(pt.y * clamped * 100) / 100;
        if (pt.handleIn) {
          pt.handleIn.x = Math.round(pt.handleIn.x * clamped * 100) / 100;
          pt.handleIn.y = Math.round(pt.handleIn.y * clamped * 100) / 100;
        }
        if (pt.handleOut) {
          pt.handleOut.x = Math.round(pt.handleOut.x * clamped * 100) / 100;
          pt.handleOut.y = Math.round(pt.handleOut.y * clamped * 100) / 100;
        }
      }
    }
  } else if (layer.vectorPoints?.length) {
    for (const pt of layer.vectorPoints) {
      pt.x = Math.round(pt.x * clamped * 100) / 100;
      pt.y = Math.round(pt.y * clamped * 100) / 100;
    }
  }

  if (layer.typography) {
    layer.typography.fontSize = Math.max(4, Math.round(layer.typography.fontSize * clamped * 10) / 10);
  }

  const isAutoLayoutFrame = layer.type === 'frame' && Boolean(layer.autoLayout?.enabled);
  if (isAutoLayoutFrame && layer.autoLayout) {
    const al = layer.autoLayout;
    al.gap = Math.round(al.gap * clamped * 10) / 10;
    al.crossGap = Math.round(al.crossGap * clamped * 10) / 10;
    al.paddingX = Math.round(al.paddingX * clamped * 10) / 10;
    al.paddingY = Math.round(al.paddingY * clamped * 10) / 10;
    if (typeof al.paddingTop === 'number') al.paddingTop = Math.round(al.paddingTop * clamped * 10) / 10;
    if (typeof al.paddingRight === 'number') al.paddingRight = Math.round(al.paddingRight * clamped * 10) / 10;
    if (typeof al.paddingBottom === 'number') al.paddingBottom = Math.round(al.paddingBottom * clamped * 10) / 10;
    if (typeof al.paddingLeft === 'number') al.paddingLeft = Math.round(al.paddingLeft * clamped * 10) / 10;
    if (al.grid) {
      al.grid.columnGap = Math.round(al.grid.columnGap * clamped * 10) / 10;
      al.grid.rowGap = Math.round(al.grid.rowGap * clamped * 10) / 10;
    }
  }

  // Scale children proportionally for both groups and frames (without clobbering Auto Layout flow positions)
  if (layer.children?.length) {
    for (const child of layer.children) {
      const isFlowChild = isAutoLayoutFrame && child.autoLayoutChild?.placement !== 'ignore';
      if (!isFlowChild) {
        child.transform.x = Math.round(child.transform.x * clamped * 100) / 100;
        child.transform.y = Math.round(child.transform.y * clamped * 100) / 100;
      }
      scaleLayerProportionally(child, clamped);
    }
  }
}
