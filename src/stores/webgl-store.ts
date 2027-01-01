import { create } from 'zustand';
import type { GpuDeviceClass, GpuTierName } from '@/engine/webgl/gpu-tier';
import type { WebGLHardwareClass } from '@/engine/webgl/webgl-probe';

export type PreviewResolution = 'auto' | 'full' | 'half' | 'quarter';
export type RendererEngine = 'current' | 'new-engine';
export type ActiveGraphicsBackend = 'webgl2' | 'webgpu';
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
  layoutGridSize: number;
  showSafeZones: boolean;
}

const DEFAULT_PREFS: PersistedWebGLPrefs = {
  rendererEngine: 'current',
  previewResolution: 'auto',
  toolbarPosition: 'bottom',
  showRulers: false,
  showPixelGrid: true,
  snapToPixelGrid: false,
  showLayoutGuides: false,
  layoutGridSize: 10,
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
  activeBackend: ActiveGraphicsBackend;
  webglHardwareClass: WebGLHardwareClass | null;
  gpuTier: GpuTierName | null;
  gpuDeviceClass: GpuDeviceClass | null;

  setWebGLAvailable: (available: boolean) => void;
  setContextLost: (lost: boolean) => void;
  setActiveBackend: (backend: ActiveGraphicsBackend) => void;
  setWebGLHardwareClass: (cls: WebGLHardwareClass) => void;
  setGpuProfile: (tier: GpuTierName, deviceClass: GpuDeviceClass) => void;
  setRendererEngine: (engine: RendererEngine) => void;
  setPreviewResolution: (res: PreviewResolution) => void;
  setToolbarPosition: (pos: ToolbarPosition) => void;
  setLayoutGridSize: (size: number) => void;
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
      layoutGridSize: s.layoutGridSize,
      showSafeZones: s.showSafeZones,
    });
  };

  return {
    ...loadPrefs(),
    webglAvailable: true,
    contextLost: false,
    activeBackend: 'webgl2',
    webglHardwareClass: null,
    gpuTier: null,
    gpuDeviceClass: null,

    setWebGLAvailable: (webglAvailable) => set({ webglAvailable }),
    setContextLost: (contextLost) => set({ contextLost }),
    setActiveBackend: (activeBackend) => set({ activeBackend }),
    setWebGLHardwareClass: (webglHardwareClass) => set({ webglHardwareClass }),
    setGpuProfile: (gpuTier, gpuDeviceClass) => set({ gpuTier, gpuDeviceClass }),

    setRendererEngine: (rendererEngine) => {
      set({ rendererEngine });
      persistCurrent();
    },

    setLayoutGridSize: (size) => {
      set({ layoutGridSize: Math.max(2, Math.min(200, Math.round(size))) });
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
