import { isArrangeActive } from '@/lib/layer-tree-ops';
import type { AnimatableProperty, LayerNode, PresetAnimation, EasingPresetName } from '@/model/project-document';

export interface AnimMenuOption {
  property: AnimatableProperty;
  label: string;
  initialValues?: Record<string, number | string>;
}

export const ALL_17_EASINGS: readonly EasingPresetName[] = [
  'Hold', 'Linear', 'Ease in', 'Ease out', 'Ease in and out', 'Ease in expo', 'Ease out expo',
  'Ease in back', 'Ease out back', 'Ease in and out back', 'Cut through', 'Custom bezier',
  'Gentle', 'Quick', 'Bouncy', 'Slow', 'Custom spring',
];

export const SPRING_NAMES = new Set<string>(['Gentle', 'Quick', 'Bouncy', 'Slow', 'Custom spring']);
export const SLIDE_DIRECTIONS = ['Slide up', 'Slide down', 'Slide left', 'Slide right'] as const;

export function getAnimOptionsForLayer(layer: LayerNode): AnimMenuOption[] {
  if (layer.type === 'effects') {
    return [
      { property: 'opacity', label: 'Opacity' },
      ...(layer.adjustmentEffects ?? []).map((fx) => ({
        property: 'wiggle' as const,
        label: `Wiggle ${fx.effectId.toLowerCase()} mix`,
        initialValues: { target: `${fx.effectId} mix`, amount: 25, hz: 2 },
      })),
    ];
  }
  if (layer.type === 'cloner') {
    return [
      { property: 'position', label: 'Position' }, { property: 'rotation', label: 'Rotation' },
      { property: 'tilt', label: 'Tilt' }, { property: 'scale', label: 'Scale' },
      { property: 'opacity', label: 'Opacity' }, { property: 'arrange', label: 'Arrange' },
      { property: 'effectors', label: 'Effectors' }, { property: 'sweep', label: 'Sweep' },
      { property: 'followPath', label: 'Follow path' }, { property: 'wiggle', label: 'Wiggle' },
    ];
  }
  if (layer.type === 'frame') {
    const arrangeOn = isArrangeActive(layer);
    return [
      { property: 'position', label: 'Position' },
      { property: 'rotation', label: 'Rotation' },
      { property: 'tilt', label: 'Tilt' },
      { property: 'scale', label: 'Scale' },
      { property: 'opacity', label: 'Opacity' },
      { property: 'size', label: 'Size' },
      { property: 'followPath', label: 'Follow path' },
      { property: 'wiggle', label: 'Wiggle' },
      ...(arrangeOn
        ? [
            { property: 'arrange' as const, label: 'Arrange' },
            { property: 'effectors' as const, label: 'Effectors' },
          ]
        : []),
      { property: 'morphInto', label: 'Morph into' },
      { property: 'appearance', label: 'Appearance' },
    ];
  }
  if (layer.type === 'group') {
    return [
      { property: 'position', label: 'Position' }, { property: 'rotation', label: 'Rotation' },
      { property: 'tilt', label: 'Tilt' }, { property: 'scale', label: 'Scale' },
      { property: 'opacity', label: 'Opacity' }, { property: 'wiggle', label: 'Wiggle' },
      { property: 'followPath', label: 'Follow path' },
      { property: 'maskSweep', label: 'Mask sweep' }, { property: 'morphInto', label: 'Morph into' },
    ];
  }
  if (layer.type === 'text') {
    return [
      { property: 'position', label: 'Position' }, { property: 'rotation', label: 'Rotation' },
      { property: 'tilt', label: 'Tilt' }, { property: 'scale', label: 'Scale' },
      { property: 'opacity', label: 'Opacity' }, { property: 'followPath', label: 'Follow path' },
      { property: 'wiggle', label: 'Wiggle' }, { property: 'shimmer', label: 'Shimmer' },
      { property: 'emphasis', label: 'Emphasis' }, { property: 'counter', label: 'Counter' },
      { property: 'changeText', label: 'Change text' }, { property: 'morphInto', label: 'Morph into' },
      { property: 'text', label: 'Text style' },
    ];
  }
  if (layer.type === 'image' || layer.type === 'video') {
    return [
      { property: 'position', label: 'Position' }, { property: 'rotation', label: 'Rotation' },
      { property: 'tilt', label: 'Tilt' }, { property: 'scale', label: 'Scale' },
      { property: 'opacity', label: 'Opacity' }, { property: 'followPath', label: 'Follow path' },
      { property: 'wiggle', label: 'Wiggle' }, { property: 'morphInto', label: 'Morph into' },
      { property: 'appearance', label: 'Appearance' },
    ];
  }
  return [
    { property: 'position', label: 'Position' }, { property: 'rotation', label: 'Rotation' },
    { property: 'tilt', label: 'Tilt' }, { property: 'scale', label: 'Scale' },
    { property: 'opacity', label: 'Opacity' }, { property: 'size', label: 'Size' },
    { property: 'followPath', label: 'Follow path' }, { property: 'wiggle', label: 'Wiggle' },
    { property: 'morphInto', label: 'Morph into' }, { property: 'appearance', label: 'Appearance' },
  ];
}

export function getPresetOptions(layer: LayerNode, slot: 'entrance' | 'exit'): PresetAnimation['preset'][] {
  if (layer.type === 'text') {
    return slot === 'entrance'
      ? ['Fade', 'Blur', 'Slide', 'Focus', 'Rack Focus', 'Wipe', 'Typewriter']
      : ['Fade', 'Blur', 'Slide', 'Focus', 'Rack Focus', 'Wipe'];
  }
  if (layer.type === 'group' || layer.type === 'frame' || layer.type === 'cloner' || layer.type === 'effects') return ['Fade', 'Slide', 'Float', 'Scale', 'Wipe'];
  if (layer.type === 'image' || layer.type === 'video') return ['Fade', 'Slide', 'Float', 'Scale', 'Wipe', 'Rack Focus'];
  return ['Fade', 'Slide', 'Float', 'Wipe', 'Rack Focus'];
}
