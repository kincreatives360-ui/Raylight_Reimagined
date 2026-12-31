import { createId, createLayer } from '@/model/factories';
import type { LayerNode, ShotNode } from '@/model/project-document';

export function findLayerById(layers: LayerNode[], id: string): LayerNode | null {
  for (const layer of layers) {
    if (layer.id === id) return layer;
    if (layer.children) {
      const found = findLayerById(layer.children, id);
      if (found) return found;
    }
  }
  return null;
}

export function updateLayerById(
  layers: LayerNode[],
  id: string,
  updater: (layer: LayerNode) => void,
): boolean {
  for (const layer of layers) {
    if (layer.id === id) {
      updater(layer);
      return true;
    }
    if (layer.children && updateLayerById(layer.children, id, updater)) {
      return true;
    }
  }
  return false;
}

export function removeLayerById(layers: LayerNode[], id: string): LayerNode | null {
  for (let i = 0; i < layers.length; i++) {
    if (layers[i].id === id) {
      return layers.splice(i, 1)[0];
    }
    if (layers[i].children) {
      const removed = removeLayerById(layers[i].children!, id);
      if (removed) return removed;
    }
  }
  return null;
}

export function moveLayerOrder(
  layers: LayerNode[],
  id: string,
  direction: 'front' | 'forward' | 'backward' | 'back',
): boolean {
  const idx = layers.findIndex((l) => l.id === id);
  if (idx !== -1) {
    const [item] = layers.splice(idx, 1);
    if (direction === 'front') layers.unshift(item);
    else if (direction === 'back') layers.push(item);
    else if (direction === 'forward') layers.splice(Math.max(0, idx - 1), 0, item);
    else layers.splice(Math.min(layers.length, idx + 1), 0, item);
    return true;
  }
  for (const layer of layers) {
    if (layer.children && moveLayerOrder(layer.children, id, direction)) return true;
  }
  return false;
}

export function groupLayersInShot(shot: ShotNode, selectedIds: string[]): LayerNode | null {
  if (selectedIds.length === 0) return null;
  const extracted: LayerNode[] = [];
  for (const id of selectedIds) {
    const removed = removeLayerById(shot.layers, id);
    if (removed) extracted.push(removed);
  }
  if (extracted.length === 0) return null;
  const group = createLayer('group', 'Group');
  group.children = extracted;
  shot.layers.unshift(group);
  return group;
}

export function ungroupLayerInShot(shot: ShotNode, groupId: string): boolean {
  const ungroupInList = (list: LayerNode[]): boolean => {
    const idx = list.findIndex((layer) => layer.id === groupId && layer.type === 'group');
    if (idx >= 0) {
      const children = list[idx].children ?? [];
      list.splice(idx, 1, ...children);
      return true;
    }
    for (const layer of list) {
      if (layer.children && ungroupInList(layer.children)) return true;
    }
    return false;
  };
  return ungroupInList(shot.layers);
}

export function flattenOrderedLayerIds(layers: LayerNode[]): string[] {
  const out: string[] = [];
  for (const layer of layers) {
    out.push(layer.id);
    if (layer.children) out.push(...flattenOrderedLayerIds(layer.children));
  }
  return out;
}

export function countAssetUsage(shots: ShotNode[], assetId: string): number {
  let count = 0;
  const walk = (layers: LayerNode[]) => {
    for (const l of layers) {
      if (l.assetId === assetId) count++;
      if (l.children) walk(l.children);
    }
  };
  for (const s of shots) walk(s.layers);
  return count;
}

function containsLayerId(layer: LayerNode, targetId: string): boolean {
  if (layer.id === targetId) return true;
  return Boolean(layer.children?.some((c) => containsLayerId(c, targetId)));
}

/**
 * Reorders or reparents a layer inside a Shot (supports dragging in/out of Groups in 1 undoable step).
 */
export function reparentLayerInShot(
  shot: ShotNode,
  sourceId: string,
  targetId: string,
  mode: 'before' | 'inside' | 'after' = 'before',
): boolean {
  if (sourceId === targetId) return false;
  const sourceRef = findLayerById(shot.layers, sourceId);
  if (!sourceRef || containsLayerId(sourceRef, targetId)) return false;

  const moved = removeLayerById(shot.layers, sourceId);
  if (!moved) return false;

  if (mode === 'inside') {
    const targetGroup = findLayerById(shot.layers, targetId);
    if (targetGroup && targetGroup.type === 'group') {
      if (!targetGroup.children) targetGroup.children = [];
      targetGroup.children.unshift(moved);
      return true;
    }
  }

  const insertAdjacent = (list: LayerNode[]): boolean => {
    const idx = list.findIndex((l) => l.id === targetId);
    if (idx !== -1) {
      list.splice(mode === 'after' ? idx + 1 : idx, 0, moved);
      return true;
    }
    for (const item of list) {
      if (item.children && insertAdjacent(item.children)) return true;
    }
    return false;
  };

  if (insertAdjacent(shot.layers)) return true;
  shot.layers.unshift(moved);
  return true;
}

export function cloneLayerWithFreshIds(
  layer: LayerNode,
  layerIds?: Map<string, string>,
  offset = 24,
  rename = true,
): LayerNode {
  const copy = structuredClone(layer);
  const oldId = copy.id;
  copy.id = createId('layer');
  layerIds?.set(oldId, copy.id);
  if (rename) copy.name = `${layer.name} copy`;
  copy.transform.x += offset;
  copy.transform.y += offset;
  copy.layerEffects = copy.layerEffects.map((fx) => ({ ...fx, id: createId('lfx') }));
  copy.adjustmentEffects = copy.adjustmentEffects?.map((fx) => ({ ...fx, id: createId('afx') }));
  copy.animations = copy.animations.map((a) => ({ ...a, id: createId('anim') }));
  if (copy.children) {
    copy.children = copy.children.map((child) => cloneLayerWithFreshIds(child, layerIds, offset, rename));
  }
  return copy;
}

export function duplicateLayerInShot(shot: ShotNode, layerId: string): LayerNode | null {
  const insertClone = (list: LayerNode[]): LayerNode | null => {
    const idx = list.findIndex((l) => l.id === layerId);
    if (idx !== -1) {
      const cloned = cloneLayerWithFreshIds(list[idx]);
      list.splice(idx, 0, cloned);
      return cloned;
    }
    for (const item of list) {
      if (item.children) {
        const res = insertClone(item.children);
        if (res) return res;
      }
    }
    return null;
  };
  return insertClone(shot.layers);
}
