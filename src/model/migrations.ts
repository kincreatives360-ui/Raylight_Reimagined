import { normalizeLegacyVectorPoints } from '@/engine/vector/normalize-vector-geometry';
import { coerceProjectDocument } from '@/model/coerce';
import { CURRENT_SCHEMA_VERSION, type ProjectDocument } from '@/model/project-document';

type MigrationFn = (doc: Record<string, unknown>) => Record<string, unknown>;

function migrateLayersToV3(layers: unknown): void {
  if (!Array.isArray(layers)) return;
  for (const item of layers) {
    if (!item || typeof item !== 'object') continue;
    const layer = item as Record<string, unknown>;
    if (
      !layer.vectorGeometry &&
      Array.isArray(layer.vectorPoints) &&
      layer.vectorPoints.length >= 2
    ) {
      const idPrefix = typeof layer.id === 'string' && layer.id.length > 0 ? layer.id : 'vp';
      const closed = typeof layer.vectorClosed === 'boolean' ? layer.vectorClosed : true;
      layer.vectorGeometry = normalizeLegacyVectorPoints(
        layer.vectorPoints as Array<{ x: number; y: number }>,
        closed,
        idPrefix,
      );
    }
    if (Array.isArray(layer.children)) {
      migrateLayersToV3(layer.children);
    }
  }
}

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
  // v2 -> v3: migrate legacy vectorPoints/vectorClosed into canonical VectorGeometry with stable point IDs
  2: (raw) => {
    const next = structuredClone(raw);
    const canvas = next.canvas as
      | { looseLayers?: unknown[]; comps?: Array<{ shots?: Array<{ layers?: unknown[] }> }> }
      | undefined;
    if (canvas?.looseLayers) {
      migrateLayersToV3(canvas.looseLayers);
    }
    if (canvas?.comps) {
      for (const comp of canvas.comps) {
        if (!Array.isArray(comp.shots)) continue;
        for (const shot of comp.shots) {
          migrateLayersToV3(shot.layers);
        }
      }
    }
    next.schemaVersion = 3;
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
