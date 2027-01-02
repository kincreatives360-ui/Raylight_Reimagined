import { create } from 'zustand';
import type { EyedropperSampleSize } from '@/engine/paint/sample-color';

export interface EyedropperState {
  active: boolean;
  hoveredHex: string | null;
  sampleSize: EyedropperSampleSize;
  onPick: ((hex: string) => void) | null;

  startSampling: (onPick: (hex: string) => void) => void;
  setHoveredHex: (hex: string | null) => void;
  setSampleSize: (sampleSize: EyedropperSampleSize) => void;
  commitSample: (hex: string) => void;
  cancelSampling: () => void;
}

export const useEyedropperStore = create<EyedropperState>((set, get) => ({
  active: false,
  hoveredHex: null,
  sampleSize: 1,
  onPick: null,

  startSampling: (onPick) => set({ active: true, onPick, hoveredHex: null }),
  setHoveredHex: (hoveredHex) => set({ hoveredHex }),
  setSampleSize: (sampleSize) => set({ sampleSize }),
  commitSample: (hex) => {
    const cb = get().onPick;
    set({ active: false, hoveredHex: null, onPick: null });
    cb?.(hex);
  },
  cancelSampling: () => set({ active: false, hoveredHex: null, onPick: null }),
}));
