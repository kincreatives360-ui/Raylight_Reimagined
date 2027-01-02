/**
 * Canonical Raylight ProjectDocument Schema (v2)
 * Every enum, property, and hierarchy level maps 1-to-1 to empirically observed Raylight UI & bundles.
 */

export const CURRENT_SCHEMA_VERSION = 2;

export type WorkspaceId = 'canvas' | 'agents' | 'generate' | 'audio' | 'footage';
export type CanvasMode = 'design' | 'animate';
export type BottomPanelMode = 'timeline' | 'node-view';

export type CompPresetId =
  | 'Square (1:1)'
  | 'Landscape'
  | 'Portrait'
  | 'HD'
  | '4K'
  | 'Social card'
  | 'Instagram post'
  | 'Instagram portrait'
  | 'Story'
  | 'X post'
  | 'X header'
  | 'YouTube thumbnail'
  | 'Product Hunt gallery'
  | 'App Store screenshot';

export type FrameRate = 24 | 25 | 30 | 50 | 60;

export type BackgroundShaderId =
  | 'Silk'
  | 'Undertones'
  | 'Mosaic'
  | 'Mesh Gradient'
  | 'Warp'
  | 'Grain Gradient'
  | 'Prism'
  | 'Halo'
  | 'Shift'
  | 'Line Screen'
  | 'Dot Matrix'
  | 'Watercolor'
  | 'Voxels'
  | 'Acrylic'
  | 'Geode'
  | 'Stipple'
  | 'Veil'
  | 'Flow Light';

export type PostEffectId =
  | 'Color grade'
  | 'Depth of field'
  | 'Bloom'
  | 'Vignette'
  | 'Color split'
  | 'Edge fade'
  | 'Motion blur'
  | 'Glow'
  | 'Blur'
  | 'Film grain'
  | 'Lens distortion'
  | 'Stop motion'
  | 'Atmosphere'
  | 'Glitch'
  | 'Ghost'
  | 'Fisheye'
  | 'Gradient map'
  | 'Displace'
  | 'Glass'
  | 'Transform'
  | 'Streak blur'
  | 'Levels'
  | 'Tint'
  | 'Fill'
  | 'Brightness'
  | 'Contrast'
  | 'Grayscale'
  | 'Hue rotate'
  | 'Invert'
  | 'Saturate'
  | 'Sepia'
  | 'Channels'
  | 'RGB split'
  | 'Gradient wipe';

export type PerLayerEffectId =
  | 'Liquid glass'
  | 'Liquid metal'
  | 'Heatmap'
  | 'Surface shader'
  | 'Shadow'
  | 'Glow'
  | 'Bloom'
  | 'Backdrop blur'
  | 'Backdrop filters'
  | 'Layer blur'
  | 'Warp'
  | 'Fabric'
  | 'Screen'
  | 'Agent glow'
  | 'Filters'
  | 'Spectrum'
  | 'Trails'
  | 'Color grade';

export type BlendMode = 'Normal' | 'Darken' | 'Multiply' | 'Lighten' | 'Screen' | 'Add' | 'Difference';

export type DeviceFrameModel =
  | 'iPhone'
  | 'Galaxy'
  | 'iPad'
  | 'MacBook'
  | 'Display'
  | 'Browser'
  | 'Subway lightbox'
  | 'Billboard';

export type StagingPreset = 'Desk' | 'Studio' | 'Hand';

export type RoomEnvironmentId =
  | 'Studio'
  | 'Softbox'
  | 'Strip light'
  | 'Daylight'
  | 'Night city'
  | 'Warehouse';

export type LightType = 'Spot' | 'Point' | 'Area' | 'Sun';

export type LayerType =
  | 'effects'
  | 'group'
  | 'cloner'
  | 'rectangle'
  | 'ellipse'
  | 'polygon'
  | 'line'
  | 'arrow'
  | 'image'
  | 'video'
  | 'text'
  | 'model'
  | 'audio';

