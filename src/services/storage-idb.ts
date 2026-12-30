import { migrateProjectDocument } from '@/model/migrations';
import type { ProjectDocument, VersionSnapshot } from '@/model/project-document';

const DB_NAME = 'raylight-studio-db';
const DB_VERSION = 1;
const PROJECTS_STORE = 'projects';
const SNAPSHOTS_STORE = 'snapshots';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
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
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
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
  return raw ? migrateProjectDocument(raw) : null;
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
    const tx = db.transaction(PROJECTS_STORE, 'readwrite');
    tx.objectStore(PROJECTS_STORE).delete(projectId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveSnapshotToIDB(projectId: string, snapshot: VersionSnapshot): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SNAPSHOTS_STORE, 'readwrite');
    tx.objectStore(SNAPSHOTS_STORE).put({ ...snapshot, projectId });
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
  return rows
    .map(({ projectId: _pid, ...snap }) => ({
      ...snap,
      document: migrateProjectDocument(snap.document),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
