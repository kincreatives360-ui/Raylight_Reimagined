import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import type { WorkspaceId } from '@/model/project-document';
import { useTheme } from '@/providers/ThemeProvider';
import { useRouter } from '@/router';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useWebGLStore } from '@/stores/webgl-store';

export interface ProjectMenuProps {
  workspace: WorkspaceId;
  isVertical9x16: boolean;
  onSwitchWorkspace: (ws: WorkspaceId) => void;
  onNavigateProjects: () => void;
  onNewProject: () => void;
  onDuplicateProject: () => void;
  onOpenSettings: () => void;
  onOpenAepImport: () => void;
}

const WORKSPACE_LABEL: Record<WorkspaceId, string> = {
  canvas: 'Canvas',
  generate: 'Create',
  audio: 'Audio',
  footage: 'Video',
};

export function ProjectMenu({
  workspace,
  isVertical9x16,
  onSwitchWorkspace,
  onNavigateProjects,
  onNewProject,
  onDuplicateProject,
  onOpenSettings,
  onOpenAepImport,
}: ProjectMenuProps) {
  const { theme, setTheme } = useTheme();
  const { navigate } = useRouter();
  const showLeftSidebar = useEditorUIStore((s) => s.showLeftSidebar);
  const showRightSidebar = useEditorUIStore((s) => s.showRightSidebar);
  const showTimeline = useEditorUIStore((s) => s.showTimeline);
  const showCanvas = useEditorUIStore((s) => s.showCanvas);
  const previewMode = useEditorUIStore((s) => s.previewMode);
  const togglePane = useEditorUIStore((s) => s.togglePane);
  const setRightPanelMode = useEditorUIStore((s) => s.setRightPanelMode);

  const showPixelGrid = useWebGLStore((s) => s.showPixelGrid);
  const snapToPixelGrid = useWebGLStore((s) => s.snapToPixelGrid);
  const showLayoutGuides = useWebGLStore((s) => s.showLayoutGuides);
  const showSafeZones = useWebGLStore((s) => s.showSafeZones);
  const toggleFlag = useWebGLStore((s) => s.toggleFlag);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button data-ui="topbar.project-menu" variant="ghost" size="xs" className="gap-1.5 px-1.5 font-semibold">
          <span className="inline-flex size-4 items-center justify-center rounded-xs bg-primary text-[10px] font-bold text-primary-contrast">
            R
          </span>
          <span>{WORKSPACE_LABEL[workspace]}</span>
          <Icon name="chevron-down" size={12} className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuItem data-ui="topbar.workspace.canvas" onSelect={() => onSwitchWorkspace('canvas')}>
          <span>Canvas</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌥1</span>
        </DropdownMenuItem>
        <DropdownMenuItem data-ui="topbar.workspace.generate" onSelect={() => onSwitchWorkspace('generate')}>
          <span>Create</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌥2</span>
        </DropdownMenuItem>
        <DropdownMenuItem data-ui="topbar.workspace.audio" onSelect={() => onSwitchWorkspace('audio')}>
          <span>Audio</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌥3</span>
        </DropdownMenuItem>
        <DropdownMenuItem data-ui="topbar.workspace.footage" onSelect={() => onSwitchWorkspace('footage')}>
          <span>Video</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌥4</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem data-ui="topbar.project-menu.back-to-projects" onSelect={onNavigateProjects}>
          Back to projects
        </DropdownMenuItem>
        <DropdownMenuItem data-ui="topbar.project-menu.new-project" onSelect={onNewProject}>
          New project
        </DropdownMenuItem>
        <DropdownMenuItem data-ui="topbar.project-menu.videos" onSelect={() => navigate('/videos')}>
          Videos
        </DropdownMenuItem>
        <DropdownMenuItem data-ui="topbar.project-menu.open" onSelect={onOpenAepImport}>
          <span>Open After Effects (.aep)</span>
          <span className="rounded-xs bg-primary/20 px-1 text-[9px] text-primary">Beta</span>
        </DropdownMenuItem>
        <DropdownMenuItem data-ui="topbar.project-menu.duplicate" onSelect={onDuplicateProject}>
          Duplicate
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          data-ui="topbar.project-menu.comments"
          onSelect={() => setRightPanelMode('comments')}
        >
          <span>Comments</span>
          <span className="font-mono text-[10px] text-muted-foreground">C</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          data-ui="topbar.project-menu.version-history"
          onSelect={() => setRightPanelMode('version-history')}
        >
          <span>Version history</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘⌥S</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {/* View Toggles (all 9 empirically observed Raylight View items) */}
        <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          View
        </div>
        <DropdownMenuItem onSelect={() => togglePane('leftSidebar')}>
          <span>Left sidebar</span>
          {showLeftSidebar ? <Icon name="check" size={12} /> : null}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => togglePane('rightSidebar')}>
          <span>Right sidebar</span>
          {showRightSidebar ? <Icon name="check" size={12} /> : null}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => togglePane('timeline')}>
          <span>Timeline</span>
          {showTimeline ? <Icon name="check" size={12} /> : null}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => togglePane('canvas')}>
          <span>Canvas</span>
          {showCanvas ? <Icon name="check" size={12} /> : null}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => toggleFlag('showPixelGrid')}>
          <span>Pixel grid {showPixelGrid ? '✓' : ''}</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧&apos;</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => toggleFlag('snapToPixelGrid')}>
          <span>Snap to pixel grid {snapToPixelGrid ? '✓' : ''}</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧⌘&apos;</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => toggleFlag('showLayoutGuides')}>
          <span>Layout guides {showLayoutGuides ? '✓' : ''}</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧G</span>
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!isVertical9x16} onSelect={() => toggleFlag('showSafeZones')}>
          <span>Safe zones (9:16 only)</span>
          {showSafeZones ? <Icon name="check" size={12} /> : null}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => togglePane('previewMode')}>
          <span>Preview mode</span>
          {previewMode ? <Icon name="check" size={12} /> : null}
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem data-ui="topbar.project-menu.editor-settings" onSelect={onOpenSettings}>
          Editor settings
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          Switch to {theme === 'dark' ? 'Light' : 'Dark'} theme
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
