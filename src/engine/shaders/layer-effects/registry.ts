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
