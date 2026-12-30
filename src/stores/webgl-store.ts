import { create } from 'zustand';

export type PreviewResolution = 'full' | 'half' | 'quarter';
export type RendererEngine = 'current' | 'new-engine';
export type ToolbarPosition = 'bottom' | 'left';

const STORAGE_KEY = 'raylight.webgl-prefs';

interface PersistedWebGLPrefs {
  rendererEngine: RendererEngine;
  previewResolution: PreviewResolution;
  toolbarPosition: ToolbarPosition;
  showRulers: boolean;
  showPixelGrid: boolean;
  snapToPixelGrid: boolean;
  showLayoutGuides: boolean;
  showSafeZones: boolean;
}

const DEFAULT_PREFS: PersistedWebGLPrefs = {
  rendererEngine: 'current',
  previewResolution: 'full',
  toolbarPosition: 'bottom',
  showRulers: false,
  showPixelGrid: true,
  snapToPixelGrid: false,
  showLayoutGuides: false,
  showSafeZones: false,
};

function loadPrefs(): PersistedWebGLPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<PersistedWebGLPrefs>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

function savePrefs(prefs: PersistedWebGLPrefs) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export interface WebGLStoreState extends PersistedWebGLPrefs {
  webglAvailable: boolean;
  contextLost: boolean;

  setWebGLAvailable: (available: boolean) => void;
  setContextLost: (lost: boolean) => void;
  setRendererEngine: (engine: RendererEngine) => void;
  setPreviewResolution: (res: PreviewResolution) => void;
  setToolbarPosition: (pos: ToolbarPosition) => void;
  toggleFlag: (flag: keyof Pick<PersistedWebGLPrefs, 'showRulers' | 'showPixelGrid' | 'snapToPixelGrid' | 'showLayoutGuides' | 'showSafeZones'>) => void;
}

export const useWebGLStore = create<WebGLStoreState>((set, get) => {
  const persistCurrent = () => {
    const s = get();
    savePrefs({
      rendererEngine: s.rendererEngine,
      previewResolution: s.previewResolution,
      toolbarPosition: s.toolbarPosition,
      showRulers: s.showRulers,
      showPixelGrid: s.showPixelGrid,
      snapToPixelGrid: s.snapToPixelGrid,
      showLayoutGuides: s.showLayoutGuides,
      showSafeZones: s.showSafeZones,
    });
  };

  return {
    ...loadPrefs(),
    webglAvailable: true,
    contextLost: false,

    setWebGLAvailable: (webglAvailable) => set({ webglAvailable }),
    setContextLost: (contextLost) => set({ contextLost }),

    setRendererEngine: (rendererEngine) => {
      set({ rendererEngine });
      persistCurrent();
    },

    setPreviewResolution: (previewResolution) => {
      set({ previewResolution });
      persistCurrent();
    },

    setToolbarPosition: (toolbarPosition) => {
      set({ toolbarPosition });
      persistCurrent();
    },

    toggleFlag: (flag) => {
      set((state) => ({ [flag]: !state[flag] }));
      persistCurrent();
    },
  };
});