export type AnimatableProperty =
  | 'position'
  | 'rotation'
  | 'tilt'
  | 'scale'
  | 'opacity'
  | 'size'
  | 'arrange'
  | 'sweep'
  | 'followPath'
  | 'wiggle'
  | 'morphInto'
  | 'appearance'
  | 'shimmer'
  | 'emphasis'
  | 'counter'
  | 'changeText'
  | 'text'
  | 'maskSweep'
  | 'ambience'
  | 'power'
  | 'temp';

export type EasingPresetName =
  | 'Hold'
  | 'Linear'
  | 'Ease in'
  | 'Ease out'
  | 'Ease in and out'
  | 'Ease in expo'
  | 'Ease out expo'
  | 'Ease in back'
  | 'Ease out back'
  | 'Ease in and out back'
  | 'Cut through'
  | 'Custom bezier'
  | 'Gentle'
  | 'Quick'
  | 'Bouncy'
  | 'Slow'
  | 'Custom spring';

export type EasingConfig =
  | { kind: 'preset'; name: EasingPresetName }
  | { kind: 'bezier'; x1: number; y1: number; x2: number; y2: number; cut: number }
  | {
      kind: 'spring-simple';
      bounce: number;
      bounces: number;
      travel: number;
      takeoff: number;
      where: 'start' | 'end' | 'both';
    }
  | {
      kind: 'spring-physics';
      stiffness: number;
      damping: number;
      mass: number;
      velocity: number;
    };

export interface AnimationBlock {
  id: string;
  property: AnimatableProperty;
  startTime: number;
  duration: number;
  values: Record<string, number | string>;
  direction: 'settle-into-rest' | 'move-away-from-rest';
  mode: 'relative' | 'pinned';
  easing: EasingConfig;
}

export interface PresetAnimation {
  preset: 'Fade' | 'Slide' | 'Float' | 'Scale' | 'Wipe' | 'Rack Focus' | 'Blur' | 'Focus' | 'Typewriter';
  duration: number;
  easing: EasingConfig;
  enabled?: boolean;
  delay?: number;
  direction?: 'Slide up' | 'Slide down' | 'Slide left' | 'Slide right';
  distance?: number;
  scale?: number;
  blur?: number;
  speed?: number;
}

export interface Transform3D {
  x: number;
  y: number;
  z: number;
  rotation: number;
  tiltX: number;
  tiltY: number;
  scale: number;
  width: number;
  height: number;
  depth: number;
  aspectLocked: boolean;
  pivot: { x: number; y: number };
  stacking: 'flat' | '3d';
  lockToPlane: boolean;
}

export interface StrokeConfig {
  enabled: boolean;
  color: string;
  opacity: number;
  alignment: 'Inside' | 'Center' | 'Outside';
  width: number;
  style: 'Solid' | 'Dashed';
  join: 'Round' | 'Miter' | 'Bevel';
}

export interface MaskConfig {
  enabled: boolean;
  visible: boolean;
  shape: 'rectangle' | 'ellipse' | 'custom';
  invert: boolean;
  feather: number;
  opacity: number;
  grow: number;
}

export interface DeviceFrameConfig {
  enabled: boolean;
  model: DeviceFrameModel;
  color: string | null;
  screenFit: 'stretch' | 'fill' | 'wallpaper';
  statusBar: boolean;
  homeBar: boolean;
  gloss: number;
  reflection: number;
}

export interface TypographyConfig {
  text: string;
  fontFamily: string;
  weight: string;
  fontSize: number;
  letterSpacing: number;
  lineHeight: number;
  alignH: 'left' | 'center' | 'right' | 'justify';
  alignV: 'top' | 'middle' | 'bottom';
  resize: 'Auto' | 'Auto height' | 'Fixed';
  decoration: 'none' | 'underline' | 'strikethrough';
  textCase: 'As typed' | 'Uppercase' | 'Lowercase' | 'Title case';
  verticalTrim: 'Standard' | 'Cap height to baseline';
  listStyle: 'None' | 'Bulleted list' | 'Numbered list';
  paragraphSpacing: number;
  truncate: boolean;
  wrapStyle: 'Auto' | 'Pretty' | 'Balance';
}

export interface PostEffectNode {
  id: string;
  effectId: PostEffectId;
  visible: boolean;
  mix: number;
  maskSource: 'Everywhere' | string;
  params: Record<string, number | string | boolean>;
}

