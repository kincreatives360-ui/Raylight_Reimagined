export type ElementCategoryId =
  | 'Icons'
  | 'Components'
  | 'SFX'
  | 'Music'
  | 'Shaders'
  | 'Shapes'
  | 'Media'
  | 'Brand';

export const ELEMENT_CATEGORIES: readonly ElementCategoryId[] = [
  'Icons',
  'Components',
  'SFX',
  'Music',
  'Shaders',
  'Shapes',
  'Media',
  'Brand',
] as const;

export const ICON_PACKS = [
  'Lucide',
  'Tabler',
  'Hugeicons',
  'Material',
  'Phosphor',
  'Heroicons',
  'BoxIcons',
  'Bootstrap',
  'Remix',
] as const;

export const SHAPE_ITEMS = [
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'polygon', label: 'Polygon' },
  { id: 'line', label: 'Line' },
  { id: 'arrow', label: 'Arrow' },
] as const;
