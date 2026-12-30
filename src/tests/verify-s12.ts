import { SFX_SOUND_PACKS } from '@/data/sfx-packs';
import { dbToLinear, secondsToBarBeatTick, snapTimeToGrid } from '@/engine/audio/DawAudioEngine';
import { useDawStore } from '@/stores/daw-store';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`Stage S12 Verification Failed: ${msg}`);
}

export function runStageS12Verification(): string {
  // 1. 27 SFX Sound Packs catalog
  assert(SFX_SOUND_PACKS.length === 27, `Expected 27 SFX packs, got ${SFX_SOUND_PACKS.length}`);
  assert(SFX_SOUND_PACKS[0].name === 'Motion sounds 2' && SFX_SOUND_PACKS[0].count === 79, 'First SFX pack mismatch');

  // 2. BPM clock & Bar:Beat:Tick conversion (128 BPM)
  assert(secondsToBarBeatTick(0, 128) === '1:1:00', '0s should be 1:1:00');
  const oneBarSec = (60 / 128) * 4;
  assert(secondsToBarBeatTick(oneBarSec, 128) === '2:1:00', `1 bar at 128 BPM should be 2:1:00, got ${secondsToBarBeatTick(oneBarSec, 128)}`);

  // 3. Snap grid math (1/4 beat at 120 BPM = 0.125s)
  const snapped = snapTimeToGrid(0.24, 120, '1/4');
  assert(Math.abs(snapped - 0.25) < 1e-6, `Expected 0.25s snap, got ${snapped}`);
  assert(Math.abs(dbToLinear(0) - 1) < 1e-6 && dbToLinear(-60) === 0, 'dB to linear mismatch');

  // 4. DAW Store clip add, slice, mute, delete, and effect chain
  const daw = useDawStore.getState();
  daw.setBpm(120);
  daw.setSnapDivision('1/4');
  const trackId = daw.tracks[0].id;
  const clip = daw.addClip(trackId, {
    name: 'Whoosh Test',
    startSec: 1.0,
    durationSec: 2.0,
    muted: false,
    color: '#3b82f6',
  });
  const sliced = useDawStore.getState().sliceClipAtTime(trackId, clip.id, 2.0);
  assert(sliced === true, 'Slice at 2.0s should succeed');
  const afterSlice = useDawStore.getState().tracks[0].clips.filter((c) => c.name === 'Whoosh Test');
  assert(afterSlice.length === 2, `Expected 2 sliced clips, got ${afterSlice.length}`);

  useDawStore.getState().toggleClipMute(trackId, afterSlice[0].id);
  assert(useDawStore.getState().tracks[0].clips.find((c) => c.id === afterSlice[0].id)?.muted === true, 'Clip mute failed');

  useDawStore.getState().addEffect('Reverb');
  assert(useDawStore.getState().effects.some((e) => e.type === 'Reverb'), 'Add Reverb effect failed');

  return 'ALL STAGE S12 ASSERTIONS PASSED (27 SFX packs, 128 BPM bar:beat:tick, 1/4 snap, clip slice/mute, DSP effect chain)';
}
