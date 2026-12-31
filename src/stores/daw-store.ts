import { create } from 'zustand';
import { dawAudioEngine, snapTimeToGrid, type SnapDivision } from '@/engine/audio/DawAudioEngine';
import { createId } from '@/model/factories';
import { loadAssetBlobFromIDB, registerHydratedAssetUrl } from '@/services/storage-idb';

export type DawTool = 'select' | 'draw' | 'slice' | 'delete' | 'mute';
export type DawEffectType = 'EQ' | 'Compressor' | 'Reverb' | 'Gain';

export interface DawAudioClip {
  id: string;
  name: string;
  startSec: number;
  durationSec: number;
  muted: boolean;
  color: string;
  url?: string;
  offsetSec?: number;
  assetId?: string;
}

export interface DawTrack {
  id: string;
  name: string;
  volumeDb: number;
  muted: boolean;
  solo: boolean;
  clips: DawAudioClip[];
}

export interface DawEffectNode {
  id: string;
  type: DawEffectType;
  enabled: boolean;
  param1: number; // EQ freq / Comp thresh / Reverb mix / Gain dB
  param2: number; // EQ gain / Comp ratio / Reverb decay
}

export interface DawState {
  tool: DawTool;
  bpm: number;
  snapEnabled: boolean;
  snapDivision: SnapDivision;
  metronomeEnabled: boolean;
  laneHeight: number;
  masterVolumeDb: number;
  showMonitor: boolean;
  monitorMinimized: boolean;
  selectedTrackId: string;
  tracks: DawTrack[];
  effects: DawEffectNode[];
  persistForProject: (projectId: string) => void;

  setTool: (tool: DawTool) => void;
  setBpm: (bpm: number) => void;
  toggleSnap: () => void;
  setSnapDivision: (div: SnapDivision) => void;
  toggleMetronome: () => void;
  adjustLaneHeight: (delta: number) => void;
  setMasterVolumeDb: (db: number) => void;
  setShowMonitor: (show: boolean) => void;
  setMonitorMinimized: (min: boolean) => void;
  selectTrack: (trackId: string) => void;

  addTrack: (name?: string) => void;
  setTrackVolumeDb: (trackId: string, db: number) => void;
  toggleTrackMute: (trackId: string) => void;
  toggleTrackSolo: (trackId: string) => void;

  addClip: (trackId: string, clip: Omit<DawAudioClip, 'id'>) => DawAudioClip;
  moveClip: (trackId: string, clipId: string, nextStartSec: number) => void;
  sliceClipAtTime: (trackId: string, clipId: string, splitTimeSec: number) => boolean;
  toggleClipMute: (trackId: string, clipId: string) => void;
  deleteClip: (trackId: string, clipId: string) => void;

  addEffect: (type: DawEffectType) => void;
  toggleEffect: (effectId: string) => void;
  updateEffectParams: (effectId: string, p1: number, p2: number) => void;
  removeEffect: (effectId: string) => void;
}

const INITIAL_TRACKS: DawTrack[] = [
  {
    id: 'trk_sfx',
    name: 'SFX 1',
    volumeDb: 0,
    muted: false,
    solo: false,
    clips: [],
  },
  {
    id: 'trk_music',
    name: 'Music',
    volumeDb: -3,
    muted: false,
    solo: false,
    clips: [],
  },
  {
    id: 'trk_vo',
    name: 'Voiceover',
    volumeDb: 0,
    muted: false,
    solo: false,
    clips: [],
  },
];

const INITIAL_EFFECTS: DawEffectNode[] = [
  { id: 'afx_eq', type: 'EQ', enabled: true, param1: 1200, param2: 2 },
  { id: 'afx_comp', type: 'Compressor', enabled: true, param1: -18, param2: 4 },
];

