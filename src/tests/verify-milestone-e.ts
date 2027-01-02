import assert from 'node:assert/strict';
import { evaluateLayerAtTime } from '@/engine/animation/evaluator';
import { clearLayoutCache, getLayoutCacheStats } from '@/engine/layout/layout-cache';
import { resolveAutoLayout, resolveAutoLayoutFrame } from '@/engine/layout/layout-resolve';
import { resolveProjectedLayer } from '@/engine/webgl/layer-projection';
import { buildShotScene, disposeScene } from '@/engine/webgl/SceneGraphBuilder';
import { coerceProjectDocument } from '@/model/coerce';
import {
  createDefaultAutoLayoutConfig,
  createDefaultComp,
  createLayer,
  createProjectDocument,
} from '@/model/factories';

export function verifyMilestoneELayoutEngine(): void {
  clearLayoutCache();

  // 1. Pure resolveAutoLayout contract: NEVER mutates authored LayerNode transforms
  const a = createLayer('rectangle', 'A');
  a.transform.x = 123;
  a.transform.y = -45;
  a.transform.width = 100;
  a.transform.height = 40;
  const b = createLayer('rectangle', 'B');
  b.transform.x = -88;
  b.transform.y = 99;
  b.transform.width = 120;
  b.transform.height = 60;
  const absChild = createLayer('ellipse', 'Overlay Badge');
  absChild.transform.x = 77;
  absChild.transform.y = -33;
  absChild.autoLayoutChild = { placement: 'ignore' };

  const pureResult = resolveAutoLayout({
    parentWidth: 400,
    parentHeight: 120,
    children: [a, b, absChild],
    config: { ...createDefaultAutoLayoutConfig(true), direction: 'horizontal', gap: 20, paddingX: 16, paddingY: 10 },
  });
  assert.equal(pureResult.length, 2, 'Absolute (ignore) child excluded from flow layout output');
  assert.equal(a.transform.x, 123, 'Pure resolveAutoLayout does not mutate child A authored X');
  assert.equal(a.transform.y, -45, 'Pure resolveAutoLayout does not mutate child A authored Y');
  assert.equal(b.transform.x, -88, 'Pure resolveAutoLayout does not mutate child B authored X');
  assert.equal(absChild.transform.x, 77, 'Absolute child keeps manual X');

  // 2. Weighted grow (1:2), max-width redistribution, shrink overflow, and per-child alignSelf
  const g1 = createLayer('rectangle', 'Grow1');
  g1.transform.width = 40;
  g1.transform.height = 30;
  g1.layoutSizing = { widthMode: 'fill', heightMode: 'fixed' };
  g1.autoLayoutChild = { placement: 'flow', grow: 1, alignSelf: 'start' };

  const g2 = createLayer('rectangle', 'Grow2');
  g2.transform.width = 40;
  g2.transform.height = 30;
  g2.layoutSizing = { widthMode: 'fill', heightMode: 'fixed' };
  g2.autoLayoutChild = { placement: 'flow', grow: 2, alignSelf: 'end' };

  const g3 = createLayer('rectangle', 'Stretch');
  g3.transform.width = 60;
  g3.transform.height = 20;
  g3.autoLayoutChild = { placement: 'flow', alignSelf: 'stretch' };

  // Parent innerW = 400 - 20 = 380; gap*2 = 20; fixed g3 = 60 -> remaining = 300 -> 1:2 = 100 & 200
  const growRes = resolveAutoLayout({
    parentWidth: 400,
    parentHeight: 100,
    children: [g1, g2, g3],
    config: { ...createDefaultAutoLayoutConfig(true), direction: 'horizontal', gap: 10, paddingX: 10, paddingY: 10 },
  });
  assert.equal(growRes[0].width, 100, 'Grow weight 1 receives 1/3 of remaining space');
  assert.equal(growRes[1].width, 200, 'Grow weight 2 receives 2/3 of remaining space');
  assert.equal(growRes[2].height, 80, 'alignSelf stretch fills cross axis height (100 - 20)');
  assert.ok(growRes[0].y < growRes[1].y, 'alignSelf start sits above alignSelf end');

  // Max-width clamping redistributes excess to sibling
  g2.layoutSizing.maxWidth = 140;
  const clampedGrowRes = resolveAutoLayout({
    parentWidth: 400,
    parentHeight: 100,
    children: [g1, g2, g3],
    config: { ...createDefaultAutoLayoutConfig(true), direction: 'horizontal', gap: 10, paddingX: 10, paddingY: 10 },
  });
  assert.equal(clampedGrowRes[1].width, 140, 'Max width clamps Grow2 at 140');
  assert.equal(clampedGrowRes[0].width, 160, 'Remaining 160 redistributes to Grow1');

  // Overflow shrink compression
  const sFixed = createLayer('rectangle', 'NoShrink');
  sFixed.transform.width = 200;
  sFixed.transform.height = 40;
  sFixed.autoLayoutChild = { placement: 'flow', shrink: 0 };
  const sFlex = createLayer('rectangle', 'CanShrink');
  sFlex.transform.width = 200;
  sFlex.transform.height = 40;
  sFlex.autoLayoutChild = { placement: 'flow', shrink: 1 };
  const shrinkRes = resolveAutoLayout({
    parentWidth: 320,
    parentHeight: 80,
    children: [sFixed, sFlex],
    config: { ...createDefaultAutoLayoutConfig(true), direction: 'horizontal', gap: 20, paddingX: 0, paddingY: 0 },
  });
  assert.equal(shrinkRes[0].width, 200, 'shrink: 0 child preserves width');
  assert.equal(shrinkRes[1].width, 100, 'shrink: 1 child compresses to eliminate 100px overflow');

  // 3. Grid Layout: 3 columns, colSpan: 2 banner, rowSpan, columnGap, rowGap, cell stretch
  const gridFrame = createLayer('frame', 'Grid Dashboard');
  gridFrame.transform.width = 340; // padX 10*2 = 20 -> innerW = 320; 3 cols with 10px gap -> 100px each
  gridFrame.transform.height = 300;
  gridFrame.layoutSizing = { widthMode: 'fixed', heightMode: 'hug' };
  gridFrame.autoLayout = {
    ...createDefaultAutoLayoutConfig(true),
    direction: 'grid',
    paddingX: 10,
    paddingY: 10,
    grid: { columns: 3, rows: null, columnGap: 10, rowGap: 12 },
  };
  const headerTile = createLayer('rectangle', 'Span2');
  headerTile.transform.width = 100;
  headerTile.transform.height = 50;
  headerTile.layoutSizing = { widthMode: 'fill', heightMode: 'fixed' };
  headerTile.autoLayoutChild = { placement: 'flow', colSpan: 2, rowSpan: 1 };

  const sideTile = createLayer('rectangle', 'Side');
  sideTile.transform.width = 80;
  sideTile.transform.height = 50;
  sideTile.autoLayoutChild = { placement: 'flow', colSpan: 1, rowSpan: 2, alignSelf: 'stretch' };

  const cellA = createLayer('rectangle', 'CellA');
  cellA.transform.width = 80;
  cellA.transform.height = 60;
  const cellB = createLayer('rectangle', 'CellB');
  cellB.transform.width = 80;
  cellB.transform.height = 60;
  gridFrame.children = [headerTile, sideTile, cellA, cellB];

  const gridSolved = resolveAutoLayoutFrame(gridFrame);
  assert.equal(gridSolved.children[0].width, 210, 'colSpan 2 fills 2 tracks + 1 columnGap (100 + 10 + 100)');
  assert.equal(gridSolved.children[1].height, 122, 'rowSpan 2 stretch fills 2 rows + rowGap (50 + 12 + 60)');
  assert.ok(gridSolved.children[2].y > gridSolved.children[0].y, 'CellA auto-places on row 2 below header');
  assert.ok(gridSolved.children[3].x > gridSolved.children[2].x, 'CellB auto-places in col 2 beside CellA');
  assert.equal(gridSolved.height, 10 + 50 + 12 + 60 + 10, 'Grid hugs total row heights + rowGap + padding');

  // 4. Nested 2-pass responsive layout: Outer Fixed -> Inner Fill Wrap Frame (Hug H) -> 3 items
  const outer = createLayer('frame', 'Outer Responsive');
  outer.transform.width = 500; // innerW = 460
  outer.transform.height = 400;
  outer.layoutSizing = { widthMode: 'fixed', heightMode: 'hug' };
  outer.autoLayout = { ...createDefaultAutoLayoutConfig(true), direction: 'vertical', gap: 16, paddingX: 20, paddingY: 20 };

  const innerWrap = createLayer('frame', 'Inner Wrap');
  innerWrap.transform.width = 200; // stale authored width; should be overridden by Fill!
  innerWrap.transform.height = 100;
  innerWrap.layoutSizing = { widthMode: 'fill', heightMode: 'hug' };
  innerWrap.autoLayout = { ...createDefaultAutoLayoutConfig(true), direction: 'wrap', gap: 20, crossGap: 20, paddingX: 0, paddingY: 0 };

  const card1 = createLayer('rectangle', 'C1');
  card1.transform.width = 200;
  card1.transform.height = 50;
  const card2 = createLayer('rectangle', 'C2');
  card2.transform.width = 200;
  card2.transform.height = 50;
  const card3 = createLayer('rectangle', 'C3');
  card3.transform.width = 200;
  card3.transform.height = 50;
  innerWrap.children = [card1, card2, card3];

  const footer = createLayer('rectangle', 'Footer');
  footer.transform.width = 100;
  footer.transform.height = 40;
  outer.children = [innerWrap, footer];

  // At outer width 500 -> innerW = 460 -> C1+gap+C2=420 (row 1), C3 wraps (row 2) -> inner H = 50+20+50 = 120
  const narrowSolved = resolveAutoLayoutFrame(outer);
  assert.equal(narrowSolved.children[0].width, 460, 'Nested Fill frame receives parent inner width');
  assert.equal(narrowSolved.children[0].height, 120, 'Nested Wrap frame hugs 2 wrapped rows at narrow width');
  assert.equal(narrowSolved.height, 20 + 120 + 16 + 40 + 20, 'Outer parent hugs updated nested height');

  // Resize outer to 700 -> innerW = 660 -> C1+20+C2+20+C3=640 fits on 1 row -> inner H shrinks to 50!
  outer.transform.width = 700;
  const wideSolved = resolveAutoLayoutFrame(outer);
  assert.equal(wideSolved.children[0].width, 660);
  assert.equal(wideSolved.children[0].height, 50, 'Widening outer frame reflows nested wrap to 1 row');
  assert.equal(wideSolved.height, 20 + 50 + 16 + 40 + 20, 'Outer parent height shrinks automatically on reflow');

  // 5. Dynamic text measurement triggers parent & grandparent Hug remeasurement
  const pill = createLayer('frame', 'Button Pill');
  pill.layoutSizing = { widthMode: 'hug', heightMode: 'hug' };
  pill.autoLayout = { ...createDefaultAutoLayoutConfig(true), direction: 'horizontal', gap: 8, paddingX: 16, paddingY: 8 };
  const label = createLayer('text', 'Label');
  assert.ok(label.typography);
  label.typography.text = 'Go';
  label.typography.fontSize = 20;
  label.typography.resize = 'Auto';
  pill.children = [label];

  const shortPill = resolveAutoLayoutFrame(pill);
  label.typography.text = 'Start Designing with Raylight Studio';
  const longPill = resolveAutoLayoutFrame(pill);
  assert.ok(longPill.width > shortPill.width + 150, 'Longer text content automatically expands hugging parent frame');

  // 6. Memoization cache stability, defensive immutability & zero jitter on repeated calls
  const beforeHits = getLayoutCacheStats().hits;
  const repeat1 = resolveAutoLayoutFrame(pill);
  repeat1.width = 999999; // Mutating caller return value must NOT poison cached entry
  const repeat2 = resolveAutoLayoutFrame(pill);
  assert.equal(repeat2.width, longPill.width, 'Layout cache returns defensive clone immune to caller mutation');
  assert.ok(getLayoutCacheStats().hits >= beforeHits + 2, 'Layout cache serves repeated queries in O(1)');

  // 7. Render (SceneGraphBuilder), Selection (resolveProjectedLayer) & Evaluation consistency
  const comp = createDefaultComp('Layout Consistency Comp');
  outer.transform.x = 0;
  outer.transform.y = 0;
  comp.shots[0].layers = [outer];
  const emptyAssets = {};

  const evaluatedOuter = evaluateLayerAtTime(outer, 0, comp.shots[0].layers);
  const projectedCard3 = resolveProjectedLayer(comp.shots[0].layers, card3.id, 0);
  assert.ok(projectedCard3, 'resolveProjectedLayer resolves deeply nested Auto Layout child');
  const scene = buildShotScene(comp, 0, emptyAssets);
  const sceneOuter = scene.children.find((c) => c.userData.layerId === outer.id);
  assert.ok(sceneOuter, 'Scene contains outer Auto Layout frame');
  const evalInner = evaluatedOuter.children![0];
  const evalCard3 = evalInner.children![2];
  assert.equal(projectedCard3.layer.transform.x, evalCard3.transform.x, 'Selection projection matches evaluated X');
  assert.equal(projectedCard3.layer.transform.y, evalCard3.transform.y, 'Selection projection matches evaluated Y');
  assert.equal(card3.transform.x, 0, 'Persisted authored transform of child remains untouched by render/selection');
  disposeScene(scene);

  // 8. Coercion round-trip for Grid, Child grow/shrink/alignSelf/spans, and LayoutSizing
  const proj = createProjectDocument('proj_milestone_e', 'Milestone E Coerce');
  comp.shots[0].layers.push(gridFrame);
  proj.canvas.comps = [comp];
  const rt = coerceProjectDocument(JSON.parse(JSON.stringify(proj)));
  const rtGrid = rt.canvas.comps[0].shots[0].layers.find((l) => l.name === 'Grid Dashboard');
  assert.ok(rtGrid?.autoLayout);
  assert.equal(rtGrid.autoLayout.direction, 'grid');
  assert.equal(rtGrid.autoLayout.grid?.columns, 3);
  assert.equal(rtGrid.autoLayout.grid?.columnGap, 10);
  assert.equal(rtGrid.autoLayout.grid?.rowGap, 12);
  assert.equal(rtGrid.children?.[0].autoLayoutChild?.colSpan, 2);
  assert.equal(rtGrid.children?.[1].autoLayoutChild?.rowSpan, 2);
  assert.equal(rtGrid.children?.[1].autoLayoutChild?.alignSelf, 'stretch');
}
