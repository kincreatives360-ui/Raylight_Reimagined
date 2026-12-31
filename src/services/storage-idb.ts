import { migrateProjectDocument } from '@/model/migrations';
import type { ProjectDocument, VersionSnapshot } from '@/model/project-document';

const DB_NAME = 'raylight-studio-db';
const DB_VERSION = 2;
const PROJECTS_STORE = 'projects';
const SNAPSHOTS_STORE = 'snapshots';
const ASSETS_STORE = 'assets';

let cachedDbPromise: Promise<IDBDatabase> | null = null;
const hydratedAssetUrls = new Map<string, string>();

function openDb(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDbPromise = null;
      reject(new Error('IndexedDB unavailable in this environment'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(SNAPSHOTS_STORE)) {
        const store = db.createObjectStore(SNAPSHOTS_STORE, { keyPath: 'id' });
        store.createIndex('projectId', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(ASSETS_STORE)) {
        db.createObjectStore(ASSETS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });
  return cachedDbPromise;
}

export function registerHydratedAssetUrl(assetId: string, url: string): void {
  const prev = hydratedAssetUrls.get(assetId);
  if (prev && prev !== url && prev.startsWith('blob:')) {
    URL.revokeObjectURL(prev);
  }
  hydratedAssetUrls.set(assetId, url);
}

export function revokeHydratedAssetUrls(): void {
  for (const url of hydratedAssetUrls.values()) {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
  hydratedAssetUrls.clear();
}

export async function saveAssetBlobToIDB(assetId: string, blob: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ASSETS_STORE, 'readwrite');
    tx.objectStore(ASSETS_STORE).put({ id: assetId, blob });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadAssetBlobFromIDB(assetId: string): Promise<Blob | null> {
  const db = await openDb();
  const row = await new Promise<{ id: string; blob?: Blob } | null>((resolve, reject) => {
    const tx = db.transaction(ASSETS_STORE, 'readonly');
    const req = tx.objectStore(ASSETS_STORE).get(assetId);
    req.onsuccess = () => resolve((req.result as { id: string; blob?: Blob } | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
  return row?.blob instanceof Blob ? row.blob : null;
}

/**
 * Re-hydrates dead `blob:` URLs in a loaded ProjectDocument from IndexedDB's `assets` store
 * so uploaded images, videos, 3D models, and audio clips survive page reloads.
 */
export async function hydrateDocumentAssets(doc: ProjectDocument): Promise<ProjectDocument> {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return doc;
  const entries = Object.values(doc.assets);
  if (entries.length === 0) return doc;

  await Promise.all(
    entries.map(async (asset) => {
      if (!asset.url || asset.url.startsWith('blob:')) {
        const existing = hydratedAssetUrls.get(asset.id);
        if (existing) {
          asset.url = existing;
          return;
        }
        try {
          const blob = await loadAssetBlobFromIDB(asset.id);
          if (blob) {
            const freshUrl = URL.createObjectURL(blob);
            hydratedAssetUrls.set(asset.id, freshUrl);
            asset.url = freshUrl;
          }
        } catch {
          // Ignore unavailable IndexedDB asset records
        }
      }
    }),
  );
  return doc;
}

export async function saveProjectToIDB(doc: ProjectDocument): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).put(doc);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadProjectFromIDB(projectId: string): Promise<ProjectDocument | null> {
  const db = await openDb();
  const raw = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    const req = tx.objectStore(PROJECTS_STORE).get(projectId);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
  if (!raw) return null;
  return hydrateDocumentAssets(migrateProjectDocument(raw));
}

export async function listProjectsFromIDB(): Promise<ProjectDocument[]> {
  const db = await openDb();
  const rawList = await new Promise<unknown[]>((resolve, reject) => {
    const tx = db.transaction(PROJECTS_STORE, 'readonly');
    const req = tx.objectStore(PROJECTS_STORE).getAll();
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error);
  });
  return rawList.map((item) => migrateProjectDocument(item));
}

export async function deleteProjectFromIDB(projectId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([PROJECTS_STORE, SNAPSHOTS_STORE], 'readwrite');
    tx.objectStore(PROJECTS_STORE).delete(projectId);
    const snapIdx = tx.objectStore(SNAPSHOTS_STORE).index('projectId');
    const cursorReq = snapIdx.openKeyCursor(IDBKeyRange.only(projectId));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) {
        tx.objectStore(SNAPSHOTS_STORE).delete(cursor.primaryKey);
        cursor.continue();
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

const MAX_SNAPSHOTS_PER_PROJECT = 50;

export async function saveSnapshotToIDB(projectId: string, snapshot: VersionSnapshot): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SNAPSHOTS_STORE, 'readwrite');
    const store = tx.objectStore(SNAPSHOTS_STORE);
    store.put({ ...snapshot, projectId });

    // Prune older snapshots beyond MAX_SNAPSHOTS_PER_PROJECT so IndexedDB stays bounded
    const idx = store.index('projectId');
    const req = idx.getAll(projectId);
    req.onsuccess = () => {
      const all = (req.result ?? []) as Array<{ id: string; createdAt?: string }>;
      if (all.length > MAX_SNAPSHOTS_PER_PROJECT) {
        all.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
        for (const stale of all.slice(MAX_SNAPSHOTS_PER_PROJECT)) {
          store.delete(stale.id);
        }
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadSnapshotsFromIDB(projectId: string): Promise<VersionSnapshot[]> {
  const db = await openDb();
  const rows = await new Promise<Array<VersionSnapshot & { projectId?: string }>>((resolve, reject) => {
    const tx = db.transaction(SNAPSHOTS_STORE, 'readonly');
    const idx = tx.objectStore(SNAPSHOTS_STORE).index('projectId');
    const req = idx.getAll(projectId);
    req.onsuccess = () => resolve((req.result ?? []) as Array<VersionSnapshot & { projectId?: string }>);
    req.onerror = () => reject(req.error);
  });
  const hydrated = await Promise.all(
    rows.map(async ({ projectId: _pid, ...snap }) => ({
      ...snap,
      document: await hydrateDocumentAssets(migrateProjectDocument(snap.document)),
    })),
  );
  return hydrated.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
