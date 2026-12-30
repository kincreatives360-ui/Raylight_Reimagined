import { create } from 'zustand';
import { createId } from '@/model/factories';

export type DashboardArea = 'creative' | 'marketplace' | 'api';
export type ProjectViewMode = 'grid' | 'list';
export type ProjectSortBy = 'last-edited' | 'newest' | 'name';

export interface WorkspaceEntry {
  id: string;
  name: string;
  plan: 'Free' | 'Pro' | 'Team';
  role: string;
  email: string;
}

export interface FolderEntry {
  id: string;
  name: string;
  workspaceId: string;
}

export interface ProjectMeta {
  starred: boolean;
  folderId: string | null;
  workspaceId: string;
  owner: string;
  kind: 'Motion' | 'Screen';
}

export interface ExportedVideoItem {
  id: string;
  title: string;
  projectId: string;
  codec: string;
  resolution: string;
  fps: number;
  durationSec: number;
  blobUrl: string | null;
  shareUrl: string;
  createdAt: string;
}

export interface PublishedTemplateItem {
  id: string;
  title: string;
  sourceProjectId: string;
  category: string;
  uses: number;
  createdAt: string;
}

export interface DashboardStoreState {
  area: DashboardArea;
  workspaces: WorkspaceEntry[];
  activeWorkspaceId: string;
  folders: FolderEntry[];
  activeFolderId: string | null; // null = All
  projectMetaById: Record<string, ProjectMeta>;
  discordDismissed: boolean;
  viewMode: ProjectViewMode;
  sortBy: ProjectSortBy;
  filterStarredOnly: boolean;
  filterType: 'all' | 'Motion' | 'Screen';
  filterOwner: 'all' | 'me';
  searchQuery: string;
  exportedVideos: ExportedVideoItem[];
  publishedTemplates: PublishedTemplateItem[];
  referralCode: string;
  referralClicks: number;
  creatorPoints: number;

  setArea: (area: DashboardArea) => void;
  setActiveWorkspace: (id: string) => void;
  addWorkspace: (name: string) => WorkspaceEntry;
  setActiveFolder: (id: string | null) => void;
  addFolder: (name: string) => FolderEntry;
  dismissDiscord: () => void;
  setViewMode: (mode: ProjectViewMode) => void;
  setSortBy: (sort: ProjectSortBy) => void;
  setFilterStarredOnly: (v: boolean) => void;
  setFilterType: (t: 'all' | 'Motion' | 'Screen') => void;
  setFilterOwner: (o: 'all' | 'me') => void;
  setSearchQuery: (q: string) => void;

  getProjectMeta: (projectId: string) => ProjectMeta;
  toggleStarProject: (projectId: string) => void;
  moveProjectToWorkspace: (projectId: string, workspaceId: string) => void;
  moveProjectToFolder: (projectId: string, folderId: string | null) => void;
  publishTemplate: (projectId: string, title: string) => PublishedTemplateItem;
  addExportedVideo: (video: Omit<ExportedVideoItem, 'id' | 'createdAt' | 'shareUrl'>) => ExportedVideoItem;
}

const DEFAULT_WORKSPACE: WorkspaceEntry = {
  id: 'ws-personal',
  name: 'Personal Workspace',
  plan: 'Free',
  role: 'Workspace Owner',
  email: 'creator@raylight.app',
};

