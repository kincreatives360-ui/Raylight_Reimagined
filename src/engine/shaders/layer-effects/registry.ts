import type { EffectParamControl } from '@/engine/postfx/effect-schemas';
import type { LayerType, PerLayerEffectId } from '@/model/project-document';

export interface PerLayerEffectSpec {
  id: PerLayerEffectId;
  defaults: Record<string, number | string | boolean>;
  params: EffectParamControl[];
}

/**
 * Complete registry of all 15 empirically observed Raylight per-layer effects
 * with full reference defaults and inspector parameter controls.
 */
export const PER_LAYER_EFFECTS: readonly PerLayerEffectSpec[] = [
  {
    id: 'Liquid glass',
    defaults: {
      frost: 8,
      refract: 50,
      disperse: 40,
      shine: 100,
      sheenThickness: 3.5,
      specular: 1.55,
      depth: 95,
      curvature: 50,
      bend: 40,
      bendWidth: 12,
      sheenAngle: -45,
      glow: 15,
      veil: 0,
    },
    params: [
      { kind: 'scrub', key: 'frost', label: 'Frost', defaultValue: 8, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'refract', label: 'Refract', unit: '%', defaultValue: 50, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'disperse', label: 'Disperse', unit: '%', defaultValue: 40, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'shine', label: 'Shine', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'sheenThickness', label: 'Sheen thickness', unit: 'px', defaultValue: 3.5, min: 1, max: 10, step: 0.5, animatable: true },
      { kind: 'scrub', key: 'specular', label: 'Specular', defaultValue: 1.55, min: 0, max: 2.5, step: 0.05, animatable: true },
      { kind: 'scrub', key: 'depth', label: 'Depth', unit: '%', defaultValue: 95, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'curvature', label: 'Curvature', unit: '%', defaultValue: 50, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'bend', label: 'Edge bend', unit: '%', defaultValue: 40, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'bendWidth', label: 'Bend width', unit: '%', defaultValue: 12, min: 5, max: 60, animatable: true },
      { kind: 'scrub', key: 'sheenAngle', label: 'Sheen angle', unit: '°', defaultValue: -45, min: -180, max: 180, animatable: true },
      { kind: 'scrub', key: 'glow', label: 'Inner glow', unit: '%', defaultValue: 15, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'veil', label: 'Veil', unit: '%', defaultValue: 0, min: 0, max: 100, animatable: true },
    ],
  },
  {
    id: 'Liquid metal',
    defaults: {
      colorTint: 'FFFFFF',
      speed: 1,
      repetition: 2,
      contour: 0.4,
      distortion: 0.07,
      softness: 0.1,
      angle: 70,
      shiftRed: 0.3,
      shiftBlue: 0.3,
      scale: 1,
    },
    params: [
      { kind: 'color', key: 'colorTint', label: 'Tint', defaultValue: 'FFFFFF' },
      { kind: 'scrub', key: 'speed', label: 'Speed', defaultValue: 1, min: 0, max: 5, step: 0.05, animatable: true },
      { kind: 'scrub', key: 'repetition', label: 'Repetition', defaultValue: 2, min: 1, max: 10, step: 0.05, animatable: true },
      { kind: 'scrub', key: 'contour', label: 'Contour', defaultValue: 0.4, min: 0, max: 1, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'distortion', label: 'Distortion', defaultValue: 0.07, min: 0, max: 1, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'softness', label: 'Softness', defaultValue: 0.1, min: 0, max: 1, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'angle', label: 'Angle', unit: '°', defaultValue: 70, min: -360, max: 360, step: 1, animatable: true },
      { kind: 'scrub', key: 'shiftRed', label: 'Shift red', defaultValue: 0.3, min: -1, max: 1, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'shiftBlue', label: 'Shift blue', defaultValue: 0.3, min: -1, max: 1, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'scale', label: 'Scale', defaultValue: 1, min: 0.1, max: 4, step: 0.05, animatable: true },
    ],
  },
  {
    id: 'Heatmap',
    defaults: {
      colorBack: '000000',
      colorCount: 7,
      speed: 1,
      contour: 0.5,
      angle: 0,
      noise: 0,
      innerGlow: 0.5,
      outerGlow: 0.5,
      scale: 0.75,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
      color1: '112069',
      color2: '1F3CA3',
      color3: '3265E7',
      color4: '6BD8FF',
      color5: 'FFE77A',
      color6: 'FF9A1F',
      color7: 'FF4D00',
      color8: '9933CC',
      color9: 'CC3399',
      color10: 'CC3333',
    },
    params: [
      { kind: 'color', key: 'colorBack', label: 'Base color', defaultValue: '000000' },
      { kind: 'scrub', key: 'colorCount', label: 'Color count', defaultValue: 7, min: 1, max: 10, step: 1, animatable: false },
      { kind: 'scrub', key: 'speed', label: 'Speed', defaultValue: 1, min: 0, max: 10, step: 0.05, animatable: true },
      { kind: 'scrub', key: 'contour', label: 'Contour', defaultValue: 0.5, min: 0, max: 3, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'angle', label: 'Angle', unit: '°', defaultValue: 0, min: -360, max: 360, step: 1, animatable: true },
      { kind: 'scrub', key: 'noise', label: 'Noise', defaultValue: 0, min: 0, max: 2, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'innerGlow', label: 'Inner glow', defaultValue: 0.5, min: 0, max: 3, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'outerGlow', label: 'Outer glow', defaultValue: 0.5, min: 0, max: 3, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'scale', label: 'Scale', defaultValue: 0.75, min: 0.05, max: 8, step: 0.05, animatable: true },
      { kind: 'scrub', key: 'rotation', label: 'Rotation', unit: '°', defaultValue: 0, min: -360, max: 360, step: 1, animatable: true },
      { kind: 'scrub', key: 'offsetX', label: 'Offset X', defaultValue: 0, min: -1, max: 1, step: 0.01, animatable: true },
      { kind: 'scrub', key: 'offsetY', label: 'Offset Y', defaultValue: 0, min: -1, max: 1, step: 0.01, animatable: true },
      { kind: 'color', key: 'color1', label: 'Color 1', defaultValue: '112069' },
      { kind: 'color', key: 'color2', label: 'Color 2', defaultValue: '1F3CA3' },
      { kind: 'color', key: 'color3', label: 'Color 3', defaultValue: '3265E7' },
      { kind: 'color', key: 'color4', label: 'Color 4', defaultValue: '6BD8FF' },
      { kind: 'color', key: 'color5', label: 'Color 5', defaultValue: 'FFE77A' },
      { kind: 'color', key: 'color6', label: 'Color 6', defaultValue: 'FF9A1F' },
      { kind: 'color', key: 'color7', label: 'Color 7', defaultValue: 'FF4D00' },
      { kind: 'color', key: 'color8', label: 'Color 8', defaultValue: '9933CC' },
      { kind: 'color', key: 'color9', label: 'Color 9', defaultValue: 'CC3399' },
      { kind: 'color', key: 'color10', label: 'Color 10', defaultValue: 'CC3333' },
    ],
  },
  {
    id: 'Surface shader',
    defaults: {
      preset: 'Liquid holo',
      speed: '1×',
      repetition: 200,
      contour: 71,
      distortion: 7,
      intensity: 20,
      angle: 70,
      polish: 90,
      phase: 256,
    },
    params: [
      {
        kind: 'select',
        key: 'preset',
        label: 'Shader',
        options: [
          'Liquid holo',
          'Ruby',
          'Black ice',
          'Molten gold',
          'Prism glass',
          'Gem smoke',
          'Pearl',
          'Neon',
          'Water',
          'Fluted glass',
          'Satin nickel',
          'Opal foil',
          'Polarizer',
          'Indigo glaze',
          'Flux lines',
          'Facet',
        ],
        defaultValue: 'Liquid holo',
      },
      {
        kind: 'select',
        key: 'speed',
        label: 'Speed',
        options: ['Still', '0.5×', '1×', '1.5×', '2×'],
        defaultValue: '1×',
      },
      { kind: 'scrub', key: 'repetition', label: 'Repetition', unit: '%', defaultValue: 200, min: 50, max: 800, animatable: true },
      { kind: 'scrub', key: 'contour', label: 'Contour', unit: '%', defaultValue: 71, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'distortion', label: 'Distortion', unit: '%', defaultValue: 7, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'intensity', label: 'Intensity', unit: '%', defaultValue: 20, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'angle', label: 'Angle', unit: '°', defaultValue: 70, min: -180, max: 180, animatable: true },
      { kind: 'scrub', key: 'polish', label: 'Polish', unit: '%', defaultValue: 90, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'phase', label: 'Phase', unit: '°', defaultValue: 256, min: 0, max: 360, animatable: true },
    ],
  },
  {
    id: 'Shadow',
    defaults: { mode: 'Drop', x: 0, y: 8, blur: 24, spread: 0, color: '000000', opacity: 45 },
    params: [
      { kind: 'select', key: 'mode', label: 'Mode', options: ['Drop', 'Inner'], defaultValue: 'Drop' },
      { kind: 'color', key: 'color', label: 'Color', defaultValue: '000000' },
      { kind: 'scrub', key: 'opacity', label: 'Opacity', unit: '%', defaultValue: 45, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'x', label: 'Offset X', defaultValue: 0, min: -200, max: 200, animatable: true },
      { kind: 'scrub', key: 'y', label: 'Offset Y', defaultValue: 8, min: -200, max: 200, animatable: true },
      { kind: 'scrub', key: 'blur', label: 'Blur', unit: 'px', defaultValue: 24, min: 0, max: 200, animatable: true },
      { kind: 'scrub', key: 'spread', label: 'Spread', unit: 'px', defaultValue: 0, min: -60, max: 120, animatable: true },
    ],
  },
  {
    id: 'Glow',
    defaults: { mode: 'Edge', blur: 64, intensity: 1, blend: 'Add', color: '1651FD' },
    params: [
      { kind: 'select', key: 'mode', label: 'Mode', options: ['Edge', 'Fill'], defaultValue: 'Edge' },
      { kind: 'scrub', key: 'blur', label: 'Blur', unit: 'px', defaultValue: 64, min: 0, max: 250, animatable: true },
      { kind: 'scrub', key: 'intensity', label: 'Intensity', defaultValue: 1, min: 0, max: 5, step: 0.1, animatable: true },
      { kind: 'select', key: 'blend', label: 'Blend', options: ['Add', 'Normal'], defaultValue: 'Add' },
      { kind: 'color', key: 'color', label: 'Color', defaultValue: '1651FD' },
    ],
  },
  {
    id: 'Bloom',
    defaults: { intensity: 1, radius: 120, threshold: 0, color: 'FFFFFF', shape: 'Soft' },
    params: [
      { kind: 'scrub', key: 'intensity', label: 'Intensity', defaultValue: 1, min: 0, max: 5, step: 0.1, animatable: true },
      { kind: 'scrub', key: 'radius', label: 'Radius', unit: 'px', defaultValue: 120, min: 0, max: 400, animatable: true },
      { kind: 'scrub', key: 'threshold', label: 'Threshold', unit: '%', defaultValue: 0, min: 0, max: 100, animatable: true },
      { kind: 'color', key: 'color', label: 'Color', defaultValue: 'FFFFFF' },
      { kind: 'select', key: 'shape', label: 'Shape', options: ['Soft', 'Ring', 'Disc', 'Hexagon', 'Star', 'Streak'], defaultValue: 'Soft' },
    ],
  },
  {
    id: 'Backdrop blur',
    defaults: { mode: 'Uniform', radius: 24 },
    params: [
      { kind: 'select', key: 'mode', label: 'Mode', options: ['Uniform', 'Progressive'], defaultValue: 'Uniform' },
      { kind: 'scrub', key: 'radius', label: 'Blur', unit: 'px', defaultValue: 24, min: 0, max: 160, animatable: true },
    ],
  },
  {
    id: 'Backdrop filters',
    defaults: { brightness: 125, contrast: 100, saturate: 120 },
    params: [
      { kind: 'scrub', key: 'brightness', label: 'Brightness', unit: '%', defaultValue: 125, min: 0, max: 300, animatable: true },
      { kind: 'scrub', key: 'contrast', label: 'Contrast', unit: '%', defaultValue: 100, min: 0, max: 300, animatable: true },
      { kind: 'scrub', key: 'saturate', label: 'Saturate', unit: '%', defaultValue: 120, min: 0, max: 300, animatable: true },
    ],
  },
  {
    id: 'Layer blur',
    defaults: { mode: 'Uniform', radius: 16, angle: 0 },
    params: [
      { kind: 'select', key: 'mode', label: 'Mode', options: ['Uniform', 'Progressive', 'Directional', 'Radial'], defaultValue: 'Uniform' },
      { kind: 'scrub', key: 'radius', label: 'Blur', unit: 'px', defaultValue: 16, min: 0, max: 160, animatable: true },
      { kind: 'scrub', key: 'angle', label: 'Angle', unit: '°', defaultValue: 0, min: -180, max: 180, animatable: true },
    ],
  },
  {
    id: 'Warp',
    defaults: { mode: 'Bulge', amount: 50, size: 39 },
    params: [
      { kind: 'select', key: 'mode', label: 'Mode', options: ['Bulge', 'Ripple', 'Bend', 'Curl'], defaultValue: 'Bulge' },
      { kind: 'scrub', key: 'amount', label: 'Force', unit: '%', defaultValue: 50, min: -100, max: 100, animatable: true },
      { kind: 'scrub', key: 'size', label: 'Size', defaultValue: 39, min: 5, max: 100, animatable: true },
    ],
  },
  {
    id: 'Fabric',
    defaults: { material: 'Cotton', folds: 6, depth: 30, speed: 1, wind: 25 },
    params: [
      { kind: 'select', key: 'material', label: 'Material', options: ['Silk', 'Cotton', 'Canvas'], defaultValue: 'Cotton' },
      { kind: 'scrub', key: 'folds', label: 'Folds', defaultValue: 6, min: 1, max: 20, animatable: true },
      { kind: 'scrub', key: 'depth', label: 'Depth', unit: '%', defaultValue: 30, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'wind', label: 'Wind', unit: '%', defaultValue: 25, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'speed', label: 'Speed', unit: '×', defaultValue: 1, min: 0, max: 5, step: 0.1 },
    ],
  },
  {
    id: 'Screen',
    defaults: { type: 'LCD', pixelSize: 4, grid: 100, scanlines: 40 },
    params: [
      { kind: 'select', key: 'type', label: 'Type', options: ['LCD', 'OLED', 'CRT', 'LED'], defaultValue: 'LCD' },
      { kind: 'scrub', key: 'pixelSize', label: 'Pixel', unit: 'px', defaultValue: 4, min: 1, max: 24, animatable: true },
      { kind: 'scrub', key: 'grid', label: 'Grid', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'scanlines', label: 'Scanlines', unit: '%', defaultValue: 40, min: 0, max: 100, animatable: true },
    ],
  },
  {
    id: 'Agent glow',
    defaults: { intensity: 100, speed: 1, spread: 40, color: '0085F1' },
    params: [
      { kind: 'scrub', key: 'intensity', label: 'Intensity', unit: '%', defaultValue: 100, min: 0, max: 200, animatable: true },
      { kind: 'scrub', key: 'speed', label: 'Speed', unit: '×', defaultValue: 1, min: 0, max: 5, step: 0.1 },
      { kind: 'scrub', key: 'spread', label: 'Spread', unit: 'px', defaultValue: 40, min: 4, max: 180, animatable: true },
      { kind: 'color', key: 'color', label: 'Color', defaultValue: '0085F1' },
    ],
  },
  {
    id: 'Filters',
    defaults: { brightness: 125, contrast: 100, saturate: 100, hueRotate: 0 },
    params: [
      { kind: 'scrub', key: 'brightness', label: 'Brightness', unit: '%', defaultValue: 125, min: 0, max: 300, animatable: true },
      { kind: 'scrub', key: 'contrast', label: 'Contrast', unit: '%', defaultValue: 100, min: 0, max: 300, animatable: true },
      { kind: 'scrub', key: 'saturate', label: 'Saturate', unit: '%', defaultValue: 100, min: 0, max: 300, animatable: true },
      { kind: 'scrub', key: 'hueRotate', label: 'Hue', unit: '°', defaultValue: 0, min: -180, max: 180, animatable: true },
    ],
  },
  {
    id: 'Spectrum',
    defaults: { preset: 'Retro Pop', angle: 0, repeats: 0.6, offset: 0, flow: 0, amount: 100 },
    params: [
      {
        kind: 'select',
        key: 'preset',
        label: 'Preset',
        options: ['Retro Pop', 'Sage', 'Blush', 'Deep Space', 'Electric', 'Ultraviolet', 'Lagoon', 'Sunset', 'Pride Rainbow', 'Candy'],
        defaultValue: 'Retro Pop',
      },
      { kind: 'scrub', key: 'angle', label: 'Angle', unit: '°', defaultValue: 0, min: -180, max: 180, animatable: true },
      { kind: 'scrub', key: 'repeats', label: 'Repeats', defaultValue: 0.6, min: 0.1, max: 5, step: 0.1, animatable: true },
      { kind: 'scrub', key: 'offset', label: 'Offset', unit: '%', defaultValue: 0, min: -100, max: 100, animatable: true },
      { kind: 'scrub', key: 'flow', label: 'Flow', unit: '/s', defaultValue: 0, min: -5, max: 5, step: 0.1 },
      { kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true },
    ],
  },
  {
    id: 'Trails',
    defaults: { look: 'Motion extract', count: 6, decay: 80, offset: 12 },
    params: [
      { kind: 'select', key: 'look', label: 'Look', options: ['Motion extract', 'Color split', 'Dream', 'Step print', 'Light streaks'], defaultValue: 'Motion extract' },
      { kind: 'scrub', key: 'count', label: 'Length', defaultValue: 6, min: 1, max: 16, animatable: true },
      { kind: 'scrub', key: 'decay', label: 'Fade', unit: '%', defaultValue: 80, min: 10, max: 98, animatable: true },
      { kind: 'scrub', key: 'offset', label: 'Offset', unit: 'px', defaultValue: 12, min: -60, max: 60, animatable: true },
    ],
  },
  {
    id: 'Color grade',
    defaults: { exposure: 0, saturation: 100, look: 'None' },
    params: [
      { kind: 'scrub', key: 'exposure', label: 'Exposure', defaultValue: 0, min: -5, max: 5, step: 0.05, animatable: true },
      { kind: 'scrub', key: 'saturation', label: 'Saturation', unit: '%', defaultValue: 100, min: 0, max: 200, animatable: true },
      {
        kind: 'select',
        key: 'look',
        label: 'Look',
        options: ['None', 'Cinema', 'Dense print', 'Premiere', 'Vivid', 'Warm film', 'Teal & orange', 'Neon noir', 'Bleach bypass', 'Silver'],
        defaultValue: 'None',
      },
    ],
  },
] as const;

