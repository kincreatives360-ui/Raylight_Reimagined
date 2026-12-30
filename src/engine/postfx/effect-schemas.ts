import type { PostEffectId } from '@/model/project-document';

export type EffectParamControl =
  | { kind: 'scrub'; key: string; label: string; unit?: string; defaultValue: number; min: number; max: number; step?: number; animatable?: boolean }
  | { kind: 'select'; key: string; label: string; options: string[]; defaultValue: string }
  | { kind: 'color'; key: string; label: string; defaultValue: string }
  | { kind: 'switch'; key: string; label: string; defaultValue: boolean };

export interface PostEffectSchema {
  id: PostEffectId;
  params: EffectParamControl[];
}

/**
 * Complete empirically extracted parameter schemas for all 34 Raylight Post-FX
 * (from 05-engines/EFFECTS-AND-SHADERS-CATALOG.md §1).
 */
export const POST_EFFECT_SCHEMAS: Record<PostEffectId, PostEffectSchema> = {
  'Color grade': {
    id: 'Color grade',
    params: [
      { kind: 'scrub', key: 'exposure', label: 'Exposure', defaultValue: 0, min: -5, max: 5, step: 0.05, animatable: true },
      { kind: 'scrub', key: 'saturation', label: 'Saturation', unit: '%', defaultValue: 100, min: 0, max: 200, animatable: true },
      {
        kind: 'select',
        key: 'look',
        label: 'Look',
        options: [
          'None',
          'Cinema',
          'Dense print',
          'Premiere',
          'Vivid',
          'Soft cinema',
          'Warm film',
          'Golden hour',
          'Desert',
          'Velvet',
          'Teal & orange',
          'Arctic',
          'Overcast',
          'Cold war',
          'Night streets',
          'Neon noir',
          'Sodium',
          'Airy scan',
          'Warm scan',
          'Faded print',
          'Cool matte',
          'Drama',
          'Bleach bypass',
          'Silver',
          'Soft mono',
        ],
        defaultValue: 'None',
      },
    ],
  },
  'Depth of field': {
    id: 'Depth of field',
    params: [
      { kind: 'select', key: 'focusOn', label: 'Focus on', options: ['A point', 'Selected layer'], defaultValue: 'A point' },
      { kind: 'scrub', key: 'aperture', label: 'Aperture', unit: 'f/', defaultValue: 0.7, min: 0.1, max: 16, step: 0.1, animatable: true },
      { kind: 'select', key: 'bokeh', label: 'Bokeh', options: ['Spherical', 'Hexagonal', 'Anamorphic'], defaultValue: 'Spherical' },
      { kind: 'scrub', key: 'depth', label: 'Depth', defaultValue: 1.81, min: 0, max: 10, step: 0.05, animatable: true },
    ],
  },
  Bloom: {
    id: 'Bloom',
    params: [
      { kind: 'select', key: 'style', label: 'Style', options: ['Classic', 'Deep'], defaultValue: 'Classic' },
      { kind: 'scrub', key: 'intensity', label: 'Intensity', defaultValue: 1, min: 0, max: 5, step: 0.05, animatable: true },
      { kind: 'scrub', key: 'threshold', label: 'Threshold', unit: '%', defaultValue: 85, min: 0, max: 100, animatable: true },
    ],
  },
  Vignette: {
    id: 'Vignette',
    params: [
      { kind: 'scrub', key: 'intensity', label: 'Intensity', unit: '%', defaultValue: 83, min: 0, max: 100, animatable: true },
    ],
  },
  'Color split': {
    id: 'Color split',
    params: [
      { kind: 'select', key: 'mode', label: 'Mode', options: ['Lens', 'Split'], defaultValue: 'Lens' },
      { kind: 'scrub', key: 'amount', label: 'Amount', defaultValue: 13.5, min: 0, max: 100, step: 0.5, animatable: true },
      { kind: 'scrub', key: 'softness', label: 'Softness', unit: '%', defaultValue: 0, min: 0, max: 100, animatable: true },
    ],
  },
  'Edge fade': {
    id: 'Edge fade',
    params: [
      { kind: 'color', key: 'color', label: 'Color', defaultValue: '000102' },
      { kind: 'scrub', key: 'insetTop', label: 'Top', unit: '%', defaultValue: 0, min: 0, max: 100 },
      { kind: 'scrub', key: 'insetBottom', label: 'Bottom', unit: '%', defaultValue: 78, min: 0, max: 100 },
    ],
  },
  'Motion blur': {
    id: 'Motion blur',
    params: [
      { kind: 'scrub', key: 'shutter', label: 'Shutter', unit: '°', defaultValue: 180, min: 0, max: 360, animatable: true },
      { kind: 'scrub', key: 'samples', label: 'Samples', defaultValue: 16, min: 4, max: 32 },
    ],
  },
  Glow: {
    id: 'Glow',
    params: [
      { kind: 'scrub', key: 'threshold', label: 'Threshold', unit: '%', defaultValue: 60, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'radius', label: 'Radius', unit: 'px', defaultValue: 40, min: 0, max: 200, animatable: true },
      { kind: 'scrub', key: 'intensity', label: 'Intensity', unit: '×', defaultValue: 1, min: 0, max: 5, step: 0.1, animatable: true },
    ],
  },
  Blur: {
    id: 'Blur',
    params: [
      { kind: 'scrub', key: 'radius', label: 'Radius', unit: 'px', defaultValue: 12, min: 0, max: 200, animatable: true },
    ],
  },
  'Film grain': {
    id: 'Film grain',
    params: [
      { kind: 'select', key: 'stock', label: 'Stock', options: ['Tungsten 500', 'Daylight 250', 'Fine 100'], defaultValue: 'Tungsten 500' },
      { kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 35, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'size', label: 'Size', defaultValue: 1.75, min: 0.5, max: 5, step: 0.05 },
    ],
  },
  'Lens distortion': {
    id: 'Lens distortion',
    params: [
      { kind: 'select', key: 'mode', label: 'Mode', options: ['Pinch', 'Barrel'], defaultValue: 'Pinch' },
      { kind: 'scrub', key: 'strength', label: 'Strength', unit: '°', defaultValue: 90, min: 0, max: 180, animatable: true },
    ],
  },
  'Stop motion': {
    id: 'Stop motion',
    params: [
      { kind: 'select', key: 'rate', label: 'Rate', options: ['On 2s (15 fps)', 'On 3s (10 fps)', 'On 4s (7.5 fps)'], defaultValue: 'On 3s (10 fps)' },
    ],
  },
  Atmosphere: {
    id: 'Atmosphere',
    params: [
      { kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'fog', label: 'Fog', unit: '%', defaultValue: 50, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'mist', label: 'Mist', unit: '%', defaultValue: 20, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'haze', label: 'Haze', unit: '%', defaultValue: 25, min: 0, max: 100, animatable: true },
      { kind: 'color', key: 'color', label: 'Color', defaultValue: '000102' },
    ],
  },
  Glitch: {
    id: 'Glitch',
    params: [
      { kind: 'scrub', key: 'intensity', label: 'Intensity', unit: '%', defaultValue: 50, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'speed', label: 'Speed', defaultValue: 1, min: 0, max: 10, step: 0.1, animatable: true },
    ],
  },
  Ghost: {
    id: 'Ghost',
    params: [
      { kind: 'scrub', key: 'opacity', label: 'Opacity', unit: '%', defaultValue: 8, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'offset', label: 'Offset', defaultValue: 6, min: 0, max: 40, animatable: true },
      { kind: 'scrub', key: 'blur', label: 'Blur', defaultValue: 3, min: 0, max: 30, animatable: true },
    ],
  },
  Fisheye: {
    id: 'Fisheye',
    params: [
      { kind: 'scrub', key: 'distortion', label: 'Distortion', unit: '%', defaultValue: 45, min: 0, max: 100, animatable: true },
    ],
  },
  'Gradient map': {
    id: 'Gradient map',
    params: [
      { kind: 'select', key: 'preset', label: 'Preset', options: ['Sunwash', 'Cyanotype', 'Infrared', 'Ember', 'Moss'], defaultValue: 'Sunwash' },
      { kind: 'scrub', key: 'blend', label: 'Blend', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'shift', label: 'Shift', unit: '%', defaultValue: 0, min: -100, max: 100, animatable: true },
      { kind: 'scrub', key: 'spread', label: 'Spread', unit: '%', defaultValue: 100, min: 10, max: 200, animatable: true },
    ],
  },
  Displace: {
    id: 'Displace',
    params: [
      { kind: 'scrub', key: 'amount', label: 'Amount', unit: 'px', defaultValue: 40, min: 0, max: 200, animatable: true },
      { kind: 'scrub', key: 'direction', label: 'Direction', unit: '°', defaultValue: 0, min: -180, max: 180, animatable: true },
    ],
  },
  Glass: {
    id: 'Glass',
    params: [
      { kind: 'scrub', key: 'bend', label: 'Bend', unit: 'px', defaultValue: 30, min: 0, max: 150, animatable: true },
      { kind: 'scrub', key: 'softness', label: 'Softness', unit: 'px', defaultValue: 6, min: 0, max: 50, animatable: true },
      { kind: 'scrub', key: 'shine', label: 'Shine', unit: '×', defaultValue: 0.35, min: 0, max: 2, step: 0.05, animatable: true },
    ],
  },
  Transform: {
    id: 'Transform',
    params: [
      { kind: 'scrub', key: 'x', label: 'X', unit: 'px', defaultValue: 0, min: -1920, max: 1920, animatable: true },
      { kind: 'scrub', key: 'y', label: 'Y', unit: 'px', defaultValue: 0, min: -1080, max: 1080, animatable: true },
      { kind: 'scrub', key: 'scale', label: 'Scale', unit: '×', defaultValue: 1, min: 0.1, max: 5, step: 0.05, animatable: true },
      { kind: 'scrub', key: 'rotation', label: 'Rotation', unit: '°', defaultValue: 0, min: -360, max: 360, animatable: true },
    ],
  },
  'Streak blur': {
    id: 'Streak blur',
    params: [
      { kind: 'scrub', key: 'length', label: 'Length', unit: 'px', defaultValue: 24, min: 0, max: 200, animatable: true },
      { kind: 'scrub', key: 'direction', label: 'Direction', unit: '°', defaultValue: 0, min: -180, max: 180, animatable: true },
    ],
  },
  Levels: {
    id: 'Levels',
    params: [
      { kind: 'scrub', key: 'black', label: 'Black point', unit: '%', defaultValue: 0, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'white', label: 'White point', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'midtones', label: 'Midtones', unit: '×', defaultValue: 1, min: 0.1, max: 4, step: 0.05, animatable: true },
    ],
  },
  Tint: {
    id: 'Tint',
    params: [
      { kind: 'color', key: 'darks', label: 'Darks', defaultValue: '000000' },
      { kind: 'color', key: 'lights', label: 'Lights', defaultValue: '7CC4FF' },
      { kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true },
    ],
  },
  Fill: {
    id: 'Fill',
    params: [
      { kind: 'color', key: 'color', label: 'Color', defaultValue: 'FFFFFF' },
      { kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true },
    ],
  },
  Brightness: {
    id: 'Brightness',
    params: [{ kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 125, min: 0, max: 300, animatable: true }],
  },
  Contrast: {
    id: 'Contrast',
    params: [{ kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 125, min: 0, max: 300, animatable: true }],
  },
  Grayscale: {
    id: 'Grayscale',
    params: [{ kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true }],
  },
  'Hue rotate': {
    id: 'Hue rotate',
    params: [{ kind: 'scrub', key: 'angle', label: 'Angle', unit: '°', defaultValue: 90, min: -180, max: 180, animatable: true }],
  },
  Invert: {
    id: 'Invert',
    params: [{ kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true }],
  },
  Saturate: {
    id: 'Saturate',
    params: [{ kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 200, min: 0, max: 400, animatable: true }],
  },
  Sepia: {
    id: 'Sepia',
    params: [{ kind: 'scrub', key: 'amount', label: 'Amount', unit: '%', defaultValue: 100, min: 0, max: 100, animatable: true }],
  },
  Channels: {
    id: 'Channels',
    params: [
      { kind: 'select', key: 'red', label: 'Red', options: ['Red', 'Green', 'Blue', 'Alpha', 'Zero', 'One'], defaultValue: 'Red' },
      { kind: 'select', key: 'green', label: 'Green', options: ['Red', 'Green', 'Blue', 'Alpha', 'Zero', 'One'], defaultValue: 'Green' },
      { kind: 'select', key: 'blue', label: 'Blue', options: ['Red', 'Green', 'Blue', 'Alpha', 'Zero', 'One'], defaultValue: 'Blue' },
    ],
  },
  'RGB split': {
    id: 'RGB split',
    params: [
      { kind: 'scrub', key: 'distance', label: 'Distance', unit: 'px', defaultValue: 6, min: 0, max: 80, animatable: true },
      { kind: 'scrub', key: 'direction', label: 'Direction', unit: '°', defaultValue: 0, min: -180, max: 180, animatable: true },
    ],
  },
  'Gradient wipe': {
    id: 'Gradient wipe',
    params: [
      { kind: 'scrub', key: 'completion', label: 'Completion', unit: '%', defaultValue: 0, min: 0, max: 100, animatable: true },
      { kind: 'scrub', key: 'softness', label: 'Softness', unit: '%', defaultValue: 10, min: 0, max: 100, animatable: true },
      { kind: 'switch', key: 'brightFirst', label: 'Bright first', defaultValue: false },
    ],
  },
};
