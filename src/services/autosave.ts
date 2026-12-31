import { saveProjectToIDB, saveSnapshotToIDB } from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';

const AUTOSAVE_DEBOUNCE_MS = 1500;
const SNAPSHOT_INTERVAL_MS = 60_000;

/**
 * Subscribes to DocumentStore mutations and debounces local IndexedDB persistence +
 * periodic autosave snapshots for Version History.
 * - Guards `markSaved()` against concurrent edits arriving during async IndexedDB writes.
 * - Flushes pending changes on `pagehide` and when the tab becomes hidden.
 */
export function startAutosaveService(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastSnapshotMs = 0;
  let inFlight = false;
  let rerunAfterFlight = false;

  const flushSave = async () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (inFlight) {
      rerunAfterFlight = true;
      return;
    }
    const stateBefore = useDocumentStore.getState();
    if (!stateBefore.dirty) return;
    const docToSave = stateBefore.document;

    inFlight = true;
    try {
      await saveProjectToIDB(docToSave);
      // Only clear `dirty` if no newer mutation occurred while the write was in flight
      if (useDocumentStore.getState().document === docToSave) {
        useDocumentStore.getState().markSaved();
      }

      const now = Date.now();
      if (now - lastSnapshotMs >= SNAPSHOT_INTERVAL_MS) {
        lastSnapshotMs = now;
        const snap = useDocumentStore.getState().createVersionSnapshot('Autosave', true);
        await saveSnapshotToIDB(docToSave.id, snap);
      }
    } catch {
      // IndexedDB may be unavailable in restricted contexts
    } finally {
      inFlight = false;
      if (rerunAfterFlight) {
        rerunAfterFlight = false;
        if (useDocumentStore.getState().dirty) {
          void flushSave();
        }
      }
    }
  };

  const unsubscribe = useDocumentStore.subscribe((state, prev) => {
    if (!state.dirty || state.document === prev.document) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void flushSave();
    }, AUTOSAVE_DEBOUNCE_MS);
  });

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      void flushSave();
    }
  };
  const handlePageHide = () => {
    void flushSave();
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', handlePageHide);
  }

  return () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (useDocumentStore.getState().dirty) {
      void flushSave();
    }
    unsubscribe();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', handlePageHide);
    }
  };
}