export const PER_LAYER_EFFECT_MAP: Record<PerLayerEffectId, PerLayerEffectSpec> = Object.fromEntries(
  PER_LAYER_EFFECTS.map((fx) => [fx.id, fx]),
) as Record<PerLayerEffectId, PerLayerEffectSpec>;

const TEXT_ALLOWED_EFFECTS = new Set<PerLayerEffectId>([
  'Liquid metal',
  'Heatmap',
  'Surface shader',
  'Shadow',
  'Glow',
  'Bloom',
  'Layer blur',
  'Warp',
  'Fabric',
  'Filters',
  'Spectrum',
  'Trails',
]);

/**
 * Returns the exact set of per-layer effects available for a given layer type,
 * matching the live Raylight reference:
 * - Image/Video: 14 effects (`Color grade` replaces `Spectrum`)
 * - Text: 9 effects (excludes Backdrop blur/filters, Liquid glass, Screen, Agent glow, Color grade)
 * - Shapes/Other: 14 effects (excludes `Color grade`)
 */
export function getAvailablePerLayerEffects(layerType: LayerType): readonly PerLayerEffectSpec[] {
  if (layerType === 'text') {
    return PER_LAYER_EFFECTS.filter((fx) => TEXT_ALLOWED_EFFECTS.has(fx.id));
  }
  if (layerType === 'image' || layerType === 'video') {
    return PER_LAYER_EFFECTS.filter((fx) => fx.id !== 'Spectrum');
  }
  return PER_LAYER_EFFECTS.filter((fx) => fx.id !== 'Color grade');
}
