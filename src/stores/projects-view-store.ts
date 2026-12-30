import { create } from 'zustand';

export type PlatformArea = 'creative' | 'marketplace' | 'api';

const STORAGE_KEY = 'raylight.projects-view';

interface PersistedProjectsView {
  typeFilter: 'all' | 'motion' | 'still';
  ownerFilter: 'all' | 'owned' | 'shared';
  starredOnly: boolean;
  sortBy: 'last-edited' | 'newest' | 'name';
  viewMode: 'grid' | 'list';
}

const DEFAULTS: PersistedProjectsView = {
  typeFilter: 'all',
  ownerFilter: 'all',
  starredOnly: false,
  sortBy: 'last-edited',
  viewMode: 'grid',
};

function loadPrefs(): PersistedProjectsView {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<PersistedProjectsView>) };
  } catch {
    return DEFAULTS;
  }
}

function savePrefs(prefs: PersistedProjectsView) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota errors
  }
}

export interface ProjectsViewState extends PersistedProjectsView {
  area: PlatformArea;
  activeFolderId: string | null;

  setArea: (area: PlatformArea) => void;
  setActiveFolderId: (folderId: string | null) => void;
  setTypeFilter: (f: 'all' | 'motion' | 'still') => void;
  setOwnerFilter: (f: 'all' | 'owned' | 'shared') => void;
  setStarredOnly: (starred: boolean) => void;
  setSortBy: (sort: 'last-edited' | 'newest' | 'name') => void;
  setViewMode: (mode: 'grid' | 'list') => void;
}

export const useProjectsViewStore = create<ProjectsViewState>((set, get) => {
  const persist = () => {
    const s = get();
    savePrefs({
      typeFilter: s.typeFilter,
      ownerFilter: s.ownerFilter,
      starredOnly: s.starredOnly,
      sortBy: s.sortBy,
      viewMode: s.viewMode,
    });
  };

  return {
    ...loadPrefs(),
    area: 'creative',
    activeFolderId: null,

    setArea: (area) => set({ area }),
    setActiveFolderId: (activeFolderId) => set({ activeFolderId }),
    setTypeFilter: (typeFilter) => {
      set({ typeFilter });
      persist();
    },
    setOwnerFilter: (ownerFilter) => {
      set({ ownerFilter });
      persist();
    },
    setStarredOnly: (starredOnly) => {
      set({ starredOnly });
      persist();
    },
    setSortBy: (sortBy) => {
      set({ sortBy });
      persist();
    },
    setViewMode: (viewMode) => {
      set({ viewMode });
      persist();
    },
  };
});
