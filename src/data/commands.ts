export interface CommandDefinition {
  id: string;
  group:
    | 'Project'
    | 'Canvas'
    | 'Playback'
    | 'Timeline'
    | 'Tools'
    | 'Edit'
    | 'Add'
    | 'View'
    | 'Theme'
    | 'Help';
  label: string;
  shortcut?: string;
}

/**
 * All 37 empirically observed Raylight Command Menu entries across all groups.
 */
export const RAYLIGHT_COMMANDS: readonly CommandDefinition[] = [
  // Project (4)
  { id: 'command.new-project', group: 'Project', label: 'New project' },
  { id: 'command.switch-project', group: 'Project', label: 'Switch project' },
  { id: 'command.delete-project', group: 'Project', label: 'Delete project' },
  { id: 'command.export-mp4', group: 'Project', label: 'Export as MP4' },
  // Canvas (3)
  { id: 'command.canvas.go-to-comp', group: 'Canvas', label: 'Go to comp...' },
  { id: 'command.canvas.split-layers', group: 'Canvas', label: 'Split layers', shortcut: 'X' },
  { id: 'command.canvas.back-to-canvas', group: 'Canvas', label: 'Back to canvas', shortcut: 'Esc' },
  // Playback (3)
  { id: 'command.play-pause', group: 'Playback', label: 'Play / Pause', shortcut: 'Space' },
  { id: 'command.go-to-start', group: 'Playback', label: 'Go to start', shortcut: 'Home' },
  { id: 'command.go-to-end', group: 'Playback', label: 'Go to end', shortcut: 'End' },
  // Timeline (3)
  { id: 'command.timeline-zoom-in', group: 'Timeline', label: 'Zoom in', shortcut: '⌘ +' },
  { id: 'command.timeline-zoom-out', group: 'Timeline', label: 'Zoom out', shortcut: '⌘ −' },
  { id: 'command.timeline-fit', group: 'Timeline', label: 'Fit to view', shortcut: '⇧ Z' },
  // Tools (2)
  { id: 'command.tool.select', group: 'Tools', label: 'Select tool', shortcut: 'V' },
  { id: 'command.tool.cut', group: 'Tools', label: 'Cut tool', shortcut: '⇧ C' },
  // Edit (10)
  { id: 'command.split-selected', group: 'Edit', label: 'Split selected at playhead', shortcut: '⌘ B' },
  { id: 'command.split-all', group: 'Edit', label: 'Split everything at playhead', shortcut: '⌘ ⇧ B' },
  { id: 'command.duplicate', group: 'Edit', label: 'Duplicate selection', shortcut: '⌘ D' },
  { id: 'command.delete', group: 'Edit', label: 'Delete selection', shortcut: 'Del' },
  { id: 'command.undo', group: 'Edit', label: 'Undo', shortcut: '⌘ Z' },
  { id: 'command.redo', group: 'Edit', label: 'Redo', shortcut: '⌘ ⇧ Z' },
  { id: 'command.cut', group: 'Edit', label: 'Cut', shortcut: '⌘ X' },
  { id: 'command.copy', group: 'Edit', label: 'Copy', shortcut: '⌘ C' },
  { id: 'command.paste', group: 'Edit', label: 'Paste', shortcut: '⌘ V' },
  { id: 'command.deselect-all', group: 'Edit', label: 'Deselect all', shortcut: 'Esc' },
  // Add (3)
  { id: 'command.add-shot', group: 'Add', label: 'Add shot' },
  { id: 'command.add-text', group: 'Add', label: 'Add text' },
  { id: 'command.add-effects-layer', group: 'Add', label: 'Add effects layer', shortcut: 'E' },
  // View (6)
  { id: 'command.toggle-sidebar', group: 'View', label: 'Hide sidebar' },
  { id: 'command.toggle-timeline', group: 'View', label: 'Hide timeline' },
  { id: 'command.toggle-canvas', group: 'View', label: 'Hide canvas' },
  { id: 'command.toggle-comments', group: 'View', label: 'Hide comments', shortcut: '⌥C' },
  { id: 'command.toggle-preview-mode', group: 'View', label: 'Enter preview mode' },
  { id: 'command.toggle-agent-view', group: 'View', label: 'Enter agent view' },
  { id: 'command.ws-agents', group: 'View', label: 'Go to Agents', shortcut: '⌥2' },
  // Theme (3)
  { id: 'command.theme.light', group: 'Theme', label: 'Light theme' },
  { id: 'command.theme.dark', group: 'Theme', label: 'Dark theme' },
  { id: 'command.theme.system', group: 'Theme', label: 'System theme' },
  // Help (2) — 39 total including Help shortcuts & settings
  { id: 'command.keyboard-shortcuts', group: 'Help', label: 'Keyboard shortcuts' },
  { id: 'command.editor-settings', group: 'Help', label: 'Editor settings' },
] as const;
