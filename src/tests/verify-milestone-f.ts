import assert from 'node:assert/strict';
import {
  createComponentFromLayer,
  createComponentSet,
  detachComponentInstance,
  instantiateComponent,
  recordInstanceEditsAsOverrides,
  resetInstanceOverrides,
  resolveComponentInstance,
  resolveLayerDesignSystem,
  syncInstancesOfComponent,
  setInstanceOverride,
} from '@/engine/design-system/components';
import {
  computeDesignSystemRevision,
  createPaintStyleFromLayer,
  createTextStyleFromLayer,
  resolveLayerStylesAndVariables,
  setVariableCollectionMode,
} from '@/engine/design-system/styles-and-variables';
import { createGradientFillPaint, createSolidFillPaint } from '@/engine/paint/paint-model';
import { buildShotScene, disposeScene, updateShotScene } from '@/engine/webgl/SceneGraphBuilder';
import { importFigmaDocument, mergeFigmaImportIntoDocument } from '@/importers/figma-importer';
import { coerceProjectDocument } from '@/model/coerce';
import {
  createDefaultAutoLayoutConfig,
  createDefaultComp,
  createLayer,
  createProjectDocument,
} from '@/model/factories';
import { clonePlain } from '@/lib/clone-plain';
import { findLayerById } from '@/lib/layer-tree-ops';
import { useDocumentStore } from '@/stores/document-store';

