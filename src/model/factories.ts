import {
  CURRENT_SCHEMA_VERSION,
  type AnimationBlock,
  type AnimatableProperty,
  type AutoLayoutConfig,
  type CameraEndpoint,
  type CameraMoveBlock,
  type ClonerConfig,
  type ClonerEffector,
  type ClonerEffectorType,
  type CompNode,
  type LayerNode,
  type LayerType,
  type LayoutGuideConfig,
  type LayoutSizingConfig,
  type LightActor,
  type LightType,
  type PostEffectId,
  type PostEffectNode,
  type ProjectDocument,
  type ShotNode,
} from '@/model/project-document';

let seq = 0;
export function createId(prefix: string): string {
  seq += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${seq}_${rand}`;
}

export function createDefaultLight(type: LightType | 'Key light' = 'Spot'): LightActor {
  if (type === 'Key light') {
    return {
      id: createId('light'),
      type: 'Sun',
      name: 'Light',
      isKeyLight: true,
      visible: true,
      position: { x: 5.3, y: 12.1, z: 4.7 },
      angle: 49,
      aimAt: { x: 0, y: 0, z: 0 },
      intensity: 2.6,
      temperature: 6500,
      color: 'FFFFFF',
      coneAngle: 30,
      coneSoft: 60,
      reach: 0,
      shadows: { enabled: true, strength: 70, soft: 50 },
    };
  }
  const defaultZ = type === 'Spot' ? 4 : type === 'Point' ? 3 : type === 'Area' ? 5 : -6;
  const defaultIntensity = type === 'Sun' ? 1 : 1.2;
  return {
    id: createId('light'),
    type,
    name: type,
    visible: true,
    position: { x: 1.4, y: -5.7, z: defaultZ },
    angle: -98,
    aimAt: { x: 0, y: 0, z: 0 },
    intensity: defaultIntensity,
    temperature: 6500,
    color: 'FFFFFF',
    coneAngle: 30,
    coneSoft: 60,
    reach: 0,
    size: { w: 4, h: 6 },
    shadows: { enabled: true, strength: 70, soft: 50 },
  };
}

export function createEffectNode(effectId: PostEffectId): PostEffectNode {
  return {
    id: createId('fx'),
    effectId,
    visible: true,
    mix: 100,
    maskSource: 'Everywhere',
    params: {},
  };
}

export function createDefaultCameraEndpoint(): CameraEndpoint {
  return {
    anchorX: 0,
    anchorY: 0,
    zoom: 1,
    roll: 0,
    orbitX: 0,
    orbitY: 0,
    pan: 0,
    tilt: 0,
  };
}

export function createCameraMoveBlock(startTime = 0, duration = 1): CameraMoveBlock {
  return {
    id: createId('cammove'),
    startTime,
    duration,
    start: createDefaultCameraEndpoint(),
    end: createDefaultCameraEndpoint(),
    moveMode: 'Dolly',
    shakeFrom: 0,
    shakeTo: 0,
    easing: { kind: 'preset', name: 'Ease in and out' },
  };
}

export function createAnimationBlock(
  property: AnimatableProperty,
  startTime = 0,
  duration = 1.5,
): AnimationBlock {
  return {
    id: createId('anim'),
    property,
    startTime,
    duration,
    values: {},
    direction: 'settle-into-rest',
    mode: 'relative',
    easing: { kind: 'preset', name: 'Ease out' },
  };
}

export function createDefaultAutoLayoutConfig(enabled = false): AutoLayoutConfig {
  return {
    enabled,
    direction: 'horizontal',
    alignX: 'start',
    alignY: 'start',
    gap: 16,
    crossGap: 16,
    distribution: 'packed',
    paddingX: 0,
    paddingY: 0,
    individualPadding: false,
    paddingTop: 0,
    paddingRight: 0,
    paddingBottom: 0,
    paddingLeft: 0,
    grid: {
      columns: 2,
      rows: null,
      columnGap: 16,
      rowGap: 16,
    },
  };
}

export function createDefaultLayoutSizing(): LayoutSizingConfig {
  return {
    widthMode: 'fixed',
    heightMode: 'fixed',
    minWidth: null,
    maxWidth: null,
    minHeight: null,
    maxHeight: null,
  };
}

export function createDefaultLayoutGuide(enabled = false): LayoutGuideConfig {
  return {
    enabled,
    kind: 'Grid',
    size: 10,
    color: 'FF0000',
    opacity: 10,
  };
}

export function createClonerEffector(type: ClonerEffectorType): ClonerEffector {
  const base: ClonerEffector = {
    id: createId('eff'),
    type,
    enabled: true,
    falloff: 'All equally',
  };
  if (type === 'Scatter') {
    base.scatter = 120;
    base.z = 80;
    base.rotation = 15;
  } else if (type === 'Twist') {
    base.rotation = 45;
    base.tilt = 15;
    base.falloff = 'In order';
  } else if (type === 'Depth') {
    base.z = 240;
    base.falloff = 'In order';
  } else if (type === 'Scale') {
    base.size = 15;
    base.falloff = 'In order';
  } else if (type === 'Fade') {
    base.opacity = 20;
    base.falloff = 'In order';
  } else if (type === 'Wave') {
    base.amplitude = 48;
    base.frequency = 1.5;
    base.speed = 1;
    base.angle = 0;
  } else if (type === 'Depth wave') {
    base.z = 120;
    base.frequency = 1.5;
    base.speed = 1;
  } else if (type === 'Ripple') {
    base.amplitude = 42;
    base.frequency = 2;
    base.speed = 1.2;
  } else if (type === 'Wander') {
    base.scatter = 36;
    base.rotation = 10;
    base.speed = 1;
  } else if (type === 'Sweep in') {
    base.angle = 0;
    base.edge = 60;
    base.lag = 35;
    base.bounce = 45;
    base.size = 0;
    base.opacity = 0;
  } else if (type === 'Push forward') {
    base.z = 140;
    base.radius = 220;
  } else if (type === 'Follow a layer') {
    base.targetLayerId = null;
    base.radius = 260;
    base.z = 90;
    base.size = 125;
  }
  return base;
}

export function createDefaultClonerConfig(enabled = true): ClonerConfig {
  return {
    enabled,
    membersFollowAnimation: true,
    pick: 'Sequential',
    seed: 1,
    arrange: {
      type: 'Grid',
      count: 12,
      columns: 4,
      spacingX: 140,
      spacingY: 140,
      radius: 220,
      perRing: 12,
      gap: 0,
      twist: 0,
      arc: 360,
      start: 90,
      frontCount: 1,
      pathLayerId: null,
      spread: 100,
      slide: 0,
      facing: 'Upright',
      faceCamera: true,
      order: 'Layer order',
    },
    effectors: [],
  };
}

export function createLayer(type: LayerType, name?: string): LayerNode {
  const defaultNames: Record<LayerType, string> = {
    effects: 'Effects',
    group: 'Group',
    frame: 'Frame',
    cloner: 'Cloner',
    rectangle: 'Rectangle',
    ellipse: 'Ellipse',
    polygon: 'Polygon',
    line: 'Line',
    arrow: 'Arrow',
    image: 'Image',
    video: 'Video',
    text: 'Text',
    model: '3D Model',
    audio: 'Audio',
  };

  const base: LayerNode = {
    id: createId('layer'),
    type,
    name: name ?? defaultNames[type],
    visible: true,
    locked: false,
    pinnedToTop: false,
    clipStart: 0,
    clipDuration: 4,
    transform: {
      x: 0,
      y: 0,
      z: 0,
      rotation: 0,
      tiltX: 0,
      tiltY: 0,
      scale: 100,
      width: type === 'text' ? 726 : 320,
      height: type === 'text' ? 112 : type === 'line' ? 2 : type === 'arrow' ? 12 : 180,
      depth: 0,
      aspectLocked: type === 'image' || type === 'video',
      pivot: { x: 0.5, y: 0.5 },
      stacking: '3d',
      lockToPlane: false,
    },
    blendMode: 'Normal',
    opacity: 100,
    cornerRadius: 0,
    ...(type === 'polygon' ? { polygonSides: 3 } : {}),
    fill: {
      enabled: type !== 'image' && type !== 'effects' && type !== 'line' && type !== 'arrow',
      color: 'D9D9D9',
      opacity: 100,
    },
    stroke: {
      enabled: type === 'line' || type === 'arrow',
      color: type === 'line' || type === 'arrow' ? 'FFFFFF' : 'D9D9D9',
      opacity: 100,
      alignment: type === 'line' || type === 'arrow' ? 'Center' : 'Inside',
      width: type === 'line' || type === 'arrow' ? 2 : 0.6,
      style: 'Solid',
      join: 'Round',
    },
    mask: {
      enabled: false,
      visible: true,
      shape: 'rectangle',
      invert: false,
      feather: 0,
      opacity: 100,
      grow: 0,
    },
    layerEffects: [],
    animations: [],
    entrance: null,
    exit: null,
  };

  if (type === 'effects') {
    base.adjustmentStrength = 100;
    base.adjustmentEffects = [];
  } else if (type === 'group') {
    base.fill = { enabled: false, color: 'D9D9D9', opacity: 100 };
    base.children = [];
  } else if (type === 'frame') {
    base.transform.width = 480;
    base.transform.height = 360;
    base.fill = { enabled: false, color: 'D9D9D9', opacity: 100 };
    base.clipContent = false;
    base.membersFollowAnimation = true;
    base.autoLayout = createDefaultAutoLayoutConfig(false);
    base.layoutSizing = createDefaultLayoutSizing();
    base.layoutGuide = createDefaultLayoutGuide(false);
    base.children = [];
  } else if (type === 'cloner') {
    base.fill = { enabled: false, color: 'D9D9D9', opacity: 100 };
    base.membersFollowAnimation = true;
    base.children = [];
    base.cloner = createDefaultClonerConfig(true);
  } else if (type === 'text') {
    base.fill = { enabled: true, color: 'C2C2C2', opacity: 100 };
    base.typography = {
      text: 'Made in Raylight',
      fontFamily: 'Poppins',
      weight: 'Medium',
      fontSize: 86.4,
      letterSpacing: 0,
      lineHeight: 1.3,
      alignH: 'center',
      alignV: 'middle',
      resize: 'Auto',
      decoration: 'none',
      textCase: 'As typed',
      verticalTrim: 'Standard',
      listStyle: 'None',
      paragraphSpacing: 0,
      truncate: false,
      wrapStyle: 'Auto',
    };
  } else if (type === 'image') {
    base.deviceFrame = {
      enabled: false,
      model: 'iPhone',
      color: null,
      screenFit: 'stretch',
      statusBar: false,
      homeBar: false,
      gloss: 50,
      reflection: 100,
    };
    base.staging = null;
  }

  return base;
}

/**
 * Creates a completely clean, empty Shot with zero pre-populated layers, lights, or room HDRI.
 * Used when the user adds a new Shot or draws a fresh Comp/Screen.
 */
export function createEmptyShot(name = 'Shot 1', startTime = 0, duration = 4): ShotNode {
  return {
    id: createId('shot'),
    name,
    startTime,
    duration,
    colorToken: '--color-asset-layer',
    graded: false,
    layers: [],
    camera: {
      position: { x: 0, y: 0, z: 1800 },
      target: { x: 0, y: 0, z: 0 },
      animations: [],
      moves: [],
    },
    room: { enabled: false, ambience: 0, environment: 'Studio' },
    lights: [],
  };
}

/**
 * Creates a clean Comp starting with a single empty Shot (no hardcoded demo layers).
 */
export function createEmptyComp(name = 'Comp 1'): CompNode {
  return {
    id: createId('comp'),
    kind: 'comp',
    name,
    canvasPosition: { x: 0, y: 0 },
    preset: 'Landscape',
    width: 1920,
    height: 1080,
    aspectLocked: false,
    fps: 30,
    lensMm: 39,
    background: { type: 'color', hex: '000102' },
    shots: [createEmptyShot('Shot 1', 0, 4.5)],
    markers: [],
  };
}

export function createDefaultShot(name = 'Shot 1', startTime = 0, duration = 4.5): ShotNode {
  const effects = createLayer('effects', 'Effects');
  effects.clipDuration = duration;
  effects.adjustmentEffects = [
    createEffectNode('Color grade'),
    createEffectNode('Depth of field'),
    createEffectNode('Bloom'),
    createEffectNode('Vignette'),
    createEffectNode('Color split'),
    createEffectNode('Edge fade'),
  ];

  const rect = createLayer('rectangle', 'Rectangle');
  rect.clipDuration = duration;
  rect.cornerRadius = 100;
  rect.fill.opacity = 0;
  rect.layerEffects = [
    {
      id: createId('lfx'),
      effectId: 'Liquid glass',
      visible: true,
      params: { frost: 27, refract: 50, disperse: 40, shine: 100 },
    },
  ];

  const phone = createLayer('image', 'Image');
  phone.clipDuration = duration;
  phone.transform.width = 551;
  phone.transform.height = 1197;
  phone.transform.tiltX = -38;
  phone.transform.tiltY = 20;
  if (phone.deviceFrame) phone.deviceFrame.enabled = true;

  const group = createLayer('group', 'Group');
  group.clipDuration = duration;
  group.children = [rect, phone];

  return {
    id: createId('shot'),
    name,
    startTime,
    duration,
    colorToken: '--color-asset-layer',
    graded: false,
    layers: [effects, group],
    camera: {
      position: { x: 0, y: 0, z: 1800 },
      target: { x: 0, y: 0, z: 0 },
      animations: [],
      moves: [],
    },
    room: { enabled: true, ambience: 100, environment: 'Studio' },
    lights: [createDefaultLight('Spot')],
  };
}

export function createDefaultComp(name = 'Comp 1'): CompNode {
  return {
    id: createId('comp'),
    kind: 'comp',
    name,
    canvasPosition: { x: 0, y: 0 },
    preset: 'Landscape',
    width: 1920,
    height: 1080,
    aspectLocked: false,
    fps: 30,
    lensMm: 39,
    background: { type: 'color', hex: '000102' },
    shots: [createDefaultShot('Shot 1', 0, 4.5)],
    markers: [],
  };
}

export function createProjectDocument(id = createId('proj'), name = 'Untitled project'): ProjectDocument {
  const now = new Date().toISOString();
  return {
    id,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    name,
    workspaceId: 'local-workspace',
    folderId: null,
    starred: false,
    createdAt: now,
    updatedAt: now,
    canvas: {
      zoom: 0.2,
      pan: { x: 0, y: 0 },
      layoutGridSize: 10,
      layoutGridVisible: false,
      looseLayers: [],
      comps: [createEmptyComp('Comp 1')],
    },
    assets: {},
    comments: [],
  };
}