export interface PerLayerEffectInstance {
  id: string;
  effectId: PerLayerEffectId;
  visible: boolean;
  params: Record<string, number | string | boolean>;
}

export type ClonerArrangeType = 'Columns' | 'Grid' | 'Circle' | 'Sphere' | 'Path';
export type ClonerFacing = 'Point out' | 'Upright' | 'Along path' | 'Face camera';
export type ClonerOrder = 'Layer order' | 'Reverse order' | 'Random';
export type ClonerPick = 'Sequential' | 'Random';
export type ClonerFalloff =
  | 'All equally'
  | 'In order'
  | 'Reverse order'
  | 'From edges'
  | 'Top to bottom';
export type ClonerEffectorType = 'Scatter' | 'Depth' | 'Scale' | 'Sweep in';

export interface ClonerArrangeConfig {
  type: ClonerArrangeType;
  count: number;
  columns: number;
  spacingX: number;
  spacingY: number;
  radius: number;
  perRing: number;
  gap: number;
  twist: number;
  arc: number;
  start: number;
  frontCount: number;
  pathLayerId: string | null;
  spread: number;
  slide: number;
  facing: ClonerFacing;
  faceCamera: boolean;
  order: ClonerOrder;
}

export interface ClonerEffector {
  id: string;
  type: ClonerEffectorType;
  enabled: boolean;
  falloff: ClonerFalloff;
  /** Scatter XY spread (px) */
  scatter?: number;
  /** Scatter / Depth Z offset (px) */
  z?: number;
  /** Scatter Z rotation (deg) */
  rotation?: number;
  /** Scale target size (%) */
  size?: number;
  /** Sweep in angle (deg) */
  angle?: number;
  /** Sweep in edge softness (%) */
  edge?: number;
  /** Sweep in spring lag (%) */
  lag?: number;
  /** Sweep in spring bounce (%) */
  bounce?: number;
  /** Sweep in opacity (%) */
  opacity?: number;
}

export interface ClonerInstanceTransform {
  index: number;
  childIndex: number;
  x: number;
  y: number;
  z: number;
  rotation: number;
  tiltX: number;
  tiltY: number;
  scale: number;
  opacity: number;
}

export interface ClonerConfig {
  membersFollowAnimation: boolean;
  pick: ClonerPick;
  seed: number;
  arrange: ClonerArrangeConfig;
  effectors: ClonerEffector[];
}

export interface LayerNode {
  id: string;
  type: LayerType;
  name: string;
  visible: boolean;
  locked: boolean;
  pinnedToTop: boolean;
  clipStart: number;
  clipDuration: number;
  transform: Transform3D;
  blendMode: BlendMode;
  opacity: number;
  cornerRadius: number;
  polygonSides?: number;
  vectorPoints?: Array<{ x: number; y: number }>;
  vectorClosed?: boolean;
  fill: { enabled: boolean; color: string; opacity: number };
  stroke: StrokeConfig;
  mask: MaskConfig;
  assetId?: string;
  deviceFrame?: DeviceFrameConfig;
  staging?: StagingPreset | null;
  typography?: TypographyConfig;
  /** Runtime-only text highlight sweep populated by the animation evaluator. */
  textShimmer?: { phase: number; intensity: number };
  layerEffects: PerLayerEffectInstance[];
  adjustmentStrength?: number;
  coverLayersOnTopLanes?: boolean;
  adjustmentEffects?: PostEffectNode[];
  cloner?: ClonerConfig;
  /** Runtime-only evaluated cloner instances populated by the animation evaluator. */
  clonerInstances?: ClonerInstanceTransform[];
  constraints?: {
    horizontal: 'Left' | 'Right' | 'Left & right' | 'Center' | 'Scale';
    vertical: 'Top' | 'Bottom' | 'Top & bottom' | 'Center' | 'Scale';
  };
  animations: AnimationBlock[];
  entrance?: PresetAnimation | null;
  exit?: PresetAnimation | null;
  children?: LayerNode[];
}