export function verifyMilestoneFReusableSystemsAndImport(): void {
  // 1. Components, Instances, Source Propagation, Overrides, Reset, Detach & Deleted Source Resilience
  const doc = createProjectDocument('proj_milestone_f', 'Design System Test');
  const comp = createDefaultComp('Design System Comp');
  doc.canvas.comps = [comp];

  const sourceCard = createLayer('frame', 'CTA Button');
  sourceCard.transform.width = 220;
  sourceCard.transform.height = 56;
  sourceCard.cornerRadius = 12;
  sourceCard.fill = { enabled: true, color: '2563EB', opacity: 100 };
  sourceCard.autoLayout = { ...createDefaultAutoLayoutConfig(true), direction: 'horizontal', paddingX: 20, paddingY: 12 };
  const sourceLabel = createLayer('text', 'Label');
  assert.ok(sourceLabel.typography);
  sourceLabel.typography.text = 'Get Started';
  sourceCard.children = [sourceLabel];

  const cmpDef = createComponentFromLayer(sourceCard, 'CTA Button');
  doc.components = [cmpDef];

  const instA = instantiateComponent(cmpDef.id, doc, { x: -160, y: 0, name: 'CTA Primary' });
  const instB = instantiateComponent(cmpDef.id, doc, { x: 160, y: 0, name: 'CTA Custom' });
  assert.ok(instA && instB, 'instantiateComponent produces linked instances');
  assert.equal(instA.componentInstance?.componentId, cmpDef.id);

  // Override label text and root fill on instance B only
  const labelSourceId = cmpDef.source.children![0].sourceNodeId!;
  setInstanceOverride(instB, labelSourceId, { text: 'Learn More' });
  setInstanceOverride(instB, '__root__', { fillColor: '10B981' });

  comp.shots[0].layers = [instA, instB];

  // Edit source component cornerRadius & fill -> sync propagates to both instances while preserving instB overrides!
  cmpDef.source.cornerRadius = 28;
  cmpDef.source.fill.color = '7C3AED';
  cmpDef.source.fills = [createSolidFillPaint('7C3AED', 100, true)];
  const syncedCount = syncInstancesOfComponent(doc, cmpDef.id);
  assert.equal(syncedCount, 2, 'syncInstancesOfComponent updates both instances');

  const syncedA = comp.shots[0].layers[0];
  const syncedB = comp.shots[0].layers[1];
  assert.equal(syncedA.cornerRadius, 28, 'Instance A inherits updated cornerRadius');
  assert.equal(syncedA.fill.color, '7C3AED', 'Instance A inherits updated fill color');
  assert.equal(syncedB.cornerRadius, 28, 'Instance B inherits updated cornerRadius');
  assert.equal(syncedB.fill.color, '10B981', 'Instance B preserves explicit fillColor override');
  assert.equal(syncedB.children?.[0].typography?.text, 'Learn More', 'Instance B preserves explicit text override');
  assert.equal(syncedB.transform.x, 160, 'Instance B preserves own canvas position');

  // Reset overrides restores source values
  resetInstanceOverrides(syncedB);
  const resetB = resolveComponentInstance(syncedB, doc);
  assert.equal(resetB.fill.color, '7C3AED', 'Resetting overrides restores source fill');
  assert.equal(resetB.children?.[0].typography?.text, 'Get Started', 'Resetting overrides restores source text');

  // Regression: recordInstanceEditsAsOverrides persists Inspector edits on instance children
  const editedChild = syncedB.children![0];
  const beforeChild = structuredClone(editedChild);
  editedChild.typography!.text = 'Inline Inspector Edit';
  recordInstanceEditsAsOverrides(comp.shots[0].layers, editedChild.id, beforeChild, editedChild);
  const reResolvedAfterEdit = resolveComponentInstance(syncedB, doc);
  assert.equal(
    reResolvedAfterEdit.children?.[0].typography?.text,
    'Inline Inspector Edit',
    'Inspector edits inside an instance persist via componentInstance.overrides',
  );
  resetInstanceOverrides(syncedB);

  // Regression: resolveComponentInstance preserves root fillStyleId & variableBindings
  syncedB.fillStyleId = 'custom_style_1';
  syncedB.variableBindings = { fillColor: 'var_surface' };
  const stylePreserved = resolveComponentInstance(syncedB, doc);
  assert.equal(stylePreserved.fillStyleId, 'custom_style_1', 'Instance preserves root fillStyleId');
  assert.equal(stylePreserved.variableBindings?.fillColor, 'var_surface', 'Instance preserves root variableBindings');
  syncedB.fillStyleId = null;
  delete syncedB.variableBindings;

  // Detach creates independent editable layer with no componentInstance binding
  const detached = detachComponentInstance(syncedA, doc);
  assert.equal(detached.componentInstance, undefined, 'Detached layer removes componentInstance binding');
  assert.equal(detached.children?.[0].sourceNodeId, undefined, 'Detached children strip sourceNodeId');

  // Deleted source resilience: resolving an instance whose source was removed does not throw
  const orphanInst = instantiateComponent(cmpDef.id, doc, { x: 0, y: 0 })!;
  const orphanResolved = resolveComponentInstance(orphanInst, { ...doc, components: [] });
  assert.equal(orphanResolved.id, orphanInst.id, 'Missing source component degrades safely to cached tree');

  // 2. Variants & Component Sets (Size: sm/lg x Tone: primary/ghost)
  const makeVariantBtn = (w: number, h: number, hex: string) => {
    const f = createLayer('frame', 'Btn');
    f.transform.width = w;
    f.transform.height = h;
    f.fills = [createSolidFillPaint(hex, 100, true)];
    f.fill.color = hex;
    const lbl = createLayer('text', 'Title');
    if (lbl.typography) lbl.typography.text = 'Action';
    f.children = [lbl];
    return f;
  };
  const { componentSet, components: setMembers } = createComponentSet('Button', [
    { variantValues: { Size: 'sm', Tone: 'primary' }, layer: makeVariantBtn(120, 36, '2563EB') },
    { variantValues: { Size: 'lg', Tone: 'primary' }, layer: makeVariantBtn(240, 56, '2563EB') },
    { variantValues: { Size: 'sm', Tone: 'ghost' }, layer: makeVariantBtn(120, 36, '334155') },
    { variantValues: { Size: 'lg', Tone: 'ghost' }, layer: makeVariantBtn(240, 56, '334155') },
  ]);
  doc.componentSets = [componentSet];
  doc.components.push(...setMembers);
  assert.deepEqual(componentSet.variantAxes, { Size: ['sm', 'lg'], Tone: ['primary', 'ghost'] });

  const btnInst = instantiateComponent(componentSet.defaultComponentId, doc, { x: 0, y: 0 })!;
  btnInst.componentInstance!.propertyValues = { Title: 'Submit Order' };
  btnInst.componentInstance!.variantSelection = { Size: 'lg', Tone: 'ghost' };
  const resolvedVariant = resolveComponentInstance(btnInst, doc);
  assert.equal(resolvedVariant.transform.width, 240, 'Variant switch applies lg width');
  assert.equal(resolvedVariant.fill.color, '334155', 'Variant switch applies ghost fill');
  assert.equal(
    resolvedVariant.children?.[0].typography?.text,
    'Submit Order',
    'Variant switch preserves exposed text property value',
  );

  // 3. Shared Paint & Text Styles + Mode-Aware Design Variables (Light / Dark) + Scene Invalidation
  const styledShape = createLayer('rectangle', 'Brand Panel');
  styledShape.fills = [createGradientFillPaint('linear-gradient', '3B82F6', '9333EA')];
  const paintStyle = createPaintStyleFromLayer(styledShape, 'Brand Gradient');
  doc.paintStyles = [paintStyle];

  const styledText = createLayer('text', 'Display Heading');
  assert.ok(styledText.typography);
  styledText.typography.fontFamily = 'Inter';
  styledText.typography.fontSize = 48;
  styledText.typography.weight = 'Bold';
  const textStyle = createTextStyleFromLayer(styledText, 'H1 Display')!;
  doc.textStyles = [textStyle];

  doc.variableCollections = [
    { id: 'col_theme', name: 'Theme', modes: ['Light', 'Dark'], activeMode: 'Light' },
  ];
  doc.variables = [
    {
      id: 'var_surface',
      name: 'Surface',
      collectionId: 'col_theme',
      type: 'color',
      valuesByMode: { Light: 'F8FAFC', Dark: '0F172A' },
    },
    {
      id: 'var_gap',
      name: 'Card Gap',
      collectionId: 'col_theme',
      type: 'number',
      valuesByMode: { Light: 12, Dark: 24 },
    },
  ];

  const consumerFrame = createLayer('frame', 'Themed Card');
  consumerFrame.autoLayout = { ...createDefaultAutoLayoutConfig(true), gap: 8 };
  consumerFrame.variableBindings = { fillColor: 'var_surface', gap: 'var_gap' };
  const consumerHeading = createLayer('text', 'Consumer Title');
  consumerHeading.textStyleId = textStyle.id;
  const consumerBadge = createLayer('rectangle', 'Consumer Badge');
  consumerBadge.fillStyleId = paintStyle.id;
  consumerFrame.children = [consumerHeading, consumerBadge];

  const resolvedLight = resolveLayerStylesAndVariables(consumerFrame, doc);
  assert.equal(resolvedLight.fill.color, 'F8FAFC', 'Light mode resolves Light color variable');
  assert.equal(resolvedLight.autoLayout?.gap, 12, 'Light mode resolves Light numeric gap variable');
  assert.equal(resolvedLight.children?.[0].typography?.fontSize, 48, 'Shared text style applies fontSize');
  assert.equal(resolvedLight.children?.[1].fills?.[0].type, 'linear-gradient', 'Shared paint style applies gradient');

  // Switch active mode Light -> Dark & verify SceneGraphBuilder detects design-system revision change
  const emptyAssets = {};
  comp.shots[0].layers = [consumerFrame];
  const sceneLight = buildShotScene(comp, 0, emptyAssets, undefined, doc);
  assert.equal(setVariableCollectionMode(doc, 'col_theme', 'Dark'), true);
  const resolvedDark = resolveLayerDesignSystem(consumerFrame, doc);
  assert.equal(resolvedDark.fill.color, '0F172A', 'Dark mode resolves Dark color variable');
  assert.equal(resolvedDark.autoLayout?.gap, 24, 'Dark mode resolves Dark gap variable');
  assert.equal(
    updateShotScene(sceneLight, comp, 0, emptyAssets, doc),
    false,
    'Switching variable mode invalidates cached scene revision cleanly',
  );
  disposeScene(sceneLight);

  // 4. Expanded Clean-Room Figma Importer Fixtures (Shapes, Cubic Vector, Multi-Fill/Stroke, Auto Layout, Components/Variants, Styles, Variables & Unknown Node Warning)
  const figmaResult = importFigmaDocument({
    paintStyles: [
      {
        id: 'fig_ps_brand',
        name: 'Primary Accent',
        fills: [{ type: 'SOLID', color: { r: 0.145, g: 0.388, b: 0.922, a: 1 } }],
      },
    ],
    textStyles: [
      {
        id: 'fig_ts_h1',
        name: 'Hero Title',
        style: {
          fontFamily: 'Inter',
          fontWeight: 700,
          fontSize: 52,
          lineHeightPercentFontSize: 115,
          textAlignHorizontal: 'JUSTIFIED',
        },
      },
    ],
    variableCollections: [
      { id: 'fig_col_1', name: 'Palette', modes: ['Light', 'Dark'], activeMode: 'Dark' },
    ],
    variables: [
      {
        id: 'fig_var_bg',
        name: 'BG',
        collectionId: 'fig_col_1',
        type: 'COLOR',
        valuesByMode: { Light: { r: 1, g: 1, b: 1, a: 1 }, Dark: { r: 0.06, g: 0.09, b: 0.16, a: 1 } },
      },
    ],
    frame: {
      name: 'Design System Page',
      type: 'FRAME',
      width: 1440,
      height: 900,
      children: [
        {
          id: 'fig_vec_1',
          name: 'Curved Ribbon',
          type: 'VECTOR',
          x: 40,
          y: 40,
          width: 200,
          height: 100,
          vectorPaths: [{ data: 'M 0 50 C 50 0 150 100 200 50 Z', windingRule: 'EVENODD' }],
          fills: [
            {
              type: 'GRADIENT_LINEAR',
              gradientAngle: 45,
              gradientStops: [
                { position: 0, color: '#FF0066' },
                { position: 1, color: '#3B82F6' },
              ],
            },
          ],
          strokes: [{ type: 'SOLID', color: '#FFFFFF', opacity: 0.8 }],
          strokeWeight: 3,
          strokeAlign: 'CENTER',
          strokeCap: 'ROUND',
          strokeJoin: 'BEVEL',
          strokeDashes: [8, 4],
        },
        {
          id: 'fig_star_1',
          name: 'Badge Star',
          type: 'STAR',
          x: 280,
          y: 40,
          width: 80,
          height: 80,
          pointCount: 5,
          innerRadius: 0.4,
          fillHex: '#FACC15',
        },
        {
          id: 'fig_al_1',
          name: 'Auto Card',
          type: 'FRAME',
          x: 40,
          y: 200,
          width: 480,
          height: 160,
          clipsContent: true,
          cornerRadius: 16,
          layoutMode: 'HORIZONTAL',
          layoutWrap: 'WRAP',
          itemSpacing: 16,
          counterAxisSpacing: 12,
          paddingTop: 20,
          paddingRight: 24,
          paddingBottom: 20,
          paddingLeft: 24,
          primaryAxisAlignItems: 'SPACE_BETWEEN',
          counterAxisAlignItems: 'CENTER',
          boundVariables: { fills: 'fig_var_bg' },
          children: [
            {
              name: 'Title',
              type: 'TEXT',
              width: 240,
              height: 48,
              characters: 'Hello Figma Parity',
              textStyleId: 'fig_ts_h1',
              style: {
                fontFamily: 'Inter',
                fontWeight: 700,
                fontSize: 32,
                textAlignHorizontal: 'JUSTIFIED',
                textAutoResize: 'HEIGHT',
              },
              layoutSizingHorizontal: 'FILL',
              layoutGrow: 2,
            },
          ],
        },
        {
          id: 'fig_cset_btn',
          name: 'PillButton',
          type: 'COMPONENT_SET',
          x: 600,
          y: 40,
          width: 300,
          height: 120,
          children: [
            { id: 'fig_var_sm', name: 'Size=Small, State=Default', type: 'COMPONENT', width: 100, height: 32, fillHex: '#2563EB' },
            { id: 'fig_var_lg', name: 'Size=Large, State=Hover', type: 'COMPONENT', width: 180, height: 48, fillHex: '#1D4ED8' },
          ],
        },
        {
          id: 'fig_inst_1',
          name: 'Primary CTA Instance',
          type: 'INSTANCE',
          componentId: 'fig_var_sm',
          variantProperties: { Size: 'Small', State: 'Default' },
          x: 600,
          y: 220,
          width: 100,
          height: 32,
        },
        {
          name: 'Unsupported Sticky',
          type: 'STICKY_NOTE_UNKNOWN',
          x: 900,
          y: 100,
          width: 140,
          height: 140,
        },
      ],
    },
  });

  const importedLayers = figmaResult.comp.shots[0].layers;
  assert.equal(importedLayers.length, 6);

  const importedVec = importedLayers[0];
  assert.ok(importedVec.vectorGeometry, 'Figma VECTOR parses cubic Bézier path into VectorGeometry');
  assert.equal(importedVec.vectorGeometry.fillRule, 'evenodd');
  assert.equal(importedVec.vectorGeometry.subpaths[0].closed, true);
  assert.equal(importedVec.fills?.[0].type, 'linear-gradient');
  assert.equal(importedVec.strokes?.[0].style, 'Dashed');
  assert.deepEqual(importedVec.strokes?.[0].dash, [8, 4]);
  assert.equal(importedVec.strokes?.[0].cap, 'round');
  assert.equal(importedVec.strokes?.[0].join, 'Bevel');

  const importedStar = importedLayers[1];
  assert.equal(importedStar.vectorGeometry?.subpaths[0].points.length, 10, '5-point star has 10 alternating vertices');

  const importedAl = importedLayers[2];
  assert.equal(importedAl.type, 'frame', 'Auto Layout Figma FRAME maps to Raylight frame');
  assert.equal(importedAl.clipContent, true);
  assert.equal(importedAl.autoLayout?.enabled, true);
  assert.equal(importedAl.autoLayout?.direction, 'wrap');
  assert.equal(importedAl.autoLayout?.distribution, 'space-between');
  assert.equal(importedAl.autoLayout?.paddingX, 24);
  assert.equal(importedAl.autoLayout?.paddingY, 20);
  assert.equal(importedAl.variableBindings?.fillColor, 'fig_var_bg');
  assert.equal(importedAl.children?.[0].typography?.alignH, 'justify');
  assert.equal(importedAl.children?.[0].layoutSizing?.widthMode, 'fill');
  assert.equal(importedAl.children?.[0].autoLayoutChild?.grow, 2);

  assert.equal(figmaResult.componentSets.length, 1, 'Figma COMPONENT_SET imports as ComponentSetDefinition');
  assert.deepEqual(figmaResult.componentSets[0].variantAxes, {
    Size: ['Small', 'Large'],
    State: ['Default', 'Hover'],
  });
  const importedInst = importedLayers[4];
  assert.ok(importedInst.componentInstance?.componentId, 'Figma INSTANCE links to imported ComponentDefinition');
  assert.equal(importedInst.componentInstance?.componentSetId, figmaResult.componentSets[0].id);

  assert.equal(figmaResult.paintStyles.length, 1);
  assert.equal(figmaResult.textStyles.length, 1);
  assert.equal(figmaResult.variableCollections.length, 1);
  assert.equal(figmaResult.variables.length, 1);
  assert.equal(figmaResult.warnings.length, 1, 'Unknown Figma node emits explicit warning');
  assert.equal(figmaResult.warnings[0].nodeType, 'STICKY_NOTE_UNKNOWN');
  assert.equal(importedLayers[5].type, 'group', 'Unknown node preserved as container group');

  // Regression: mergeFigmaImportIntoDocument populates ProjectDocument cleanly
  const mergedDoc = createProjectDocument('proj_figma_merged', 'Merged Figma');
  mergeFigmaImportIntoDocument(mergedDoc, figmaResult);
  assert.ok(mergedDoc.canvas.comps.some((c) => c.id === figmaResult.comp.id));
  assert.equal(mergedDoc.componentSets?.length, 1);
  assert.equal(mergedDoc.paintStyles?.length, 1);
  assert.equal(mergedDoc.variables?.length, 1);

  // 5. Coercion round-trip persistence for Components, ComponentSets, Styles & Variables
  const rtDoc = coerceProjectDocument(JSON.parse(JSON.stringify(doc)));
  assert.equal(rtDoc.components?.length, doc.components.length);
  assert.equal(rtDoc.componentSets?.length, 1);
  assert.equal(rtDoc.paintStyles?.length, 1);
  assert.equal(rtDoc.textStyles?.length, 1);
  assert.equal(rtDoc.variableCollections?.[0].activeMode, 'Dark');
  assert.equal(rtDoc.variables?.length, 2);

  // 6. Deep Audit Regressions:
  //    (a) Forward-referenced Figma INSTANCE declared BEFORE its COMPONENT_SET resolves componentId & componentSetId
  //    (b) boundVariables omits undefined keys & strokeMiterAngle maps to miterLimit
  //    (c) SVG smooth cubic (S/s) & smooth quadratic (T/t) commands parse into cubic Bézier handles
  const forwardImport = importFigmaDocument({
    frame: {
      name: 'Forward Ref Page',
      type: 'FRAME',
      width: 1200,
      height: 800,
      children: [
        {
          id: 'fig_fwd_inst',
          name: 'Early Instance',
          type: 'INSTANCE',
          componentId: 'fig_late_var_dark',
          variantProperties: { Theme: 'Dark' },
          x: 20,
          y: 20,
          width: 140,
          height: 44,
          boundVariables: { fills: 'fig_var_surface' },
        },
        {
          id: 'fig_smooth_svg',
          name: 'Smooth Wave',
          type: 'VECTOR',
          x: 200,
          y: 20,
          width: 200,
          height: 100,
          vectorPaths: [
            { data: 'M 0 50 C 20 0 60 0 80 50 S 140 100 160 50 Q 180 10 200 50 T 240 50' },
          ],
          strokes: [{ type: 'SOLID', color: '#FFFFFF' }],
          strokeWeight: 2,
          strokeJoin: 'MITER',
          strokeMiterAngle: 28.96,
        },
        {
          id: 'fig_late_cset',
          name: 'LateButton',
          type: 'COMPONENT_SET',
          x: 40,
          y: 200,
          width: 300,
          height: 100,
          children: [
            { id: 'fig_late_var_light', name: 'Theme=Light', type: 'COMPONENT', width: 140, height: 44, fillHex: '#FFFFFF' },
            { id: 'fig_late_var_dark', name: 'Theme=Dark', type: 'COMPONENT', width: 140, height: 44, fillHex: '#111827' },
          ],
        },
      ],
    },
  });
  const fwdInst = forwardImport.comp.shots[0].layers[0];
  assert.equal(
    fwdInst.componentInstance?.componentSetId,
    forwardImport.componentSets[0].id,
    'Forward-referenced INSTANCE resolves componentSetId after COMPONENT_SET is parsed',
  );
  assert.equal(
    fwdInst.componentInstance?.componentId,
    forwardImport.components[1].id,
    'Forward-referenced INSTANCE resolves exact variant componentId',
  );
  assert.deepEqual(
    Object.keys(fwdInst.variableBindings ?? {}),
    ['fillColor'],
    'Imported variableBindings contains only defined keys (no undefined key pollution)',
  );
  const smoothVec = forwardImport.comp.shots[0].layers[1];
  assert.equal(
    smoothVec.vectorGeometry?.subpaths[0].points.length,
    5,
    'SVG S and T smooth Bezier commands produce all 5 anchors',
  );
  assert.ok(
    smoothVec.vectorGeometry?.subpaths[0].points[1].handleOut &&
      Math.abs(smoothVec.vectorGeometry.subpaths[0].points[1].handleOut.x - 20) < 0.01,
    'SVG S command reflects previous cubic control point accurately',
  );
  assert.ok(
    smoothVec.strokes?.[0].miterLimit && smoothVec.strokes[0].miterLimit > 3.5 && smoothVec.strokes[0].miterLimit < 4.5,
    'Figma strokeMiterAngle maps to StrokePaint.miterLimit (~4.0 at 28.96 deg)',
  );

  //    (d) Nested instance override survives nested resolution & syncInstancesOfComponent propagates inner updates
  const innerSource = createLayer('rectangle', 'Inner Badge');
  innerSource.fill.color = 'EF4444';
  innerSource.fills = [createSolidFillPaint('EF4444', 100, true)];
  const innerDef = createComponentFromLayer(innerSource, 'Inner Badge');

  const outerSource = createLayer('frame', 'Outer Card');
  const nestedInst = instantiateComponent(innerDef.id, { components: [innerDef] }, { name: 'Nested Badge' })!;
  outerSource.children = [nestedInst];
  const outerDef = createComponentFromLayer(outerSource, 'Outer Card');

  const nestedDoc = createProjectDocument('proj_nested_inst', 'Nested Instance Test');
  nestedDoc.components = [innerDef, outerDef];
  const liveOuter = instantiateComponent(outerDef.id, nestedDoc, { name: 'Live Outer Card' })!;
  const nestedKey = outerDef.source.children![0].sourceNodeId!;
  setInstanceOverride(liveOuter, nestedKey, { opacity: 45 });
  nestedDoc.canvas.comps[0].shots[0].layers = [liveOuter];

  const resolvedNested = resolveComponentInstance(liveOuter, nestedDoc);
  assert.equal(
    resolvedNested.children?.[0].opacity,
    45,
    'Outer instance override on nested component instance is NOT overwritten by nested resolution',
  );
  assert.equal(resolvedNested.children?.[0].fill.color, 'EF4444');

  // Edit inner component fill and sync -> outer instance picks up inner change while keeping opacity=45 override!
  innerDef.source.fill.color = '22C55E';
  innerDef.source.fills = [createSolidFillPaint('22C55E', 100, true)];
  const nestedSynced = syncInstancesOfComponent(nestedDoc, innerDef.id);
  assert.equal(nestedSynced, 1, 'syncInstancesOfComponent propagates inner component edit into outer instance');
  assert.equal(nestedDoc.canvas.comps[0].shots[0].layers[0].children?.[0].fill.color, '22C55E');
  assert.equal(nestedDoc.canvas.comps[0].shots[0].layers[0].children?.[0].opacity, 45);

  //    (e) computeDesignSystemRevision detects textStyle textCase / decoration changes
  const revBefore = computeDesignSystemRevision(doc);
  doc.textStyles![0].textCase = 'Uppercase';
  const revAfter = computeDesignSystemRevision(doc);
  assert.notEqual(revBefore, revAfter, 'computeDesignSystemRevision invalidates on textStyle textCase update');

  //    (f) Regression: editing normal layers AND component instances inside Immer `useDocumentStore.mutate()`
  //        with `clonePlain` + `recordInstanceEditsAsOverrides` never throws DataCloneError on Immer drafts
  const immerDoc = createProjectDocument('proj_immer_inspector', 'Immer Draft Inspector Test');
  const immerRect = createLayer('rectangle', 'Normal Rect');
  const immerSrc = createLayer('frame', 'Immer Comp');
  immerSrc.fills = [createSolidFillPaint('3B82F6', 100, true)];
  const immerDef = createComponentFromLayer(immerSrc, 'Immer Comp');
  immerDoc.components = [immerDef];
  const immerInst = instantiateComponent(immerDef.id, immerDoc, { name: 'Immer Instance' })!;
  immerDoc.canvas.comps[0].shots[0].layers = [immerRect, immerInst];

  const store = useDocumentStore.getState();
  store.loadDocument(immerDoc);
  store.mutate('Inspector edit on normal layer', (draft) => {
    const shot = draft.canvas.comps[0].shots[0];
    const node = findLayerById(shot.layers, immerRect.id)!;
    const before = clonePlain(node);
    node.transform.x = 123;
    node.opacity = 77;
    recordInstanceEditsAsOverrides(shot.layers, immerRect.id, before, node);
  });
  store.mutate('Inspector edit on component instance', (draft) => {
    const shot = draft.canvas.comps[0].shots[0];
    const node = findLayerById(shot.layers, immerInst.id)!;
    const before = clonePlain(node);
    node.fills = [createSolidFillPaint('EF4444', 100, true)];
    node.fill.color = 'EF4444';
    node.opacity = 65;
    recordInstanceEditsAsOverrides(shot.layers, immerInst.id, before, node);
  });
  const latestShot = useDocumentStore.getState().document.canvas.comps[0].shots[0];
  assert.equal(latestShot.layers[0].transform.x, 123, 'Normal layer Immer edit succeeds');
  assert.equal(latestShot.layers[0].opacity, 77);
  assert.equal(
    latestShot.layers[1].componentInstance?.overrides?.['__root__']?.opacity,
    65,
    'Component instance Immer edit persists override without DataCloneError',
  );
  assert.equal(
    latestShot.layers[1].componentInstance?.overrides?.['__root__']?.fills?.[0].type,
    'solid',
    'Component instance Immer fill edit clones draft fills cleanly',
  );
}
