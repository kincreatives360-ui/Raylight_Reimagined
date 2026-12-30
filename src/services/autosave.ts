import { saveProjectToIDB, saveSnapshotToIDB } from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';

const AUTOSAVE_DEBOUNCE_MS = 1500;
const SNAPSHOT_INTERVAL_MS = 60_000;

/**
 * Subscribes to DocumentStore mutations and debounces local IndexedDB persistence +
 * periodic autosave snapshots for Version History.
 */
export function startAutosaveService(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastSnapshotMs = 0;

  const unsubscribe = useDocumentStore.subscribe((state, prev) => {
    if (!state.dirty || state.document === prev.document) return;
    if (timer) clearTimeout(timer);

    timer = setTimeout(async () => {
      const current = useDocumentStore.getState();
      try {
        await saveProjectToIDB(current.document);
        current.markSaved();

        const now = Date.now();
        if (now - lastSnapshotMs >= SNAPSHOT_INTERVAL_MS) {
          lastSnapshotMs = now;
          const snap = current.createVersionSnapshot('Autosave', true);
          await saveSnapshotToIDB(current.document.id, snap);
        }
      } catch {
        // IndexedDB may be unavailable in restricted contexts
      }
    }, AUTOSAVE_DEBOUNCE_MS);
  });

  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
}