export interface RoomActor {
  enabled: boolean;
  ambience: number;
  environment: RoomEnvironmentId;
  animations?: AnimationBlock[];
}

export interface LightActor {
  id: string;
  type: LightType;
  name: string;
  isKeyLight?: boolean;
  visible: boolean;
  position: { x: number; y: number; z: number };
  angle: number;
  aimAt: { x: number; y: number; z: number };
  intensity: number;
  temperature: number;
  color: string;
  coneAngle: number;
  coneSoft: number;
  reach: number;
  size?: { w: number; h: number };
  shadows: { enabled: boolean; strength: number; soft: number };
  animations?: AnimationBlock[];
}

export type CameraMoveMode = 'Dolly' | 'Zoom' | 'Warp';

export interface CameraEndpoint {
  anchorX: number;
  anchorY: number;
  zoom: number; // multiplier (default 1)
  roll: number; // deg
  orbitX: number; // deg
  orbitY: number; // deg
  pan: number; // deg
  tilt: number; // deg
}

export interface CameraMoveBlock {
  id: string;
  startTime: number; // sec
  duration: number; // sec (default 1.0 = 1000ms)
  start: CameraEndpoint;
  end: CameraEndpoint;
  moveMode: CameraMoveMode;
  shakeFrom: number; // 0..100 %
  shakeTo: number; // 0..100 %
  easing: EasingConfig;
}

export interface CameraActor {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  animations: AnimationBlock[];
  moves?: CameraMoveBlock[];
}

export interface ShotNode {
  id: string;
  name: string;
  startTime: number;
  duration: number;
  colorToken: '--color-shot' | '--color-asset-layer' | '--color-text';
  graded: boolean;
  background?: CompBackground;
  layers: LayerNode[];
  camera: CameraActor;
  room: RoomActor;
  lights: LightActor[];
}

export type CompBackground =
  | { type: 'color'; hex: string }
  | {
      type: 'image';
      assetId: string;
      presetId?: string;
      fit?: 'cover' | 'contain';
      dim?: number;
      blur?: number;
      backdropHex?: string;
    }
  | {
      type: 'shader';
      shaderId: BackgroundShaderId;
      look?: string;
      palette?: string[];
      params: Record<string, number | string>;
    };

export interface CompNode {
  id: string;
  kind: 'comp' | 'screen' | 'frame';
  name: string;
  canvasPosition: { x: number; y: number };
  preset: CompPresetId;
  width: number;
  height: number;
  aspectLocked: boolean;
  fps: FrameRate;
  lensMm: number;
  background: CompBackground;
  shots: ShotNode[];
  markers: Array<{ id: string; time: number; label: string }>;
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio' | 'model';
  url: string;
  createdAt: string;
  folderId?: string | null;
  width?: number;
  height?: number;
  duration?: number;
}

export interface CommentThread {
  id: string;
  compId: string;
  layerId: string | null;
  filmTime: number;
  authorName: string;
  text: string;
  resolved: boolean;
  unread: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VersionSnapshot {
  id: string;
  label: string;
  isAutosave: boolean;
  authorName: string;
  createdAt: string;
  document: ProjectDocument;
}

export interface SavedEffectStyle {
  id: string;
  name: string;
  effects: PostEffectNode[];
}

export interface SavedComponent {
  id: string;
  name: string;
  layer: LayerNode;
}

export interface BrandKit {
  name: string;
  primaryColor: string;
  secondaryColor: string;
  fontFamily: string;
}

export interface ProjectDocument {
  id: string;
  schemaVersion: number;
  name: string;
  workspaceId: string;
  folderId: string | null;
  starred: boolean;
  createdAt: string;
  updatedAt: string;
  canvas: {
    zoom: number;
    pan: { x: number; y: number };
    layoutGridSize: number;
    layoutGridVisible: boolean;
    looseLayers: LayerNode[];
    comps: CompNode[];
  };
  assets: Record<string, MediaAsset>;
  assetFolders?: Array<{ id: string; name: string }>;
  comments: CommentThread[];
  effectStyles?: SavedEffectStyle[];
  savedComponents?: SavedComponent[];
  brandKit?: BrandKit;
}
