import assert from 'node:assert/strict';
import { coerceProjectDocument } from '@/model/coerce';
import { createProjectDocument } from '@/model/factories';
import { migrateProjectDocument } from '@/model/migrations';
import { CURRENT_SCHEMA_VERSION } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { formatTimecode, usePlaybackStore } from '@/stores/playback-store';

export function runStageS01Verification() {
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

  return 'ALL STAGE S01 ASSERTIONS PASSED';
}
