import { create } from 'zustand';

const STORAGE_KEY = 'raylight.media-library-view';

interface PersistedMediaView {
  viewMode: 'grid' | 'list';
  tileSize: 'sm' | 'md' | 'lg';
  showFileInfo: boolean;
  orderBy: 'newest' | 'oldest' | 'name';
}

const DEFAULTS: PersistedMediaView = {
  viewMode: 'grid',
  tileSize: 'md',
  showFileInfo: false,
  orderBy: 'newest',
};

function loadPrefs(): PersistedMediaView {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<PersistedMediaView>) };
  } catch {
    return DEFAULTS;
  }
}

function savePrefs(prefs: PersistedMediaView) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export interface MediaLibraryViewState extends PersistedMediaView {
  searchQuery: string;
  usageFilter: 'all' | 'used' | 'unused';

  setSearchQuery: (q: string) => void;
  setUsageFilter: (filter: 'all' | 'used' | 'unused') => void;
  setViewMode: (mode: 'grid' | 'list') => void;
  setTileSize: (size: 'sm' | 'md' | 'lg') => void;
  setShowFileInfo: (show: boolean) => void;
  setOrderBy: (order: 'newest' | 'oldest' | 'name') => void;
}

export const useMediaLibraryViewStore = create<MediaLibraryViewState>((set, get) => {
  const persist = () => {
    const s = get();
    savePrefs({
      viewMode: s.viewMode,
      tileSize: s.tileSize,
      showFileInfo: s.showFileInfo,
      orderBy: s.orderBy,
    });
  };

  return {
    ...loadPrefs(),
    searchQuery: '',
    usageFilter: 'all',

    setSearchQuery: (searchQuery) => set({ searchQuery }),
    setUsageFilter: (usageFilter) => set({ usageFilter }),
    setViewMode: (viewMode) => {
      set({ viewMode });
      persist();
    },
    setTileSize: (tileSize) => {
      set({ tileSize });
      persist();
    },
    setShowFileInfo: (showFileInfo) => {
      set({ showFileInfo });
      persist();
    },
    setOrderBy: (orderBy) => {
      set({ orderBy });
      persist();
    },
  };
});
