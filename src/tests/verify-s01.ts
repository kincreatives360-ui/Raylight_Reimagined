import assert from 'node:assert/strict';
import { applyFullGradeToRgba } from '@/engine/postfx/shaders/grading/primary-grade.glsl';
import { ALL_BACKGROUND_SHADERS, getBackgroundShader } from '@/engine/shaders/backgrounds';
import { CURATED_BACKGROUND_IMAGES, resolveImageBackgroundUrl } from '@/engine/shaders/backgrounds/curated-images';
import { normalizeBgHex, resolveBgShaderUniforms } from '@/engine/shaders/backgrounds/types';
import { removeLayerById } from '@/lib/layer-tree-ops';
import { coerceProjectDocument } from '@/model/coerce';
import { createEmptyComp, createEmptyShot, createLayer, createProjectDocument } from '@/model/factories';
import { migrateProjectDocument } from '@/model/migrations';
import { CURRENT_SCHEMA_VERSION } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { formatTimecode, usePlaybackStore } from '@/stores/playback-store';
import { createDefaultGrade } from '@/stores/video-grade-store';
import { verifyCameraViewMode } from '@/tests/verify-camera-view-mode';

export function runStageS01Verification() {
  verifyCameraViewMode();
  // 1. Coercion & v1 -> v2 Migration (F-009)
  const v1Raw = {
    id: 'legacy-1',
    schemaVersion: 1,
    name: 'Legacy Project',
    canvas: { comps: [{ id: 'c1', name: 'Comp 1', width: 99999, fps: 999, shots: [{ id: 's1', name: 'Shot 1', startTime: 0, duration: 3, colorToken: '--color-shot', graded: false, layers: [], camera: { position: { x: 0, y: 0, z: 1800 }, target: { x: 0, y: 0, z: 0 }, animations: [] } }] }] },
  };
  const migrated = migrateProjectDocument(v1Raw);
  assert.equal(migrated.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.equal(migrated.canvas.comps[0].width, 7680, 'width clamped to max 7680');
  assert.equal(migrated.canvas.comps[0].fps, 30, 'invalid fps coerced to 30');
  assert.equal(migrated.canvas.comps[0].shots[0].room.environment, 'Studio', 'v1->v2 adds RoomActor');
  assert.ok(Array.isArray(migrated.comments), 'v1->v2 adds comments[]');
  const coercedNull = coerceProjectDocument(null);
  assert.equal(coercedNull.canvas.comps.length, 1);
  // Deep partial shot coercion
  const coercedPartialShot = coerceProjectDocument({
    id: 'partial-1',
    canvas: { comps: [{ id: 'c1', shots: [{ id: 's-partial' }] }] },
  });
  assert.ok(Array.isArray(coercedPartialShot.canvas.comps[0].shots[0].layers), 'partial shot gets layers[]');
  assert.ok(Array.isArray(coercedPartialShot.canvas.comps[0].shots[0].lights), 'partial shot gets lights[]');
  assert.ok(coercedPartialShot.canvas.comps[0].shots[0].duration >= 0.1, 'partial shot gets valid duration');
  const coercedEmptyShots = coerceProjectDocument({
    id: 'empty-shots',
    canvas: { comps: [{ id: 'empty-comp', shots: [] }] },
  });
  assert.equal(coercedEmptyShots.canvas.comps[0].shots.length, 0, 'empty shot arrays persist through document coercion');
  assert.equal(
    migrateProjectDocument(coercedEmptyShots).canvas.comps[0].shots.length,
    0,
    'empty shot arrays persist through document migration',
  );

  // 2. Immer Undo/Redo + 60-frame Transaction Collapse + Abort Rollback (F-010)
  const docStore = useDocumentStore.getState();
  docStore.loadDocument(createProjectDocument('test-proj', 'Test'));
  const compId = useDocumentStore.getState().document.canvas.comps[0].id;

  docStore.beginTransaction('Scrub lens');
  for (let i = 1; i <= 60; i++) {
    useDocumentStore.getState().mutate('Scrub lens', (d) => {
      d.canvas.comps[0].lensMm = 39 + i;
    });
  }
  useDocumentStore.getState().commitTransaction();
  assert.equal(useDocumentStore.getState().document.canvas.comps[0].lensMm, 99);
  assert.equal(useDocumentStore.getState().history.past.length, 1, '60 scrubs collapsed into 1 history entry');

  useDocumentStore.getState().undo();
  assert.equal(useDocumentStore.getState().document.canvas.comps[0].lensMm, 39, '1 undo restores original 39mm');
  useDocumentStore.getState().redo();
  assert.equal(useDocumentStore.getState().document.canvas.comps[0].lensMm, 99, 'redo restores 99mm');

  useDocumentStore.getState().beginTransaction('Aborted scrub');
  useDocumentStore.getState().mutate('Aborted scrub', (d) => {
    d.canvas.comps[0].lensMm = 150;
  });
  useDocumentStore.getState().abortTransaction();
  assert.equal(useDocumentStore.getState().document.canvas.comps[0].lensMm, 99, 'abort rolls back to 99mm');
  assert.equal(useDocumentStore.getState().history.past.length, 1, 'abort leaves 0 history pollution');

  // Undo during open transaction cleanly aborts the transaction instead of corrupting history
  useDocumentStore.getState().beginTransaction('Interrupted scrub');
  useDocumentStore.getState().mutate('Interrupted scrub', (d) => {
    d.canvas.comps[0].lensMm = 180;
  });
  useDocumentStore.getState().undo();
  assert.equal(useDocumentStore.getState().document.canvas.comps[0].lensMm, 99, 'undo during tx rolls back to 99mm');
  assert.equal(useDocumentStore.getState().history.transaction, null, 'tx cleared after undo');

  // 3. Selection Multi-Select, Range-Select & Escape Hierarchy Unwind (F-011)
  const ui = useEditorUIStore.getState();
  ui.setActiveComp(compId);
  ui.setActiveShot('shot-1');
  ui.selectLayer('L1');
  ui.selectLayer('L3', { additive: true });
  assert.deepEqual(useEditorUIStore.getState().selectedLayerIds, ['L1', 'L3']);
  ui.rangeSelectLayers(['L1', 'L2', 'L3', 'L4'], 'L1');
  assert.deepEqual(useEditorUIStore.getState().selectedLayerIds, ['L1', 'L2', 'L3']);
  ui.selectBlock('B1');
  ui.setActiveTool('rectangle');

  useEditorUIStore.getState().escapeSelection(); // tool -> select
  assert.equal(useEditorUIStore.getState().activeTool, 'select');
  useEditorUIStore.getState().escapeSelection(); // block -> []
  assert.deepEqual(useEditorUIStore.getState().selectedBlockIds, []);
  useEditorUIStore.getState().escapeSelection(); // layers -> []
  assert.deepEqual(useEditorUIStore.getState().selectedLayerIds, []);
  useEditorUIStore.getState().escapeSelection(); // shot -> null
  assert.equal(useEditorUIStore.getState().activeShotId, null);
  useEditorUIStore.getState().escapeSelection(); // comp -> null (Canvas overview)
  assert.equal(useEditorUIStore.getState().activeCompId, null);
  ui.setVectorEditLayerId('vector-layer');
  ui.setEditingDofEffectId('dof-effect');
  useEditorUIStore.getState().escapeSelection();
  assert.equal(useEditorUIStore.getState().vectorEditLayerId, null, 'Escape exits vector editing first');
  assert.equal(useEditorUIStore.getState().editingDofEffectId, 'dof-effect', 'Escape unwinds one editor mode at a time');
  useEditorUIStore.getState().escapeSelection();
  assert.equal(useEditorUIStore.getState().editingDofEffectId, null, 'Escape exits the DoF reticle mode');

  // 4. Playback J/K/L Shuttle & Seconds/Frames Timecode (F-012)
  assert.equal(formatTimecode(1.734, 'seconds', 30), '1.73s');
  assert.equal(formatTimecode(1.734, 'frames', 30), '1:22');
  const pb = usePlaybackStore.getState();
  pb.shuttleStop();
  pb.shuttleForward();
  assert.equal(usePlaybackStore.getState().playbackRate, 1);
  pb.shuttleForward();
  assert.equal(usePlaybackStore.getState().playbackRate, 2);
  pb.shuttleForward();
  assert.equal(usePlaybackStore.getState().playbackRate, 4);
  pb.shuttleForward();
  assert.equal(usePlaybackStore.getState().playbackRate, 8);
  pb.shuttleBackward();
  assert.equal(usePlaybackStore.getState().playbackRate, -1);
  pb.shuttleStop();
  assert.equal(usePlaybackStore.getState().isPlaying, false);

  // Duration clamping & play-at-end rewind when loop=false
  pb.setDuration(10);
  pb.seek(8);
  pb.setDuration(5);
  assert.equal(usePlaybackStore.getState().currentTime, 5, 'currentTime clamped when duration shrinks');
  pb.setLoop(false);
  pb.play();
  assert.equal(usePlaybackStore.getState().currentTime, 0, 'play at end rewinds to 0 when loop=false');
  pb.shuttleStop();
  pb.setLoop(true);

  // 5. Clean empty shot/comp factories, selectedShotId unwind, multi-shot deletion, hue curves & 0 dead shader uniforms
  const emptyShot = createEmptyShot('Shot 2', 4.5, 4);
  assert.equal(emptyShot.layers.length, 0, 'createEmptyShot has 0 hardcoded layers');
  assert.equal(emptyShot.lights.length, 0, 'createEmptyShot has 0 hardcoded lights');
  assert.equal(emptyShot.room.enabled, false, 'createEmptyShot has room disabled');

  const multiComp = createEmptyComp('Multi');
  const layerInShot1 = createLayer('rectangle', 'Box 1');
  multiComp.shots[0].layers.push(layerInShot1);
  multiComp.shots.push(emptyShot);
  ui.setActiveComp(multiComp.id);
  ui.selectShot(emptyShot.id);
  assert.equal(useEditorUIStore.getState().selectedShotId, emptyShot.id);
  useEditorUIStore.getState().escapeSelection();
  assert.equal(useEditorUIStore.getState().selectedShotId, null, 'Escape unwinds selectedShotId');
  let removedAcrossShots = false;
  for (const s of multiComp.shots) {
    if (removeLayerById(s.layers, layerInShot1.id)) removedAcrossShots = true;
  }
  assert.equal(removedAcrossShots, true, 'Layer in Shot 1 removable even while Shot 2 is selected');
  assert.equal(multiComp.shots[0].layers.length, 0, 'Shot 1 now has 0 layers after delete');

  const hueGrade = createDefaultGrade();
  hueGrade.curvesEnabled = true;
  hueGrade.hueCurveMode = 'Shift one color';
  hueGrade.hueCurvePoints = [0.95, 0.5, 0.5, 0.5, 0.5, 0.5];
  const redPixel = new Uint8ClampedArray([220, 40, 40, 255]);
  const shifted = applyFullGradeToRgba(redPixel, hueGrade, false);
  assert.ok(shifted[0] !== redPixel[0] || shifted[1] !== redPixel[1] || shifted[2] !== redPixel[2], 'Hue curve shifts pixel RGB');

  for (const sh of ALL_BACKGROUND_SHADERS) {
    const body = sh.fragmentShader.slice(sh.fragmentShader.indexOf('void main'));
    let slot = 0;
    for (const p of sh.params) {
      if (p.key === 'speed') continue;
      if (p.key === 'angle') {
        assert.ok(body.includes('uAngle'), `${sh.id} missing uAngle usage`);
        continue;
      }
      assert.ok(body.includes(`uP${slot}`), `${sh.id}.${p.key} (uP${slot}) unused in shader`);
      slot++;
    }
    if (
      sh.id === 'Halo' ||
      sh.id === 'Warp' ||
      sh.id === 'Dot Matrix' ||
      sh.id === 'Mosaic' ||
      sh.id === 'Voxels' ||
      sh.id === 'Line Screen' ||
      sh.id === 'Undertones' ||
      sh.id === 'Prism'
    ) {
      assert.ok(
        body.includes('rotateAspect(') || body.includes('uResolution.x / max(1.0, uResolution.y)'),
        `${sh.id} missing aspect-ratio correction`,
      );
    }
    if (sh.id === 'Dot Matrix') {
      assert.ok(!body.includes('rotateUv('), 'Dot Matrix must rotate after aspect scaling (rotateAspect)');
    }
  }

  assert.equal(normalizeBgHex('   ', 'F5B82E'), '#F5B82E', 'blank hex falls back cleanly');
  assert.equal(normalizeBgHex('not-hex', 'F5B82E'), '#F5B82E', 'invalid hex falls back cleanly');
  assert.equal(normalizeBgHex('#2E6BE6'), '#2E6BE6', 'leading # normalized');

  // Clearing color, accent, palette, or numeric params resets immediately to shader defaults
  const haloDef = getBackgroundShader('Halo');
  const clearedHalo = resolveBgShaderUniforms(haloDef, {
    type: 'shader',
    shaderId: 'Halo',
    palette: [],
    params: { color: '', accent: '   ', speed: '', size: Number.NaN },
  });
  assert.equal(clearedHalo.color, `#${haloDef.defaultColor}`, 'cleared color resets to defaultColor');
  assert.equal(clearedHalo.accent, '#2E6BE6', 'blank accent resets to fallback accent');
  assert.equal(clearedHalo.palette[0], `#${haloDef.defaultPalette?.[0]}`, 'empty palette resets to defaultPalette');
  assert.equal(clearedHalo.speed, 1, 'NaN speed resets to 1');
  assert.equal(clearedHalo.params[0], 100, 'NaN shader slider resets to defaultValue');

  const partialPalHalo = resolveBgShaderUniforms(haloDef, {
    type: 'shader',
    shaderId: 'Halo',
    palette: ['112233', ''],
    params: {},
  });
  assert.equal(partialPalHalo.palette[0], '#112233', 'custom palette slot kept');
  assert.equal(partialPalHalo.palette[1], `#${haloDef.defaultPalette?.[1]}`, 'empty palette slot falls back to defaultPalette[1]');

  const voxelsDef = getBackgroundShader('Voxels');
  const clearedVoxels = resolveBgShaderUniforms(voxelsDef, { type: 'shader', shaderId: 'Voxels', params: {} });
  assert.equal(clearedVoxels.params[3], 100, 'unused uP3 slot resets to 100');

  assert.equal(CURATED_BACKGROUND_IMAGES.length, 18, '18 curated background image presets available');
  assert.ok(
    resolveImageBackgroundUrl({ type: 'image', assetId: '', presetId: 'red-distortion-2' }).startsWith('data:image/'),
    'Curated preset resolves to offline data URL',
  );
  assert.equal(
    resolveImageBackgroundUrl(
      { type: 'image', assetId: 'custom_1', presetId: 'bg-1' },
      { custom_1: { id: 'custom_1', name: 'bg.png', kind: 'image', url: 'blob:test-bg', createdAt: '' } },
    ),
    'blob:test-bg',
    'Uploaded assetId takes precedence over presetId',
  );

  return 'ALL STAGE S01 ASSERTIONS PASSED';
}