export const useDashboardStore = create<DashboardStoreState>((set, get) => ({
  area: 'creative',
  workspaces: [DEFAULT_WORKSPACE],
  activeWorkspaceId: DEFAULT_WORKSPACE.id,
  folders: [
    { id: 'fld-launch', name: 'Product Launches', workspaceId: DEFAULT_WORKSPACE.id },
    { id: 'fld-socials', name: 'Social Clips', workspaceId: DEFAULT_WORKSPACE.id },
  ],
  activeFolderId: null,
  projectMetaById: {},
  discordDismissed: false,
  viewMode: 'grid',
  sortBy: 'last-edited',
  filterStarredOnly: false,
  filterType: 'all',
  filterOwner: 'all',
  searchQuery: '',
  exportedVideos: [
    {
      id: 'vid-sample-1',
      title: 'Raylight Launch Reel (1080p)',
      projectId: 'default-comp',
      codec: 'Standard MP4',
      resolution: '1920×1080',
      fps: 30,
      durationSec: 12.5,
      blobUrl: null,
      shareUrl: 'https://www.raylight.app/v/launch-reel-demo',
      createdAt: new Date(Date.now() - 3600_000 * 5).toISOString(),
    },
  ],
  publishedTemplates: [
    {
      id: 'tpl-sample-1',
      title: 'SaaS Hero 3D MacBook Reveal',
      sourceProjectId: 'default-comp',
      category: 'Product Demo',
      uses: 42,
      createdAt: new Date(Date.now() - 86400_000 * 2).toISOString(),
    },
  ],
  referralCode: 'RAY-STUDIO-2026',
  referralClicks: 18,
  creatorPoints: 1250,

  setArea: (area) => set({ area }),
  setActiveWorkspace: (activeWorkspaceId) => set({ activeWorkspaceId, activeFolderId: null }),
  addWorkspace: (name) => {
    const entry: WorkspaceEntry = {
      id: createId('ws'),
      name: name.trim() || 'New Workspace',
      plan: 'Free',
      role: 'Workspace Owner',
      email: 'creator@raylight.app',
    };
    set((s) => ({
      workspaces: [...s.workspaces, entry],
      activeWorkspaceId: entry.id,
      activeFolderId: null,
    }));
    return entry;
  },

  setActiveFolder: (activeFolderId) => set({ activeFolderId }),
  addFolder: (name) => {
    const entry: FolderEntry = {
      id: createId('fld'),
      name: name.trim() || 'Untitled Folder',
      workspaceId: get().activeWorkspaceId,
    };
    set((s) => ({ folders: [...s.folders, entry], activeFolderId: entry.id }));
    return entry;
  },

  dismissDiscord: () => set({ discordDismissed: true }),
  setViewMode: (viewMode) => set({ viewMode }),
  setSortBy: (sortBy) => set({ sortBy }),
  setFilterStarredOnly: (filterStarredOnly) => set({ filterStarredOnly }),
  setFilterType: (filterType) => set({ filterType }),
  setFilterOwner: (filterOwner) => set({ filterOwner }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),

  getProjectMeta: (projectId) =>
    get().projectMetaById[projectId] ?? {
      starred: false,
      folderId: null,
      workspaceId: get().activeWorkspaceId,
      owner: 'me',
      kind: 'Motion',
    },

  toggleStarProject: (projectId) =>
    set((s) => {
      const cur = s.projectMetaById[projectId] ?? {
        starred: false,
        folderId: null,
        workspaceId: s.activeWorkspaceId,
        owner: 'me',
        kind: 'Motion' as const,
      };
      return {
        projectMetaById: {
          ...s.projectMetaById,
          [projectId]: { ...cur, starred: !cur.starred },
        },
      };
    }),

  moveProjectToWorkspace: (projectId, workspaceId) =>
    set((s) => {
      const cur = s.projectMetaById[projectId] ?? {
        starred: false,
        folderId: null,
        workspaceId: s.activeWorkspaceId,
        owner: 'me',
        kind: 'Motion' as const,
      };
      return {
        projectMetaById: {
          ...s.projectMetaById,
          [projectId]: { ...cur, workspaceId, folderId: null },
        },
      };
    }),

  moveProjectToFolder: (projectId, folderId) =>
    set((s) => {
      const cur = s.projectMetaById[projectId] ?? {
        starred: false,
        folderId: null,
        workspaceId: s.activeWorkspaceId,
        owner: 'me',
        kind: 'Motion' as const,
      };
      return {
        projectMetaById: {
          ...s.projectMetaById,
          [projectId]: { ...cur, folderId },
        },
      };
    }),

  publishTemplate: (projectId, title) => {
    const item: PublishedTemplateItem = {
      id: createId('tpl'),
      title,
      sourceProjectId: projectId,
      category: 'Motion',
      uses: 0,
      createdAt: new Date().toISOString(),
    };
    set((s) => ({
      publishedTemplates: [item, ...s.publishedTemplates],
      creatorPoints: s.creatorPoints + 50,
    }));
    return item;
  },

  addExportedVideo: (video) => {
    const id = createId('vid');
    const item: ExportedVideoItem = {
      ...video,
      id,
      shareUrl: `${typeof window !== 'undefined' ? window.location.origin : 'https://www.raylight.app'}/videos?v=${id}`,
      createdAt: new Date().toISOString(),
    };
    set((s) => ({
      exportedVideos: [item, ...s.exportedVideos],
      creatorPoints: s.creatorPoints + 10,
    }));
    return item;
  },
}));
