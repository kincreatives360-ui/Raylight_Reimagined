import assert from 'node:assert/strict';
import {
  addCompMarker,
  deleteShot,
  duplicateShot,
  findAdjacentMarkerTime,
  rippleShotStartTimes,
  slideClipFrames,
  splitShotAtTime,
  staggerLayerClips,
  trimClipIn,
  trimClipOut,
} from '@/engine/timeline/timeline-ops';
import { createDefaultComp, createLayer } from '@/model/factories';

export function runStageS07Verification() {
  const comp = createDefaultComp('Comp 1');
  const shot1 = comp.shots[0];
  shot1.duration = 4.0;
  rippleShotStartTimes(comp);

  // 1. Split shot at playhead (⌘B)
  const right = splitShotAtTime(comp, shot1.id, 1.5);
  assert.ok(right !== null);
  assert.equal(comp.shots.length, 2);
  assert.equal(comp.shots[0].duration, 1.5);
  assert.equal(comp.shots[1].startTime, 1.5);
  assert.equal(comp.shots[1].duration, 2.5);

  // 2. Duplicate shot (⌘D) & ripple
  const dup = duplicateShot(comp, comp.shots[0].id);
  assert.ok(dup !== null);
  assert.equal(comp.shots.length, 3);
  assert.equal(comp.shots[2].startTime, 3.0);

  const deletableComp = createDefaultComp('Delete to empty');
  const deletableFirst = deletableComp.shots[0];
  const secondShot = { ...structuredClone(deletableFirst), id: 'second-shot', name: 'Shot 2', startTime: deletableFirst.duration };
  deletableComp.shots.push(secondShot);
  assert.equal(deleteShot(deletableComp, deletableFirst.id), true, 'first shot can be deleted');
  assert.equal(deletableComp.shots.length, 1, 'one shot remains after first deletion');
  assert.equal(deletableComp.shots[0].startTime, 0, 'remaining shot ripples to the start');
  assert.equal(deleteShot(deletableComp, secondShot.id), true, 'last shot can be deleted');
  assert.equal(deletableComp.shots.length, 0, 'comp can contain zero shots');
  assert.equal(deleteShot(deletableComp, secondShot.id), false, 'deleting a missing shot is a no-op');

  // 3. Clip Trim In (Q), Trim Out (W), Slide Frames (⌥./⌥,), Stagger (⌥ Drag)
  const l1 = createLayer('rectangle', 'R1');
  l1.clipStart = 0;
  l1.clipDuration = 4;
  trimClipIn(l1, 1.0);
  assert.equal(l1.clipStart, 1.0);
  assert.equal(l1.clipDuration, 3.0);
  trimClipOut(l1, 2.5);
  assert.equal(l1.clipDuration, 1.5);
  slideClipFrames(l1, 15, 30); // +0.5s
  assert.equal(l1.clipStart, 1.5);

  const l2 = createLayer('text', 'T1');
  staggerLayerClips([l1, l2], 0.5);
  assert.equal(l1.clipStart, 0);
  assert.equal(l2.clipStart, 0.5);

  // 4. Markers (M, ⇧M, ⌘⇧M)
  addCompMarker(comp, 2.5, 'Beat');
  addCompMarker(comp, 1.0, 'Intro');
  assert.equal(comp.markers[0].time, 1.0, 'markers sorted chronologically');
  assert.equal(findAdjacentMarkerTime(comp, 0.5, 'next'), 1.0);
  assert.equal(findAdjacentMarkerTime(comp, 2.0, 'next'), 2.5);
  assert.equal(findAdjacentMarkerTime(comp, 2.0, 'prev'), 1.0);

  return 'ALL STAGE S07 ASSERTIONS PASSED';
}