export const useDawStore = create<DawState>((set, get) => ({
  tool: 'select',
  bpm: 128,
  snapEnabled: true,
  snapDivision: '1/4',
  metronomeEnabled: false,
  laneHeight: 52,
  masterVolumeDb: 0,
  showMonitor: true,
  monitorMinimized: false,
  selectedTrackId: 'trk_sfx',
  tracks: INITIAL_TRACKS,
  effects: INITIAL_EFFECTS,
  persistForProject: (projectId) => {
    activeProjectId = projectId;
    try {
      const raw = localStorage.getItem(`${DAW_STORAGE_PREFIX}${projectId}`);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Pick<DawState, 'bpm' | 'tracks' | 'effects' | 'masterVolumeDb'>>;
        const tracks = Array.isArray(saved.tracks) ? saved.tracks : INITIAL_TRACKS;
        const effects = Array.isArray(saved.effects) ? saved.effects : INITIAL_EFFECTS;
        const masterVolumeDb = typeof saved.masterVolumeDb === 'number' ? saved.masterVolumeDb : 0;
        set({
          bpm: typeof saved.bpm === 'number' ? saved.bpm : 128,
          tracks,
          effects,
          masterVolumeDb,
          selectedTrackId: tracks[0]?.id ?? 'trk_sfx',
        });
        dawAudioEngine.setMasterVolumeDb(masterVolumeDb);
        for (const type of ['EQ', 'Compressor', 'Reverb', 'Gain'] as const) syncEffectTypeToEngine(effects, type);
        void Promise.all(tracks.flatMap((track) => track.clips.map(async (clip) => {
          if (!clip.assetId) return;
          const blob = await loadAssetBlobFromIDB(clip.assetId).catch(() => null);
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          registerHydratedAssetUrl(clip.assetId, url);
          if (activeProjectId !== projectId) return;
          set((state) => ({
            tracks: state.tracks.map((currentTrack) => currentTrack.id !== track.id ? currentTrack : {
              ...currentTrack,
              clips: currentTrack.clips.map((currentClip) => currentClip.id === clip.id ? { ...currentClip, url } : currentClip),
            }),
          }));
        })));
      } else {
        set({ tracks: INITIAL_TRACKS, effects: INITIAL_EFFECTS, bpm: 128, masterVolumeDb: 0, selectedTrackId: 'trk_sfx' });
      }
    } catch {
      set({ tracks: INITIAL_TRACKS, effects: INITIAL_EFFECTS, bpm: 128, masterVolumeDb: 0, selectedTrackId: 'trk_sfx' });
    }
  },

  setTool: (tool) => set({ tool }),
  setBpm: (bpm) => set({ bpm: Math.max(40, Math.min(240, Math.round(bpm))) }),
  toggleSnap: () => set((s) => ({ snapEnabled: !s.snapEnabled })),
  setSnapDivision: (snapDivision) => set({ snapDivision }),
  toggleMetronome: () => set((s) => ({ metronomeEnabled: !s.metronomeEnabled })),
  adjustLaneHeight: (delta) =>
    set((s) => ({ laneHeight: Math.max(36, Math.min(96, s.laneHeight + delta)) })),

  setMasterVolumeDb: (db) => {
    const clamped = Math.max(-60, Math.min(6, Math.round(db * 10) / 10));
    dawAudioEngine.setMasterVolumeDb(clamped);
    set({ masterVolumeDb: clamped });
  },

  setShowMonitor: (showMonitor) => set({ showMonitor }),
  setMonitorMinimized: (monitorMinimized) => set({ monitorMinimized }),
  selectTrack: (selectedTrackId) => set({ selectedTrackId }),

  addTrack: (name) =>
    set((s) => {
      const id = createId('trk');
      return {
        tracks: [
          ...s.tracks,
          { id, name: name ?? `Track ${s.tracks.length + 1}`, volumeDb: 0, muted: false, solo: false, clips: [] },
        ],
        selectedTrackId: id,
      };
    }),

  setTrackVolumeDb: (trackId, db) =>
    set((s) => ({
      tracks: s.tracks.map((t) =>
        t.id === trackId ? { ...t, volumeDb: Math.max(-60, Math.min(6, Math.round(db * 10) / 10)) } : t,
      ),
    })),

  toggleTrackMute: (trackId) =>
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === trackId ? { ...t, muted: !t.muted } : t)),
    })),

  toggleTrackSolo: (trackId) =>
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === trackId ? { ...t, solo: !t.solo } : t)),
    })),

  addClip: (trackId, clipInput) => {
    const { snapEnabled, bpm, snapDivision } = get();
    const startSec = snapEnabled
      ? snapTimeToGrid(clipInput.startSec, bpm, snapDivision)
      : Math.max(0, clipInput.startSec);
    const clip: DawAudioClip = { ...clipInput, id: createId('clip'), startSec };
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === trackId ? { ...t, clips: [...t.clips, clip] } : t)),
    }));
    return clip;
  },

  moveClip: (trackId, clipId, nextStartSec) => {
    const { snapEnabled, bpm, snapDivision } = get();
    const snapped = snapEnabled ? snapTimeToGrid(nextStartSec, bpm, snapDivision) : Math.max(0, nextStartSec);
    set((s) => ({
      tracks: s.tracks.map((t) =>
        t.id === trackId
          ? { ...t, clips: t.clips.map((c) => (c.id === clipId ? { ...c, startSec: snapped } : c)) }
          : t,
      ),
    }));
  },

  sliceClipAtTime: (trackId, clipId, splitTimeSec) => {
    const { snapEnabled, bpm, snapDivision, tracks } = get();
    const splitT = snapEnabled ? snapTimeToGrid(splitTimeSec, bpm, snapDivision) : splitTimeSec;
    const track = tracks.find((t) => t.id === trackId);
    const clip = track?.clips.find((c) => c.id === clipId);
    if (!clip) return false;
    if (splitT <= clip.startSec + 0.05 || splitT >= clip.startSec + clip.durationSec - 0.05) {
      return false;
    }
    const leftDur = splitT - clip.startSec;
    const rightDur = clip.startSec + clip.durationSec - splitT;
    const rightClip: DawAudioClip = {
      ...clip,
      id: createId('clip'),
      startSec: splitT,
      durationSec: rightDur,
      offsetSec: (clip.offsetSec ?? 0) + leftDur,
    };
    set((s) => ({
      tracks: s.tracks.map((t) =>
        t.id === trackId
          ? {
              ...t,
              clips: t.clips.flatMap((c) =>
                c.id === clipId ? [{ ...c, durationSec: leftDur }, rightClip] : [c],
              ),
            }
          : t,
      ),
    }));
    return true;
  },

  toggleClipMute: (trackId, clipId) =>
    set((s) => ({
      tracks: s.tracks.map((t) =>
        t.id === trackId
          ? { ...t, clips: t.clips.map((c) => (c.id === clipId ? { ...c, muted: !c.muted } : c)) }
          : t,
      ),
    })),

  deleteClip: (trackId, clipId) =>
    set((s) => ({
      tracks: s.tracks.map((t) =>
        t.id === trackId ? { ...t, clips: t.clips.filter((c) => c.id !== clipId) } : t,
      ),
    })),

  addEffect: (type) =>
    set((s) => {
      const defaults: Record<DawEffectType, [number, number]> = {
        EQ: [1200, 3],
        Compressor: [-18, 4],
        Reverb: [25, 1.4],
        Gain: [0, 0],
      };
      const [param1, param2] = defaults[type];
      return {
        effects: [...s.effects, { id: createId('afx'), type, enabled: true, param1, param2 }],
      };
    }),

  toggleEffect: (effectId) =>
    set((s) => {
      const effects = s.effects.map((e) => (e.id === effectId ? { ...e, enabled: !e.enabled } : e));
      const target = effects.find((e) => e.id === effectId);
      if (target) syncEffectTypeToEngine(effects, target.type);
      return { effects };
    }),

  updateEffectParams: (effectId, param1, param2) =>
    set((s) => {
      const effects = s.effects.map((e) => (e.id === effectId ? { ...e, param1, param2 } : e));
      const target = effects.find((e) => e.id === effectId);
      if (target) syncEffectTypeToEngine(effects, target.type);
      return { effects };
    }),

  removeEffect: (effectId) =>
    set((s) => {
      const removed = s.effects.find((e) => e.id === effectId);
      const effects = s.effects.filter((e) => e.id !== effectId);
      if (removed) syncEffectTypeToEngine(effects, removed.type);
      return { effects };
    }),
}));

