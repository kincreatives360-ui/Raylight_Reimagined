import assert from 'node:assert/strict';
import { ELEMENT_CATEGORIES, ICON_PACKS } from '@/data/element-catalog';
import {
  countAssetUsage,
  findLayerById,
  flattenOrderedLayerIds,
  groupLayersInShot,
  moveLayerOrder,
  removeLayerById,
  ungroupLayerInShot,
} from '@/lib/layer-tree-ops';
import { createDefaultShot, createLayer } from '@/model/factories';
import { verifyGroupFrameAutoLayoutAndArrange } from '@/tests/verify-group-frame-layout';

export function runStageS05Verification() {
  // 1. Recursive Layer Tree Ops: find, flatten, group, ungroup, reorder, delete, asset usage
  const shot = createDefaultShot('Shot 1');
  const flatIds = flattenOrderedLayerIds(shot.layers);
  assert.ok(flatIds.length >= 4, 'Shot 1 has Effects + Group + Rectangle + Image');

  const extra = createLayer('image', 'Hero');
  extra.assetId = 'asset_123';
  shot.layers.push(extra);
  assert.equal(countAssetUsage([shot], 'asset_123'), 1);

  moveLayerOrder(shot.layers, extra.id, 'front');
  assert.equal(shot.layers[0].id, extra.id, 'Bring to front moves layer to index 0');

  const grp = groupLayersInShot(shot, [extra.id]);
  assert.ok(grp && grp.type === 'group' && grp.children?.length === 1);
  assert.ok(findLayerById(shot.layers, extra.id) !== null);

  assert.equal(ungroupLayerInShot(shot, grp.id), true);
  assert.ok(removeLayerById(shot.layers, extra.id) !== null);
  assert.equal(countAssetUsage([shot], 'asset_123'), 0);

  const nestedChild = createLayer('rectangle', 'Nested child');
  const innerGroup = createLayer('group', 'Inner');
  innerGroup.children = [nestedChild];
  const outerGroup = createLayer('group', 'Outer');
  outerGroup.children = [innerGroup];
  shot.layers.push(outerGroup);
  assert.equal(ungroupLayerInShot(shot, innerGroup.id), true, 'Nested group can be ungrouped');
  assert.equal(outerGroup.children?.[0].id, nestedChild.id, 'Nested group children replace it in place');
  assert.equal(ungroupLayerInShot(shot, outerGroup.id), true, 'Parent group can then be ungrouped');
  assert.ok(shot.layers.some((layer) => layer.id === nestedChild.id));

  // 2. Insert Element Catalog (8 categories + 9 icon packs)
  assert.equal(ELEMENT_CATEGORIES.length, 8);
  assert.equal(ICON_PACKS.length, 9);

  // 3. Group, Frame, Auto-layout, Arrange, 12 Effectors & Timeline collapse parity
  verifyGroupFrameAutoLayoutAndArrange();

  return 'ALL STAGE S05 ASSERTIONS PASSED';
}
