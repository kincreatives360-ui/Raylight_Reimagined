import { applyFrameResizeConstraints, syncAutoLayoutPositions } from '@/engine/layout/auto-layout';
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

export function alignSelectedLayersInShot(
  shot: ShotNode,
  selectedIds: readonly string[],
  axis: AlignAxis,
  compSize: { width: number; height: number },
  mode: AlignTargetMode = 'selection',
  keyLayerId?: string | null,
): number {
  const layers = collectLayersByIds(shot, selectedIds);
  const patches = computeAlignTransforms(layers, axis, compSize, mode, keyLayerId);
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
  const layers = collectLayersByIds(shot, selectedIds);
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
    layer.transform.x = p.x;
    layer.transform.y = p.y;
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
  const editable = filterEditableLayers(collectLayersByIds(shot, selectedIds));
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
  const layers = collectLayersByIds(shot, selectedIds);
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
  const layers = collectLayersByIds(shot, selectedIds);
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
 * scales width, height, stroke width, text font size, and nested children cleanly by `factor`.
 */
export function scaleLayerProportionally(
  layer: LayerNode,
  factor: number,
  shot?: ShotNode,
): void {
  if (layer.locked || !Number.isFinite(factor) || factor <= 0) return;
  const clamped = Math.max(0.05, Math.min(20, factor));
  const prevW = layer.transform.width;
  const prevH = layer.transform.height;
  const nextW = Math.max(4, Math.round(prevW * clamped * 100) / 100);
  const nextH = Math.max(4, Math.round(prevH * clamped * 100) / 100);
  layer.transform.width = nextW;
  layer.transform.height = nextH;

  if (layer.stroke.enabled) {
    layer.stroke.width = Math.max(0.2, Math.round(layer.stroke.width * clamped * 100) / 100);
  }
  if (layer.typography) {
    layer.typography.fontSize = Math.max(4, Math.round(layer.typography.fontSize * clamped * 10) / 10);
  }
  if (layer.type === 'frame') {
    if (layer.autoLayout?.enabled) {
      layer.autoLayout.gap = Math.round(layer.autoLayout.gap * clamped * 10) / 10;
      layer.autoLayout.crossGap = Math.round(layer.autoLayout.crossGap * clamped * 10) / 10;
      layer.autoLayout.paddingX = Math.round(layer.autoLayout.paddingX * clamped * 10) / 10;
      layer.autoLayout.paddingY = Math.round(layer.autoLayout.paddingY * clamped * 10) / 10;
      syncAutoLayoutPositions(layer);
    } else {
      applyFrameResizeConstraints(layer, prevW, prevH, nextW, nextH);
    }
  } else if (layer.children?.length) {
    for (const child of layer.children) {
      child.transform.x = Math.round(child.transform.x * clamped * 100) / 100;
      child.transform.y = Math.round(child.transform.y * clamped * 100) / 100;
      scaleLayerProportionally(child, clamped);
    }
  }

  if (shot) {
    const parent = findParentLayerById(shot.layers, layer.id);
    if (parent?.type === 'frame' && parent.autoLayout?.enabled) {
      syncAutoLayoutPositions(parent);
    }
  }
}
