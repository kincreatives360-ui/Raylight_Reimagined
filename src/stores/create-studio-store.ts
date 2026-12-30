import { create } from 'zustand';
import { createId } from '@/model/factories';

export type CreateNavSection = 'visual' | 'sfx' | 'music' | 'voiceover';
export type VisualGeneratorMode = 'image' | 'video';
export type AspectShape = '16:9' | '4:3' | '3:2' | '21:9' | '1:1' | '9:16' | '3:4' | '2:3' | '4:5';

export const ALL_ASPECT_SHAPES: readonly AspectShape[] = [
  '16:9',
  '4:3',
  '3:2',
  '21:9',
  '1:1',
  '9:16',
  '3:4',
  '2:3',
  '4:5',
] as const;

export const VIDEO_LENGTH_OPTIONS: readonly number[] = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
] as const;

export const VOICEOVER_DEFAULTS = {
  voice: 'Rachel — Calm & Narrative',
  model: 'Eleven v4',
  stability: 50,
  similarity: 75,
  outputFormat: 'MP3 44.1 kHz (128kbps)',
} as const;

export const VOICEOVER_VOICES: readonly string[] = [
  'Rachel — Calm & Narrative',
  'Adam — Deep & Cinematic',
  'Bella — Warm & Conversational',
  'Antoni — Crisp Commercial',
  'Elli — Bright & Energetic',
  'Josh — Documentary Studio',
] as const;

export interface GenerationItem {
  id: string;
  kind: 'image' | 'video' | 'sfx' | 'music' | 'voiceover';
  prompt: string;
  createdAt: string;
  status: 'generating' | 'ready';
  creditsCost: number;
  previewUrl: string;
  metadata: {
    model?: string;
    shape?: AspectShape;
    durationSec?: number;
    sound?: boolean;
    videoSynced?: boolean;
    voice?: string;
    outputFormat?: string;
    refsCount?: number;
    hasStartFrame?: boolean;
  };
}

function buildProceduralPosterDataUrl(prompt: string, shape: AspectShape, kind: 'image' | 'video'): string {
  if (typeof document === 'undefined') {
    return `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"/>`;
  }
  const [rw, rh] = shape.split(':').map(Number);
  const w = 640;
  const h = Math.max(240, Math.round((w * (rh || 9)) / (rw || 16)));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Deterministic palette seeded by prompt text
  let hash = 0;
  for (let i = 0; i < prompt.length; i++) hash = (hash * 31 + prompt.charCodeAt(i)) | 0;
  const hue1 = Math.abs(hash) % 360;
  const hue2 = (hue1 + 55) % 360;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, `hsl(${hue1}, 58%, 18%)`);
  grad.addColorStop(0.55, `hsl(${hue2}, 62%, 28%)`);
  grad.addColorStop(1, '#0b0d14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Luminous orb accent
  const rad = ctx.createRadialGradient(w * 0.65, h * 0.38, 12, w * 0.65, h * 0.38, Math.min(w, h) * 0.55);
  rad.addColorStop(0, `hsla(${hue2}, 90%, 72%, 0.55)`);
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '600 18px sans-serif';
  ctx.fillText(kind === 'video' ? 'AI VIDEO PREVIEW' : 'AI IMAGE PREVIEW', 24, h - 52);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '400 14px sans-serif';
  ctx.fillText(prompt.slice(0, 56), 24, h - 26);

  return canvas.toDataURL('image/png');
}

