/**
 * Canonical Raylight ProjectDocument Schema (v3)
 * Every enum, property, and hierarchy level maps 1-to-1 to empirically observed Raylight UI & bundles.
 */

export const CURRENT_SCHEMA_VERSION = 3;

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
  | 'frame'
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
  | 'effectors'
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

export type StrokeCap = 'butt' | 'round' | 'square';

export interface StrokeSides {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

export interface StrokeConfig {
  enabled: boolean;
  color: string;
  opacity: number;
  alignment: 'Inside' | 'Center' | 'Outside';
  width: number;
  style: 'Solid' | 'Dashed';
  join: 'Round' | 'Miter' | 'Bevel';
  cap?: StrokeCap;
  dash?: number[];
  miterLimit?: number;
  sides?: StrokeSides;
}

export type GradientKind =
  | 'linear-gradient'
  | 'radial-gradient'
  | 'angular-gradient'
  | 'diamond-gradient';

export interface GradientStop {
  id: string;
  /** Normalized stop position in [0, 1]. */
  position: number;
  /** 6-char uppercase hex without '#'. */
  color: string;
  /** Stop opacity in [0, 100]. */
  opacity: number;
}

export interface GradientTransform {
  /** Center X in normalized UV space (0..1, default 0.5). */
  x: number;
  /** Center Y in normalized UV space (0..1, default 0.5). */
  y: number;
  /** Rotation in degrees (default 0). */
  rotation: number;
  /** Horizontal scale multiplier (default 1). */
  scaleX: number;
  /** Vertical scale multiplier (default 1). */
  scaleY: number;
}

export type FillPaint =
  | {
      id: string;
      type: 'solid';
      enabled: boolean;
      color: string;
      opacity: number;
      blendMode: BlendMode;
    }
  | {
      id: string;
      type: GradientKind;
      enabled: boolean;
      opacity: number;
      blendMode: BlendMode;
      stops: GradientStop[];
      transform: GradientTransform;
    }
  | {
      id: string;
      type: 'image';
      enabled: boolean;
      opacity: number;
      blendMode: BlendMode;
      assetId: string;
      fit: 'cover' | 'contain' | 'tile';
    };

export interface StrokePaint {
  id: string;
  enabled: boolean;
  type: 'solid' | GradientKind;
  color: string;
  opacity: number;
  stops?: GradientStop[];
  transform?: GradientTransform;
  alignment: 'Inside' | 'Center' | 'Outside';
  width: number;
  style: 'Solid' | 'Dashed';
  cap: StrokeCap;
  join: 'Round' | 'Miter' | 'Bevel';
  dash: number[];
  miterLimit: number;
  sides?: StrokeSides;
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

export interface TextPathBinding {
  layerId: string;
  /** Normalized start offset along path length in [-1, 1] (default 0). */
  startOffset: number;
  side: 'left-to-right' | 'right-to-left';
  align: 'start' | 'center' | 'end';
  /** Perpendicular offset from path baseline in px (default 0). */
  baselineOffset?: number;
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
  /** Optional variable font axis overrides keyed by 4-char OpenType tag (e.g. wght, wdth, slnt, opsz). */
  variableAxes?: Record<string, number>;
  /** Optional OpenType feature toggles keyed by 4-char tag (e.g. liga, tnum, smcp, zero). */
  openTypeFeatures?: Record<string, boolean>;
  /** Optional binding to a vector layer path for text-on-path layout. */
  textPath?: TextPathBinding | null;
}

export type ImageFitMode = 'cover' | 'contain' | 'stretch' | 'native';

export interface ImageCropConfig {
  enabled: boolean;
  /** Normalized source-image crop rectangle in [0, 1] (origin top-left). */
  x: number;
  y: number;
  width: number;
  height: number;
  fit: ImageFitMode;
  /** Normalized focal point in [0, 1] (default 0.5, 0.5). */
  focalX: number;
  focalY: number;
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
export type ClonerFacing =
  | 'Upright'
  | 'Face camera'
  | 'Face out'
  | 'Face in'
  | 'Point out'
  | 'Along path';
export type ClonerOrder = 'Layer order' | 'Shuffled' | 'Reverse order' | 'Random';
export type ClonerPick = 'Sequential' | 'Random';
export type ClonerFalloff =
  | 'All equally'
  | 'In order'
  | 'Reverse order'
  | 'From center'
  | 'From edges'
  | 'Left to right'
  | 'Top to bottom'
  | 'Random';
export type ClonerEffectorType =
  | 'Twist'
  | 'Depth'
  | 'Scale'
  | 'Fade'
  | 'Scatter'
  | 'Wave'
  | 'Depth wave'
  | 'Ripple'
  | 'Wander'
  | 'Sweep in'
  | 'Push forward'
  | 'Follow a layer';

export type AutoLayoutDirection = 'horizontal' | 'vertical' | 'wrap' | 'grid';
export type AutoLayoutAlign = 'start' | 'center' | 'end';
export type AutoLayoutAlignSelf = 'auto' | 'start' | 'center' | 'end' | 'stretch';
export type AutoLayoutDistribution = 'packed' | 'space-between';
export type LayoutSizingMode = 'fixed' | 'hug' | 'fill' | 'relative';

export interface AutoLayoutGridConfig {
  columns: number;
  rows?: number | null;
  columnGap: number;
  rowGap: number;
}

export interface AutoLayoutConfig {
  enabled: boolean;
  direction: AutoLayoutDirection;
  alignX: AutoLayoutAlign;
  alignY: AutoLayoutAlign;
  gap: number;
  crossGap: number;
  distribution: AutoLayoutDistribution;
  paddingX: number;
  paddingY: number;
  individualPadding: boolean;
  paddingTop: number;
  paddingRight: number;
  paddingBottom: number;
  paddingLeft: number;
  grid?: AutoLayoutGridConfig;
}

export interface AutoLayoutChildConfig {
  placement: 'flow' | 'ignore';
  /** Flex grow weight for distributing remaining space among Fill children (default 1). */
  grow?: number;
  /** Flex shrink weight when children overflow a fixed main axis (default 0). */
  shrink?: number;
  /** Per-child cross-axis alignment override (default 'auto' inherits parent alignment). */
  alignSelf?: AutoLayoutAlignSelf;
  /** Grid column span when parent direction is 'grid' (default 1). */
  colSpan?: number;
  /** Grid row span when parent direction is 'grid' (default 1). */
  rowSpan?: number;
}

export interface LayoutSizingConfig {
  widthMode: LayoutSizingMode;
  heightMode: LayoutSizingMode;
  minWidth?: number | null;
  maxWidth?: number | null;
  minHeight?: number | null;
  maxHeight?: number | null;
}

export interface LayoutGuideConfig {
  enabled: boolean;
  kind: 'Grid' | 'Columns' | 'Rows';
  size: number;
  color: string;
  opacity: number;
}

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
  /** Scatter / Wander XY spread (px) */
  scatter?: number;
  /** Scatter / Depth / Depth wave / Push forward Z offset (px) */
  z?: number;
  /** Scatter / Twist Z rotation (deg) */
  rotation?: number;
  /** Twist X/Y tilt (deg) */
  tilt?: number;
  /** Scale / Sweep target size (%) */
  size?: number;
  /** Wave / Ripple / Wander amplitude (px) */
  amplitude?: number;
  /** Wave / Ripple / Wander frequency */
  frequency?: number;
  /** Wave / Ripple / Wander speed */
  speed?: number;
  /** Sweep in / Wave angle (deg) */
  angle?: number;
  /** Sweep in edge softness (%) */
  edge?: number;
  /** Sweep in spring lag (%) */
  lag?: number;
  /** Sweep in spring bounce (%) */
  bounce?: number;
  /** Fade / Sweep in opacity (%) */
  opacity?: number;
  /** Push forward / Follow a layer radius (px) */
  radius?: number;
  /** Follow a layer target layer id */
  targetLayerId?: string | null;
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
  /** Whether Arrange is enabled (always true for legacy `cloner`, toggleable on `frame`). */
  enabled?: boolean;
  membersFollowAnimation: boolean;
  pick: ClonerPick;
  seed: number;
  arrange: ClonerArrangeConfig;
  effectors: ClonerEffector[];
}

export type VectorPointKind = 'corner' | 'smooth' | 'symmetric';

export interface VectorHandleOffset {
  x: number;
  y: number;
}

export interface VectorPathPoint {
  id: string;
  x: number;
  y: number;
  kind: VectorPointKind;
  /** Incoming tangent handle relative to anchor in layer-local coordinates. */
  handleIn?: VectorHandleOffset;
  /** Outgoing tangent handle relative to anchor in layer-local coordinates. */
  handleOut?: VectorHandleOffset;
}

export interface VectorSubpath {
  id: string;
  closed: boolean;
  points: VectorPathPoint[];
}

export interface VectorGeometry {
  version: 1;
  subpaths: VectorSubpath[];
  fillRule: 'nonzero' | 'evenodd';
}

export type ComponentPropertyType = 'boolean' | 'text' | 'variant' | 'number';

export interface ComponentPropertyDef {
  id: string;
  name: string;
  type: ComponentPropertyType;
  defaultValue: string | boolean | number;
  options?: string[];
}

export interface InstanceNodeOverride {
  visible?: boolean;
  opacity?: number;
  text?: string;
  fillColor?: string;
  fills?: FillPaint[];
  strokes?: StrokePaint[];
  cornerRadius?: number;
  assetId?: string;
  componentId?: string;
}

export interface ComponentInstanceRef {
  componentId: string;
  componentSetId?: string | null;
  variantSelection?: Record<string, string>;
  propertyValues?: Record<string, string | boolean | number>;
  /** Overrides keyed by stable source node ID ('__root__' for instance root, or child sourceNodeId). */
  overrides?: Record<string, InstanceNodeOverride>;
}

export interface ComponentDefinition {
  id: string;
  name: string;
  description?: string;
  componentSetId?: string | null;
  variantValues?: Record<string, string>;
  source: LayerNode;
  properties?: ComponentPropertyDef[];
}

export interface ComponentSetDefinition {
  id: string;
  name: string;
  variantAxes: Record<string, string[]>;
  defaultComponentId: string;
  componentIds: string[];
}

export interface SharedPaintStyle {
  id: string;
  name: string;
  fills: FillPaint[];
}

export interface SharedTextStyle {
  id: string;
  name: string;
  fontFamily: string;
  weight: string;
  fontSize: number;
  letterSpacing: number;
  lineHeight: number;
  textCase?: TypographyConfig['textCase'];
  decoration?: TypographyConfig['decoration'];
  variableAxes?: Record<string, number>;
  openTypeFeatures?: Record<string, boolean>;
}

export type DesignVariableType = 'color' | 'number' | 'string' | 'boolean';

export interface DesignVariableCollection {
  id: string;
  name: string;
  modes: string[];
  activeMode: string;
}

export interface DesignVariable {
  id: string;
  name: string;
  collectionId: string;
  type: DesignVariableType;
  valuesByMode: Record<string, string | number | boolean>;
}

export interface LayerVariableBindings {
  fillColor?: string;
  strokeColor?: string;
  opacity?: string;
  cornerRadius?: string;
  gap?: string;
  paddingX?: string;
  paddingY?: string;
  text?: string;
}

export interface LayerNode {
  id: string;
  /** Stable ID of the originating source node when this layer was generated inside a ComponentInstance. */
  sourceNodeId?: string;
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
  individualCorners?: boolean;
  cornerRadii?: { tl: number; tr: number; br: number; bl: number };
  clipContent?: boolean;
  membersFollowAnimation?: boolean;
  autoLayout?: AutoLayoutConfig;
  autoLayoutChild?: AutoLayoutChildConfig;
  layoutSizing?: LayoutSizingConfig;
  layoutGuide?: LayoutGuideConfig;
  polygonSides?: number;
  vectorGeometry?: VectorGeometry;
  vectorPoints?: Array<{ x: number; y: number }>;
  vectorClosed?: boolean;
  fill: { enabled: boolean; color: string; opacity: number };
  fills?: FillPaint[];
  stroke: StrokeConfig;
  strokes?: StrokePaint[];
  mask: MaskConfig;
  assetId?: string;
  imageCrop?: ImageCropConfig;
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
  /** First-class component instance binding (resolved non-destructively against ProjectDocument.components). */
  componentInstance?: ComponentInstanceRef;
  /** Shared paint style binding (ProjectDocument.paintStyles). */
  fillStyleId?: string | null;
  /** Shared text style binding (ProjectDocument.textStyles). */
  textStyleId?: string | null;
  /** Design variable bindings (ProjectDocument.variables). */
  variableBindings?: LayerVariableBindings;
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
  components?: ComponentDefinition[];
  componentSets?: ComponentSetDefinition[];
  paintStyles?: SharedPaintStyle[];
  textStyles?: SharedTextStyle[];
  variableCollections?: DesignVariableCollection[];
  variables?: DesignVariable[];
  brandKit?: BrandKit;
}
