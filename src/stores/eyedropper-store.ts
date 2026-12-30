import { create } from 'zustand';

export interface EyedropperState {
  active: boolean;
  hoveredHex: string | null;
  onPick: ((hex: string) => void) | null;

  startSampling: (onPick: (hex: string) => void) => void;
  setHoveredHex: (hex: string | null) => void;
  commitSample: (hex: string) => void;
  cancelSampling: () => void;
}

export const useEyedropperStore = create<EyedropperState>((set, get) => ({
  active: false,
  hoveredHex: null,
  onPick: null,

  startSampling: (onPick) => set({ active: true, onPick, hoveredHex: null }),
  setHoveredHex: (hoveredHex) => set({ hoveredHex }),
  commitSample: (hex) => {
    const cb = get().onPick;
    set({ active: false, hoveredHex: null, onPick: null });
    cb?.(hex);
  },
  cancelSampling: () => set({ active: false, hoveredHex: null, onPick: null }),
}));
