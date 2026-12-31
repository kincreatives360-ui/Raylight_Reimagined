import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { useTheme } from '@/providers/ThemeProvider';
import { useRouter } from '@/router';
import { useDashboardStore, type DashboardArea } from '@/stores/dashboard-store';

export interface DashboardSidebarProps {
  activeNav: 'projects' | 'videos' | 'templates' | 'sounds' | 'referrals' | 'points';
}

const AREAS: ReadonlyArray<{ id: DashboardArea; label: string }> = [
  { id: 'creative', label: 'Creative' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'api', label: 'API' },
];

/**
 * Shared `/projects` Dashboard Left Sidebar:
 * Area Switcher (`Creative / Marketplace / API`), `Projects` (`All`, folders, `New folder...`),
 * `Creator` nav (`Profile, Videos, My content, Sounds, Links, Points`), dismissible Discord card,
 * and bottom Workspace Switcher (Stage S14 F-099).
 */
export function DashboardSidebar({ activeNav }: DashboardSidebarProps) {
  const { navigate } = useRouter();
  const { theme, setTheme } = useTheme();
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderName, setFolderName] = useState('');

  const area = useDashboardStore((s) => s.area);
  const setArea = useDashboardStore((s) => s.setArea);
  const workspaces = useDashboardStore((s) => s.workspaces);
  const activeWorkspaceId = useDashboardStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useDashboardStore((s) => s.setActiveWorkspace);
  const addWorkspace = useDashboardStore((s) => s.addWorkspace);
  const folders = useDashboardStore((s) => s.folders);
  const activeFolderId = useDashboardStore((s) => s.activeFolderId);
  const setActiveFolder = useDashboardStore((s) => s.setActiveFolder);
  const addFolder = useDashboardStore((s) => s.addFolder);
  const discordDismissed = useDashboardStore((s) => s.discordDismissed);
  const dismissDiscord = useDashboardStore((s) => s.dismissDiscord);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const visibleFolders = folders.filter((f) => f.workspaceId === activeWorkspace.id);

  const navigateProjectsWithState = (next: {
    area?: DashboardArea;
    folder?: string | null;
    workspace?: string;
  }) => {
    const targetArea = next.area ?? area;
    const targetFolder = next.folder !== undefined ? next.folder : activeFolderId;
    const targetWorkspace = next.workspace ?? activeWorkspaceId;
    const params = new URLSearchParams();
    if (targetArea !== 'creative') params.set('area', targetArea);
    if (targetFolder) params.set('folder', targetFolder);
    if (targetWorkspace && targetWorkspace !== 'ws-personal') params.set('workspace', targetWorkspace);
    const qs = params.toString();
    navigate(qs ? `/projects?${qs}` : '/projects');
  };

  const handleCreateFolder = () => {
    if (!folderName.trim()) {
      setCreatingFolder(false);
      return;
    }
    const created = addFolder(folderName.trim());
    setFolderName('');
    setCreatingFolder(false);
    navigateProjectsWithState({ area: 'creative', folder: created.id });
    toast.success(`Created folder "${created.name}"`);
  };

  return (
    <aside
      data-ui="dashboard.sidebar"
      className="flex w-[240px] shrink-0 flex-col border-r border-border bg-sidebar text-xs"
    >
      {/* Top Brand + Area Switcher */}
      <div className="space-y-2 border-b border-border p-3">
        <button
          type="button"
          onClick={() => {
            setArea('creative');
            setActiveFolder(null);
            navigate('/projects');
          }}
          className="flex cursor-pointer items-center gap-2 font-semibold text-foreground"
        >
          <span className="flex size-5 items-center justify-center rounded-sm bg-primary text-[11px] font-bold text-primary-foreground">
            R
          </span>
          <span>Raylight</span>
        </button>

        <div
          data-ui="dashboard.area-switcher"
          className="grid grid-cols-3 gap-0.5 rounded-md bg-secondary/70 p-0.5"
        >
          {AREAS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setArea(item.id);
                navigateProjectsWithState({ area: item.id, folder: null });
              }}
              className={`h-6 cursor-pointer rounded-sm text-[11px] font-medium transition-colors ${
                area === item.id
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Navigation Sections */}
      <ScrollArea className="flex-1 p-2.5">
        <div className="space-y-4">
          {/* Projects & Folders */}
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Projects
            </div>
            <button
              type="button"
              data-ui="dashboard.folder.all"
              onClick={() => {
                setArea('creative');
                setActiveFolder(null);
                navigateProjectsWithState({ area: 'creative', folder: null });
              }}
              className={`flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left ${
                activeNav === 'projects' && activeFolderId === null && area === 'creative'
                  ? 'bg-primary/20 font-medium text-foreground'
                  : 'text-foreground/85 hover:bg-sidebar-accent'
              }`}
            >
              <span className="flex items-center gap-2">
                <Icon name="shot" size={12} />
                <span>All</span>
              </span>
            </button>

            {visibleFolders.map((fld) => (
              <button
                key={fld.id}
                type="button"
                onClick={() => {
                  setArea('creative');
                  setActiveFolder(fld.id);
                  navigateProjectsWithState({ area: 'creative', folder: fld.id });
                }}
                className={`flex h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left ${
                  activeNav === 'projects' && activeFolderId === fld.id
                    ? 'bg-primary/20 font-medium text-foreground'
                    : 'text-foreground/80 hover:bg-sidebar-accent'
                }`}
              >
                <Icon name="frame" size={12} className="text-muted-foreground" />
                <span className="truncate">{fld.name}</span>
              </button>
            ))}

            {creatingFolder ? (
              <div className="px-1 pt-1">
                <Input
                  autoFocus
                  placeholder="Folder name..."
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCreateFolder();
                    if (e.key === 'Escape') setCreatingFolder(false);
                  }}
                  onBlur={handleCreateFolder}
                />
              </div>
            ) : (
              <button
                type="button"
                data-ui="dashboard.folder.new"
                onClick={() => setCreatingFolder(true)}
                className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
              >
                <Icon name="plus" size={12} />
                <span>New folder...</span>
              </button>
            )}
          </div>

          {/* Creator Navigation */}
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Creator
            </div>
            {(
              [
                {
                  id: 'profile',
                  label: 'Profile',
                  route: '/projects',
                  icon: 'agent',
                  action: () => {
                    setArea('creative');
                    setActiveFolder(null);
                    navigate('/projects');
                    toast.info(`Signed in as ${activeWorkspace.email}`);
                  },
                },
                { id: 'videos', label: 'Videos', route: '/videos', icon: 'play' },
                { id: 'templates', label: 'My content', route: '/templates', icon: 'layers' },
                { id: 'sounds', label: 'Sounds', route: '/sounds', icon: 'timeline' },
                { id: 'referrals', label: 'Links', route: '/referrals', icon: 'link' },
                { id: 'points', label: 'Points', route: '/points', icon: 'diamond' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                data-ui={`dashboard.nav.${item.id}`}
                onClick={() => {
                  if ('action' in item && item.action) {
                    item.action();
                  } else {
                    navigate(item.route);
                  }
                }}
                className={`flex h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left ${
                  activeNav === item.id
                    ? 'bg-primary/20 font-medium text-foreground'
                    : 'text-foreground/80 hover:bg-sidebar-accent'
                }`}
              >
                <Icon name={item.icon} size={12} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      </ScrollArea>

      {/* Dismissible Discord Card */}
      {!discordDismissed ? (
        <div
          data-ui="dashboard.discord-card"
          className="mx-2.5 mb-2 rounded-md border border-border bg-secondary/40 p-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="font-medium text-foreground">Join our Discord</div>
              <p className="text-[11px] text-muted-foreground">
                Share motion reels, presets & get live tips.
              </p>
            </div>
            <button
              type="button"
              aria-label="Dismiss Discord card"
              onClick={dismissDiscord}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              ×
            </button>
          </div>
        </div>
      ) : null}

      {/* Bottom Workspace Switcher */}
      <div className="border-t border-border p-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              data-ui="dashboard.workspace-switcher"
              variant="ghost"
              className="flex h-auto w-full items-center justify-between px-2 py-1.5 text-left"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-medium text-foreground">
                    {activeWorkspace.name}
                  </span>
                  <Badge variant="muted">{activeWorkspace.plan}</Badge>
                </div>
                <div className="truncate text-[10px] text-muted-foreground">
                  {activeWorkspace.email}
                </div>
              </div>
              <Icon name="chevron-down" size={12} className="shrink-0 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="start" side="top" className="w-56">
            <div className="px-2 py-1.5 text-[11px]">
              <div className="font-medium text-foreground">{activeWorkspace.name}</div>
              <div className="text-muted-foreground">{activeWorkspace.role}</div>
            </div>
            <DropdownMenuSeparator />
            {workspaces.map((ws) => (
              <DropdownMenuItem
                key={ws.id}
                onSelect={() => {
                  setActiveWorkspace(ws.id);
                  navigateProjectsWithState({ workspace: ws.id, folder: null });
                  toast.success(`Switched to ${ws.name}`);
                }}
              >
                <span className="flex-1 truncate">{ws.name}</span>
                {ws.id === activeWorkspace.id ? <Badge variant="primary">Active</Badge> : null}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => toast.info('Workspace invite link copied to clipboard')}
            >
              Invite to workspace
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                const ws = addWorkspace(`Studio ${workspaces.length + 1}`);
                navigateProjectsWithState({ workspace: ws.id, folder: null });
                toast.success(`Created workspace "${ws.name}"`);
              }}
            >
              New workspace
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => toast.info('Workspace settings opened')}>
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => toast.info('Raylight Academy opens at /academy')}>
              Academy
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => toast.info('Local studio session active')}>
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
}
