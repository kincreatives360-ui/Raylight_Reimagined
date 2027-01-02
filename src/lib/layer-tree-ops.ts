import { syncAutoLayoutPositions } from '@/engine/layout/auto-layout';
import { clonePlain } from '@/lib/clone-plain';
import { createId, createLayer } from '@/model/factories';
import type { LayerNode, ShotNode } from '@/model/project-document';

export function isContainerLayerType(type: LayerNode['type']): boolean {
  return type === 'group' || type === 'frame' || type === 'cloner';
}

export function isArrangeActive(layer: LayerNode): boolean {
  if (layer.type === 'cloner') return layer.cloner?.enabled !== false;
  if (layer.type === 'frame') return Boolean(layer.cloner?.enabled);
  return false;
}

export function findParentLayerById(layers: LayerNode[], childId: string): LayerNode | null {
  for (const layer of layers) {
    if (layer.children?.some((c) => c.id === childId)) return layer;
    if (layer.children) {
      const hit = findParentLayerById(layer.children, childId);
      if (hit) return hit;
    }
  }
  return null;
}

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

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const child of extracted) {
    const s = (child.transform.scale ?? 100) / 100;
    const hw = (child.transform.width * s) / 2;
    const hh = (child.transform.height * s) / 2;
    minX = Math.min(minX, child.transform.x - hw);
    maxX = Math.max(maxX, child.transform.x + hw);
    minY = Math.min(minY, child.transform.y - hh);
    maxY = Math.max(maxY, child.transform.y + hh);
  }

  const cx = Math.round(((minX + maxX) / 2) * 100) / 100;
  const cy = Math.round(((minY + maxY) / 2) * 100) / 100;
  const group = createLayer('group', 'Group');
  group.transform.x = cx;
  group.transform.y = cy;
  group.transform.width = Math.max(16, Math.round(maxX - minX));
  group.transform.height = Math.max(16, Math.round(maxY - minY));

  for (const child of extracted) {
    child.transform.x = Math.round((child.transform.x - cx) * 100) / 100;
    child.transform.y = Math.round((child.transform.y - cy) * 100) / 100;
  }

  group.children = extracted;
  shot.layers.unshift(group);
  return group;
}

export function wrapInClonerInShot(shot: ShotNode, layerIds: string[]): LayerNode | null {
  const idSet = new Set(layerIds.filter((id) => id));
  if (idSet.size === 0) return null;

  const extracted: LayerNode[] = [];
  shot.layers = shot.layers.filter((l) => {
    if (idSet.has(l.id) && l.type !== 'effects') {
      extracted.push(l);
      return false;
    }
    return true;
  });

  if (extracted.length === 0) return null;
  const cloner = createLayer('cloner', 'Cloner');
  cloner.children = extracted.map((c) => ({
    ...c,
    transform: { ...c.transform, x: 0, y: 0 },
  }));
  shot.layers.unshift(cloner);
  return cloner;
}

export function ungroupLayerInShot(shot: ShotNode, groupId: string): boolean {
  const ungroupInList = (list: LayerNode[]): boolean => {
    const idx = list.findIndex((layer) => layer.id === groupId && isContainerLayerType(layer.type));
    if (idx >= 0) {
      const grp = list[idx];
      const children = grp.children ?? [];
      const rad = (grp.transform.rotation * Math.PI) / 180;
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);
      const gScale = (grp.transform.scale ?? 100) / 100;

      for (const child of children) {
        const sx = child.transform.x * gScale;
        const sy = child.transform.y * gScale;
        const rx = sx * cosR - sy * sinR;
        const ry = sx * sinR + sy * cosR;
        child.transform.x = Math.round((grp.transform.x + rx) * 100) / 100;
        child.transform.y = Math.round((grp.transform.y + ry) * 100) / 100;
        child.transform.z = Math.round((grp.transform.z + child.transform.z) * 100) / 100;
        child.transform.rotation = Math.round((grp.transform.rotation + child.transform.rotation) * 100) / 100;
        child.transform.scale = Math.round(((child.transform.scale ?? 100) * gScale) * 100) / 100;
      }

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

  const previousParent = findParentLayerById(shot.layers, sourceId);
  const moved = removeLayerById(shot.layers, sourceId);
  if (!moved) return false;

  const syncAffectedParents = (newParent?: LayerNode | null) => {
    if (previousParent?.type === 'frame' && previousParent.autoLayout?.enabled) {
      syncAutoLayoutPositions(previousParent);
    }
    if (newParent?.type === 'frame' && newParent.autoLayout?.enabled && newParent !== previousParent) {
      syncAutoLayoutPositions(newParent);
    }
  };

  if (mode === 'inside') {
    const targetGroup = findLayerById(shot.layers, targetId);
    if (targetGroup && isContainerLayerType(targetGroup.type)) {
      if (!targetGroup.children) targetGroup.children = [];
      targetGroup.children.unshift(moved);
      syncAffectedParents(targetGroup);
      return true;
    }
  }

  const insertAdjacent = (list: LayerNode[], parent: LayerNode | null): boolean => {
    const idx = list.findIndex((l) => l.id === targetId);
    if (idx !== -1) {
      list.splice(mode === 'after' ? idx + 1 : idx, 0, moved);
      syncAffectedParents(parent);
      return true;
    }
    for (const item of list) {
      if (item.children && insertAdjacent(item.children, item)) return true;
    }
    return false;
  };

  if (insertAdjacent(shot.layers, null)) return true;
  shot.layers.unshift(moved);
  syncAffectedParents(null);
  return true;
}

export function cloneLayerWithFreshIds(
  layer: LayerNode,
  layerIds?: Map<string, string>,
  offset = 24,
  rename = true,
): LayerNode {
  const copy = clonePlain(layer);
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
