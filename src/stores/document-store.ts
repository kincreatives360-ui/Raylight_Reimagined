import type { Draft } from 'immer';
import { create } from 'zustand';
import {
  abortHistoryTransaction,
  beginHistoryTransaction,
  commitHistoryTransaction,
  createHistoryState,
  mutateWithHistory,
  redoHistory,
  undoHistory,
  type HistoryState,
} from '@/lib/history';
import { createId, createProjectDocument } from '@/model/factories';
import { migrateProjectDocument } from '@/model/migrations';
import type { ProjectDocument, VersionSnapshot } from '@/model/project-document';

export interface DocumentStoreState {
  document: ProjectDocument;
  history: HistoryState;
  versions: VersionSnapshot[];
  previewVersionId: string | null;
  dirty: boolean;

  mutate: (label: string, recipe: (draft: Draft<ProjectDocument>) => void) => void;
  beginTransaction: (label: string) => void;
  commitTransaction: () => void;
  abortTransaction: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  loadDocument: (raw: unknown) => void;
  loadVersions: (versions: VersionSnapshot[]) => void;
  markSaved: () => void;
  createVersionSnapshot: (label: string, isAutosave?: boolean, authorName?: string) => VersionSnapshot;
  setPreviewVersionId: (versionId: string | null) => void;
  restoreVersionSnapshot: (versionId: string) => void;
  getEffectiveDocument: () => ProjectDocument;
}

export const useDocumentStore = create<DocumentStoreState>((set, get) => ({
  document: createProjectDocument('default-comp', 'Dark cinematic mobile app'),
  history: createHistoryState(100),
  versions: [],
  previewVersionId: null,
  dirty: false,

  mutate: (label, recipe) => {
    set((state) => {
      const { nextState, nextHistory } = mutateWithHistory(state.document, state.history, label, (draft) => {
        recipe(draft);
        draft.updatedAt = new Date().toISOString();
      });
      if (nextState === state.document) return state;
      return { document: nextState, history: nextHistory, dirty: true };
    });
  },

  beginTransaction: (label) => {
    set((state) => ({ history: beginHistoryTransaction(state.history, label) }));
  },

  commitTransaction: () => {
    set((state) => ({ history: commitHistoryTransaction(state.history) }));
  },

  abortTransaction: () => {
    set((state) => {
      const { nextState, nextHistory } = abortHistoryTransaction(state.document, state.history);
      return { document: nextState, history: nextHistory };
    });
  },

  undo: () => {
    set((state) => {
      const { nextState, nextHistory } = undoHistory(state.document, state.history);
      if (nextState === state.document) return state;
      return { document: nextState, history: nextHistory, dirty: true };
    });
  },

  redo: () => {
    set((state) => {
      const { nextState, nextHistory } = redoHistory(state.document, state.history);
      if (nextState === state.document) return state;
      return { document: nextState, history: nextHistory, dirty: true };
    });
  },

  canUndo: () => get().history.past.length > 0,
  canRedo: () => get().history.future.length > 0,

  loadDocument: (raw) => {
    const doc = migrateProjectDocument(raw);
    const prevId = get().document.id;
    set((state) => ({
      document: doc,
      history: createHistoryState(100),
      versions: doc.id === prevId ? state.versions : [],
      previewVersionId: null,
      dirty: false,
    }));
  },

  loadVersions: (versions) => {
    set({ versions: versions.slice(0, 50) });
  },

  markSaved: () => set({ dirty: false }),

  createVersionSnapshot: (label, isAutosave = false, authorName = 'You') => {
    const snapshot: VersionSnapshot = {
      id: createId('ver'),
      label,
      isAutosave,
      authorName,
      createdAt: new Date().toISOString(),
      document: structuredClone(get().document),
    };
    set((state) => ({ versions: [snapshot, ...state.versions].slice(0, 50) }));
    return snapshot;
  },

  setPreviewVersionId: (versionId) => set({ previewVersionId: versionId }),

  restoreVersionSnapshot: (versionId) => {
    const snap = get().versions.find((v) => v.id === versionId);
    if (!snap) return;
    get().mutate(`Restore version: ${snap.label}`, (draft) => {
      const restored = structuredClone(snap.document);
      draft.name = restored.name;
      draft.canvas = restored.canvas;
      draft.assets = restored.assets;
      draft.comments = restored.comments;
    });
    set({ previewVersionId: null });
  },

  getEffectiveDocument: () => {
    const { previewVersionId, versions, document } = get();
    if (!previewVersionId) return document;
    return versions.find((v) => v.id === previewVersionId)?.document ?? document;
  },
}));