const DAW_STORAGE_PREFIX = 'raylight.daw.';
let activeProjectId: string | null = null;

function syncEffectTypeToEngine(effects: DawEffectNode[], type: DawEffectType): void {
  const active = effects.find((effect) => effect.type === type && effect.enabled);
  if (type === 'EQ') dawAudioEngine.setEqParams(active?.param1 ?? 1200, active?.param2 ?? 0, Boolean(active));
  if (type === 'Compressor') dawAudioEngine.setCompressorParams(active?.param1 ?? -18, active?.param2 ?? 4, Boolean(active));
  if (type === 'Reverb') dawAudioEngine.setReverbMix(active?.param1 ?? 0, Boolean(active));
  if (type === 'Gain') dawAudioEngine.setInsertGainDb(active?.param1 ?? 0, Boolean(active));
}

useDawStore.subscribe((state, previous) => {
  if (!activeProjectId || (state.tracks === previous.tracks && state.effects === previous.effects && state.bpm === previous.bpm && state.masterVolumeDb === previous.masterVolumeDb)) return;
  try {
    localStorage.setItem(`${DAW_STORAGE_PREFIX}${activeProjectId}`, JSON.stringify({
      bpm: state.bpm,
      tracks: state.tracks,
      effects: state.effects,
      masterVolumeDb: state.masterVolumeDb,
    }));
  } catch {
    // Keep DAW editing available when local storage is unavailable or full.
  }
});