function buildSilentWavDataUrl(durationSec = 2): string {
  // Minimal valid PCM WAV data URL so HTMLAudioElement plays cleanly offline
  const sampleRate = 8000;
  const numSamples = Math.min(sampleRate * 4, Math.max(800, Math.round(sampleRate * durationSec)));
  const bytes = new Uint8Array(44 + numSamples);
  const view = new DataView(bytes.buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);
  for (let i = 0; i < numSamples; i++) {
    const env = Math.sin((i / numSamples) * Math.PI);
    const wave = Math.sin((i / sampleRate) * 2 * Math.PI * 330) * 32 * env;
    bytes[44 + i] = Math.round(128 + wave);
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return typeof btoa === 'function' ? `data:audio/wav;base64,${btoa(bin)}` : 'data:audio/wav;base64,';
}

export interface CreateStudioState {
  navSection: CreateNavSection;
  visualMode: VisualGeneratorMode;
  searchQuery: string;
  typeFilter: 'all' | 'image' | 'video';
  audioSort: 'newest' | 'oldest';
  creditsRemaining: number;
  generations: GenerationItem[];

  setNavSection: (section: CreateNavSection) => void;
  setVisualMode: (mode: VisualGeneratorMode) => void;
  setSearchQuery: (q: string) => void;
  setTypeFilter: (f: 'all' | 'image' | 'video') => void;
  setAudioSort: (sort: 'newest' | 'oldest') => void;
  createImageGeneration: (opts: {
    prompt: string;
    model: 'Standard' | 'Pro';
    shape: AspectShape;
    refsCount: number;
  }) => GenerationItem;
  createVideoGeneration: (opts: {
    prompt: string;
    shape: AspectShape;
    lengthSec: number;
    sound: boolean;
    hasStartFrame: boolean;
  }) => GenerationItem;
  createAudioGeneration: (opts: {
    kind: 'sfx' | 'music' | 'voiceover';
    prompt: string;
    durationSec?: number;
    videoSynced?: boolean;
    voice?: string;
    outputFormat?: string;
  }) => GenerationItem;
  removeGeneration: (id: string) => void;
}

export const useCreateStudioStore = create<CreateStudioState>((set) => ({
  navSection: 'visual',
  visualMode: 'image',
  searchQuery: '',
  typeFilter: 'all',
  audioSort: 'newest',
  creditsRemaining: 1200,
  generations: [],

  setNavSection: (navSection) => set({ navSection }),
  setVisualMode: (visualMode) => set({ visualMode }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setTypeFilter: (typeFilter) => set({ typeFilter }),
  setAudioSort: (audioSort) => set({ audioSort }),

  createImageGeneration: ({ prompt, model, shape, refsCount }) => {
    const item: GenerationItem = {
      id: createId('gen_img'),
      kind: 'image',
      prompt,
      createdAt: new Date().toISOString(),
      status: 'ready',
      creditsCost: 20,
      previewUrl: buildProceduralPosterDataUrl(prompt, shape, 'image'),
      metadata: { model, shape, refsCount },
    };
    set((s) => ({
      generations: [item, ...s.generations],
      creditsRemaining: Math.max(0, s.creditsRemaining - 20),
    }));
    return item;
  },

  createVideoGeneration: ({ prompt, shape, lengthSec, sound, hasStartFrame }) => {
    const item: GenerationItem = {
      id: createId('gen_vid'),
      kind: 'video',
      prompt,
      createdAt: new Date().toISOString(),
      status: 'ready',
      creditsCost: 140,
      previewUrl: buildProceduralPosterDataUrl(prompt, shape, 'video'),
      metadata: { shape, durationSec: lengthSec, sound, hasStartFrame },
    };
    set((s) => ({
      generations: [item, ...s.generations],
      creditsRemaining: Math.max(0, s.creditsRemaining - 140),
    }));
    return item;
  },

  createAudioGeneration: ({ kind, prompt, durationSec = 4, videoSynced = false, voice, outputFormat }) => {
    const cost = kind === 'sfx' ? 10 : kind === 'music' ? 100 : 15;
    const item: GenerationItem = {
      id: createId(`gen_${kind}`),
      kind,
      prompt,
      createdAt: new Date().toISOString(),
      status: 'ready',
      creditsCost: cost,
      previewUrl: buildSilentWavDataUrl(Math.min(4, durationSec)),
      metadata: {
        durationSec,
        videoSynced,
        voice,
        outputFormat: outputFormat ?? 'MP3 44.1 kHz (128kbps)',
      },
    };
    set((s) => ({
      generations: [item, ...s.generations],
      creditsRemaining: Math.max(0, s.creditsRemaining - cost),
    }));
    return item;
  },

  removeGeneration: (id) =>
    set((s) => ({ generations: s.generations.filter((g) => g.id !== id) })),
}));
