import { createDefaultComp, createDefaultShot, createProjectDocument } from '@/model/factories';
import {
  CURRENT_SCHEMA_VERSION,
  type CompNode,
  type FrameRate,
  type ProjectDocument,
  type ShotNode,
} from '@/model/project-document';

const VALID_FPS: readonly FrameRate[] = [24, 25, 30, 50, 60];

function asNumber(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function coerceShot(raw: unknown, index: number): ShotNode {
  const fallback = createDefaultShot(`Shot ${index + 1}`);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<ShotNode>;
  return {
    ...fallback,
    ...obj,
    id: asString(obj.id, fallback.id),
    name: asString(obj.name, fallback.name),
    duration: asNumber(obj.duration, fallback.duration, 0.1, 3600),
    layers: Array.isArray(obj.layers) ? obj.layers : fallback.layers,
    lights: Array.isArray(obj.lights) ? obj.lights : fallback.lights,
    room:
      obj.room && typeof obj.room === 'object'
        ? { ...fallback.room, ...obj.room }
        : fallback.room,
    camera:
      obj.camera && typeof obj.camera === 'object'
        ? { ...fallback.camera, ...obj.camera }
        : fallback.camera,
  };
}

function coerceComp(raw: unknown, index: number): CompNode {
  const fallback = createDefaultComp(`Comp ${index + 1}`);
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<CompNode>;

  const fps = VALID_FPS.includes(obj.fps as FrameRate) ? (obj.fps as FrameRate) : 30;
  const shots =
    Array.isArray(obj.shots) && obj.shots.length > 0
      ? obj.shots.map((s, i) => coerceShot(s, i))
      : fallback.shots;
  return {
    ...fallback,
    ...obj,
    id: asString(obj.id, fallback.id),
    name: asString(obj.name, fallback.name),
    width: asNumber(obj.width, 1920, 64, 7680),
    height: asNumber(obj.height, 1080, 64, 4320),
    fps,
    lensMm: asNumber(obj.lensMm, 39, 12, 200),
    shots,
    markers: Array.isArray(obj.markers) ? obj.markers : [],
  };
}

/**
 * Defensively coerces untrusted/partial persisted JSON into a valid ProjectDocument.
 * Mirrors Raylight's observed `coerce-project-document` module.
 */
export function coerceProjectDocument(raw: unknown): ProjectDocument {
  const fallback = createProjectDocument();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Partial<ProjectDocument>;

  const rawCanvas = (obj.canvas ?? {}) as Partial<ProjectDocument['canvas']>;
  const comps = Array.isArray(rawCanvas.comps)
    ? rawCanvas.comps.map((c, i) => coerceComp(c, i))
    : fallback.canvas.comps;

  return {
    ...fallback,
    ...obj,
    id: asString(obj.id, fallback.id),
    schemaVersion: asNumber(obj.schemaVersion, CURRENT_SCHEMA_VERSION, 1),
    name: asString(obj.name, fallback.name),
    workspaceId: asString(obj.workspaceId, fallback.workspaceId),
    folderId: typeof obj.folderId === 'string' ? obj.folderId : null,
    starred: Boolean(obj.starred),
    canvas: {
      zoom: asNumber(rawCanvas.zoom, 0.2, 0.05, 16),
      pan: {
        x: asNumber(rawCanvas.pan?.x, 0),
        y: asNumber(rawCanvas.pan?.y, 0),
      },
      layoutGridSize: asNumber(rawCanvas.layoutGridSize, 10, 2, 256),
      layoutGridVisible: Boolean(rawCanvas.layoutGridVisible),
      looseLayers: Array.isArray(rawCanvas.looseLayers) ? rawCanvas.looseLayers : [],
      comps,
    },
    assets: obj.assets && typeof obj.assets === 'object' ? obj.assets : {},
    comments: Array.isArray(obj.comments) ? obj.comments : [],
  };
}
