import {
  ALL_ASPECT_SHAPES,
  VIDEO_LENGTH_OPTIONS,
  VOICEOVER_DEFAULTS,
  useCreateStudioStore,
} from '@/stores/create-studio-store';
import { MAX_VOICEOVER_CHARS } from '@/workspaces/create/VoiceoverStudio';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`Stage S11 Verification Failed: ${msg}`);
}

export function runStageS11Verification(): string {
  // 1. Exact observed specs
  assert(ALL_ASPECT_SHAPES.length === 9, `Expected 9 aspect shapes, got ${ALL_ASPECT_SHAPES.length}`);
  assert(ALL_ASPECT_SHAPES.includes('16:9') && ALL_ASPECT_SHAPES.includes('4:5'), 'Missing 16:9 or 4:5 shape');
  assert(VIDEO_LENGTH_OPTIONS.length === 13, `Expected 13 video length options (3s-15s), got ${VIDEO_LENGTH_OPTIONS.length}`);
  assert(VIDEO_LENGTH_OPTIONS[0] === 3 && VIDEO_LENGTH_OPTIONS[12] === 15, 'Video length range must be 3s..15s');
  assert(MAX_VOICEOVER_CHARS === 5000, 'Voiceover limit must be 5000 chars');
  assert(VOICEOVER_DEFAULTS.model === 'Eleven v4', 'Voiceover model must be Eleven v4');
  assert(VOICEOVER_DEFAULTS.outputFormat === 'MP3 44.1 kHz (128kbps)', 'Voiceover output format mismatch');

  // 2. Generation store pipelines & credit deductions
  const store = useCreateStudioStore.getState();
  const startCredits = store.creditsRemaining;

  const img = store.createImageGeneration({
    prompt: 'Cyberpunk glass iPhone on dark marble',
    model: 'Pro',
    shape: '16:9',
    refsCount: 2,
  });
  assert(img.creditsCost === 20 && img.metadata.model === 'Pro', 'Image generation cost/model mismatch');

  const vid = useCreateStudioStore.getState().createVideoGeneration({
    prompt: 'Slow orbital camera push',
    shape: '9:16',
    lengthSec: 8,
    sound: true,
    hasStartFrame: true,
  });
  assert(vid.creditsCost === 140 && vid.metadata.durationSec === 8 && vid.metadata.sound === true, 'Video generation mismatch');

  const sfx = useCreateStudioStore.getState().createAudioGeneration({
    kind: 'sfx',
    prompt: 'Crisp glass whoosh',
  });
  assert(sfx.creditsCost === 10, 'SFX cost must be 10 credits');

  const music = useCreateStudioStore.getState().createAudioGeneration({
    kind: 'music',
    prompt: 'Ambient synth pulse',
    durationSec: 19,
    videoSynced: true,
  });
  assert(music.creditsCost === 100 && music.metadata.videoSynced === true && music.metadata.durationSec === 19, 'Video-synced music mismatch');

  const vo = useCreateStudioStore.getState().createAudioGeneration({
    kind: 'voiceover',
    prompt: '[whispers] Welcome to Raylight.',
    voice: VOICEOVER_DEFAULTS.voice,
  });
  assert(vo.kind === 'voiceover' && vo.metadata.outputFormat === 'MP3 44.1 kHz (128kbps)', 'Voiceover generation mismatch');

  const endCredits = useCreateStudioStore.getState().creditsRemaining;
  assert(endCredits === startCredits - (20 + 140 + 10 + 100 + 15), `Credits deduction mismatch: ${startCredits} -> ${endCredits}`);

  return 'ALL STAGE S11 ASSERTIONS PASSED (9 shapes, 13 video lengths 3s-15s, 20/140/10/100cr pipelines, Eleven v4 5000-char Voiceover)';
}
