import { coerceProjectDocument } from '@/model/coerce';
import { CURRENT_SCHEMA_VERSION, type ProjectDocument } from '@/model/project-document';

type MigrationFn = (doc: Record<string, unknown>) => Record<string, unknown>;

const MIGRATIONS: Record<number, MigrationFn> = {
  // v1 -> v2: ensure every shot has a RoomActor & lights array, and comments array exists at root
  1: (raw) => {
    const next = structuredClone(raw);
    const canvas = next.canvas as { comps?: Array<{ shots?: Array<Record<string, unknown>> }> } | undefined;
    if (canvas?.comps) {
      for (const comp of canvas.comps) {
        if (!Array.isArray(comp.shots)) continue;
        for (const shot of comp.shots) {
          if (!shot.room) {
            shot.room = { enabled: true, ambience: 100, environment: 'Studio' };
          }
          if (!Array.isArray(shot.lights)) {
            shot.lights = [];
          }
        }
      }
    }
    if (!Array.isArray(next.comments)) {
      next.comments = [];
    }
    next.schemaVersion = 2;
    return next;
  },
};

/**
 * Migrates any older persisted ProjectDocument forward to CURRENT_SCHEMA_VERSION, then coerces.
 * Mirrors Raylight's observed `document-format-migration` module.
 */
export function migrateProjectDocument(raw: unknown): ProjectDocument {
  if (!raw || typeof raw !== 'object') {
    return coerceProjectDocument(raw);
  }
  let working = structuredClone(raw) as Record<string, unknown>;
  let version = typeof working.schemaVersion === 'number' ? working.schemaVersion : 1;

  while (version < CURRENT_SCHEMA_VERSION) {
    const fn = MIGRATIONS[version];
    if (!fn) break;
    working = fn(working);
    version += 1;
  }

  return coerceProjectDocument(working);
}
