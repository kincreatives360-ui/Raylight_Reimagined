# Data Model, State Schema & API Contract

## 1. Inferred Project Document Schema `[INFERRED from live UI + project-document / screen / migration chunks]`

```ts
export interface ProjectDocument {
  id: string; // UUID (e.g. "e05ec222-db70-47f0-bdf3-27ef09ce26a1")
  schemaVersion: number; // migrated via document-format-migration + coerce-project-document
  name: string;
  workspaceId: string;
  folderId: string | null;
  canvas: {
    zoom: number;
    pan: { x: number; y: number };
    layoutGuides: Array<{ type: 'grid'; size: number; visible: boolean }>;
    looseLayers: LayerNode[]; // layers moved to infinite canvas
    comps: CompNode[];
    screens: ScreenNode[];
    frames: FrameNode[];
  };
  assets: Record<string, MediaAsset>;
}

export interface CompNode {
  id: string;
  name: string; // "Comp 1"
  canvasPosition: { x: number; y: number };
  preset: string; // "Landscape 16:9", "Square (1:1)", "Story", etc. (14 presets)
  width: number;  // 1920
  height: number; // 1080
  aspectLocked: boolean;
  fps: 24 | 25 | 30 | 50 | 60;
  lensMm: number; // e.g. 39 (PerspectiveCamera focal length)
  background:
    | { type: 'color'; hex: string }
    | { type: 'image'; assetId: string }
    | { type: 'shader'; shaderId: ShaderId; params: Record<string, number | string> };
  shots: ShotNode[];
  markers: Array<{ id: string; time: number; label?: string }>;
}

export interface ShotNode {
  id: string;
  name: string; // "Shot 1"
  startTime: number;
  duration: number;
  colorToken: '--color-shot' | '--color-asset-layer' | '--color-text';
  layers: LayerNode[]; // Tree: Effects, Group, Rectangle, Ellipse, Polygon, Line, Arrow, Image, Video, Text, 3DModel
  camera: CameraActor;
  room?: RoomActor;
  lights: LightActor[]; // Spot | Point | Area | Sun
}

export interface LayerNode {
  id: string;
  type: 'effects' | 'group' | 'rectangle' | 'ellipse' | 'polygon' | 'line' | 'arrow' | 'image' | 'video' | 'text' | 'model' | 'audio';
  name: string;
  visible: boolean;
  locked: boolean;
  pinnedToTop?: boolean;
  clipStart: number;
  clipDuration: number;
  transform: {
    x: number; y: number; z: number;
    rotation: number;
    tiltX: number; tiltY: number;
    scale?: number;
    width?: number; height?: number; depth?: number;
    pivot?: { x: number; y: number };
    stacking: 'flat' | '3d';
    lockToPlane: boolean;
  };
  appearance: {
    blendMode: string; // 'Normal', etc.
    opacity: number; // 0..100
    cornerRadius?: number | [number, number, number, number];
  };
  deviceFrame?: {
    enabled: boolean;
    device: 'iPhone' | string;
    color?: string;
    screenStretch?: boolean;
    gloss: number;
    reflection: number;
  };
  layerEffects: EffectInstance[]; // e.g., Liquid glass
  adjustmentGraph?: EffectGraphState; // for type === 'effects' (34 post-FX nodes + mask sockets)
  animations: AnimationBlock[];
  entrance?: PresetAnimation; // In (Fade, Slide, Float, Wipe, Rack Focus, Blur, Focus, Typewriter)
  exit?: PresetAnimation;     // Out
  children?: LayerNode[];     // for type === 'group'
}

export interface AnimationBlock {
  id: string;
  property: 'position' | 'rotation' | 'tilt' | 'scale' | 'opacity' | 'size' | 'followPath' | 'wiggle' | 'morphInto' | 'appearance' | 'shimmer' | 'emphasis' | 'counter' | 'changeText' | 'text';
  startTime: number;
  duration: number;
  values: Record<string, number | string>;
  direction: 'settle-into-rest' | 'move-away-from-rest';
  mode: 'relative' | 'pinned';
  easing:
    | { kind: 'preset'; name: string }
    | { kind: 'bezier'; x1: number; y1: number; x2: number; y2: number; cut: number }
    | { kind: 'spring-simple'; bounce: number; bounces: number; travel: number; takeoff: number; where: 'start' | 'end' | 'both' }
    | { kind: 'spring-physics'; stiffness: number; damping: number; mass: number; velocity: number };
}
```

---

## 2. Observed REST & Realtime API Contract (`api.raylight.app`)

| Method & Endpoint | Status | Auth / Headers | Observed Payload / Response Shape |
|---|---|---|---|
| `GET https://api.raylight.app/projects` | `200` | Session cookie/Bearer `[INFERRED]` | `{ projects: [{ id, name, createdAt, updatedAt, previewThumbs, posterUrl, overviewUrl, role, workspaceId, folderId, starred, isStill, ownedByViewer, ownerEmail, ownerName, ownerAvatarUrl, sharedDirectly, filedWorkspaceId }] }` `[OBSERVED]` |
| `POST https://api.raylight.app/iris/touch` | `200` | Exposes `X-Agent-Credits-Charged`, `X-Agent-Credits-Remaining` | `{ state: "[REDACTED]", since: ISO8601, model: "iris-0.10-merged", alwaysOn: true }` `[OBSERVED]` |
| `GET https://api.raylight.app/data-sharing` | `200` | Auth | `{ trainingOptOut: boolean }` `[OBSERVED]` |
| `GET https://api.raylight.app/data-sharing/workspaces/:workspaceId` | `200` | Auth | `{ workspaceId, trainingOptOut: boolean, canChange: boolean }` `[OBSERVED]` |
| `POST https://api.raylight.app/projects/:id/provenance/editor-sessions` | `202` | Auth | `{ id, consent: { collect: boolean, userOptOut: boolean, workspaceOptOut: boolean, version: number } }` `[OBSERVED]` |
| `POST https://api.raylight.app/ux/events` | `202` | Auth | `{ collect: boolean, accepted: number }` `[OBSERVED]` |
| `POST https://api.raylight.app/e` | `204` | Telemetry beacon | Empty `204` `[OBSERVED]` |
| `GET https://status.raylightcontent.com/api/v1/banner` | `200` | Public | Status banner JSON `[OBSERVED]` |
| `WSS wss://api.raylight.app` & `wss://jkfgfwhjinktxvvmhpiy.supabase.co` | — | Realtime WS (CSP) | Collaboration, agent presence, live project sync `[INFERRED]` |
| `POST https://api.raylight.app/csp-report` | — | Browser CSP report | Security violation telemetry `[OBSERVED]` |
