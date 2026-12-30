import { create } from 'zustand';

const STORAGE_KEY = 'raylight.editor-settings';

export interface PersistedEditorSettings {
  timeFormat: 'seconds' | 'frames';
  blockLabels: 'hidden' | 'shown';
  blockCurves: 'shown' | 'hover' | 'hidden';
  followPlayhead: 'follow' | 'stay-put';
  fieldLabels: 'shown' | 'hidden';
  jumpToLayerOnSelect: boolean;
  irisFrequency: 'off' | 'rarely' | 'sometimes' | 'often';
}

const DEFAULTS: PersistedEditorSettings = {
  timeFormat: 'seconds',
  blockLabels: 'hidden',
  blockCurves: 'shown',
  followPlayhead: 'follow',
  fieldLabels: 'shown',
  jumpToLayerOnSelect: false,
  irisFrequency: 'sometimes',
};

function loadSettings(): PersistedEditorSettings {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<PersistedEditorSettings>) };
  } catch {
    return DEFAULTS;
  }
}

export interface EditorSettingsState extends PersistedEditorSettings {
  irisStarterRemaining: number;
  updateSetting: <K extends keyof PersistedEditorSettings>(key: K, value: PersistedEditorSettings[K]) => void;
  decrementIrisAllowance: () => void;
}

export const useEditorSettingsStore = create<EditorSettingsState>((set, get) => ({
  ...loadSettings(),
  irisStarterRemaining: 50,

  updateSetting: (key, value) => {
    set({ [key]: value } as Partial<EditorSettingsState>);
    if (typeof window !== 'undefined') {
      try {
        const s = get();
        const persisted: PersistedEditorSettings = {
          timeFormat: s.timeFormat,
          blockLabels: s.blockLabels,
          blockCurves: s.blockCurves,
          followPlayhead: s.followPlayhead,
          fieldLabels: s.fieldLabels,
          jumpToLayerOnSelect: s.jumpToLayerOnSelect,
          irisFrequency: s.irisFrequency,
        };
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
      } catch {
        // Ignore quota errors
      }
    }
  },

  decrementIrisAllowance: () =>
    set((s) => ({ irisStarterRemaining: Math.max(0, s.irisStarterRemaining - 1) })),
}));
