import type { ActiveTool } from '@/stores/editor-ui-store';

export type ToolCategory = 'selection' | 'shape' | 'vector' | 'paint' | 'text' | 'image' | 'stage';

export interface ToolDefinition {
  id: ActiveTool;
  label: string;
  shortcut?: string;
  category: ToolCategory;
  createsLayer: boolean;
  supportsPointerDrag: boolean;
  cursor?: string;
}

/**
 * Single source of truth for all Raylight canvas tools, shortcuts, categories, and cursor affordances.
 */
export const TOOL_DEFINITIONS: readonly ToolDefinition[] = [
  { id: 'select', label: 'Select', shortcut: 'V', category: 'selection', createsLayer: false, supportsPointerDrag: true },
  { id: 'scale', label: 'Scale', shortcut: 'K', category: 'selection', createsLayer: false, supportsPointerDrag: true },
  { id: 'hand', label: 'Hand', shortcut: 'H', category: 'selection', createsLayer: false, supportsPointerDrag: true, cursor: 'grab' },
  { id: 'orbit', label: 'Orbit', shortcut: '⇧F', category: 'stage', createsLayer: false, supportsPointerDrag: true, cursor: 'grab' },
  { id: 'tilt', label: 'Tilt', shortcut: 'Y', category: 'selection', createsLayer: false, supportsPointerDrag: true },
  { id: 'move', label: 'Move', shortcut: 'G', category: 'selection', createsLayer: false, supportsPointerDrag: true, cursor: 'move' },
  { id: 'cut', label: 'Scissors', shortcut: '⇧C', category: 'stage', createsLayer: false, supportsPointerDrag: false },
  { id: 'split', label: 'Split layers', shortcut: 'X', category: 'selection', createsLayer: false, supportsPointerDrag: false },
  { id: 'animate', label: 'Animate', shortcut: '⇧A', category: 'stage', createsLayer: false, supportsPointerDrag: true },
  { id: 'rectangle', label: 'Rectangle', shortcut: 'R', category: 'shape', createsLayer: true, supportsPointerDrag: true, cursor: 'crosshair' },
  { id: 'ellipse', label: 'Ellipse', shortcut: 'O', category: 'shape', createsLayer: true, supportsPointerDrag: true, cursor: 'crosshair' },
  { id: 'polygon', label: 'Polygon', category: 'shape', createsLayer: true, supportsPointerDrag: true, cursor: 'crosshair' },
  { id: 'line', label: 'Line', shortcut: 'L', category: 'shape', createsLayer: true, supportsPointerDrag: true, cursor: 'crosshair' },
  { id: 'arrow', label: 'Arrow', shortcut: '⇧L', category: 'shape', createsLayer: true, supportsPointerDrag: true, cursor: 'crosshair' },
  { id: 'text', label: 'Text', shortcut: 'T', category: 'text', createsLayer: true, supportsPointerDrag: false, cursor: 'crosshair' },
  { id: 'pen', label: 'Pen', shortcut: 'P', category: 'vector', createsLayer: true, supportsPointerDrag: true, cursor: 'crosshair' },
  { id: 'comment', label: 'Comment', shortcut: 'C', category: 'stage', createsLayer: false, supportsPointerDrag: false, cursor: 'crosshair' },
  { id: 'frame', label: 'Frame', shortcut: 'F', category: 'shape', createsLayer: true, supportsPointerDrag: true, cursor: 'crosshair' },
  { id: 'comp', label: 'Comp', shortcut: 'F', category: 'stage', createsLayer: false, supportsPointerDrag: true, cursor: 'crosshair' },
  { id: 'screen', label: 'Screen', shortcut: '⌥F', category: 'stage', createsLayer: false, supportsPointerDrag: true, cursor: 'crosshair' },
  { id: 'effects-layer', label: 'Effects layer', shortcut: 'E', category: 'stage', createsLayer: true, supportsPointerDrag: false },
  { id: 'place-spot', label: 'Spot light', category: 'stage', createsLayer: false, supportsPointerDrag: false, cursor: 'crosshair' },
  { id: 'place-point', label: 'Point light', category: 'stage', createsLayer: false, supportsPointerDrag: false, cursor: 'crosshair' },
  { id: 'place-area', label: 'Area light', category: 'stage', createsLayer: false, supportsPointerDrag: false, cursor: 'crosshair' },
  { id: 'place-sun', label: 'Sun light', category: 'stage', createsLayer: false, supportsPointerDrag: false, cursor: 'crosshair' },
  { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I', category: 'paint', createsLayer: false, supportsPointerDrag: false, cursor: 'crosshair' },
] as const;

const TOOL_MAP = new Map<ActiveTool, ToolDefinition>(
  TOOL_DEFINITIONS.map((def) => [def.id, def]),
);

export function getToolDefinition(id: ActiveTool): ToolDefinition | undefined {
  return TOOL_MAP.get(id);
}

export function getToolCursor(id: ActiveTool): string | undefined {
  return TOOL_MAP.get(id)?.cursor;
}

export function isShapeDrawTool(id: ActiveTool): boolean {
  const def = TOOL_MAP.get(id);
  return Boolean(def && def.category === 'shape' && def.createsLayer);
}
