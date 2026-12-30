import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { ProjectCard } from '@/components/dashboard/ProjectCard';
import type { ProjectDocument } from '@/model/project-document';
import {
  useDashboardStore,
  type ProjectSortBy,
} from '@/stores/dashboard-store';

export interface ProjectGridProps {
  title: string;
  projects: ProjectDocument[];
  onNewProject: () => void;
  onOpenProject: (id: string) => void;
  onRenameProject: (id: string, nextName: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onToggleStarProject: (id: string) => void;
  onMoveProjectFolder: (id: string, folderId: string | null) => void;
  onMoveProjectWorkspace: (id: string, workspaceId: string) => void;
  onPublishTemplate: (id: string, title: string) => void;
}

/**
 * `/projects` Top Controls (`+ New project`, `Filter: Type/Owner/Starred`, `Sort: Last edited/Newest/Name`,
 * `Grid | List` toggle) & Project Cards Grid/List (Stage S14 F-100).
 */
export function ProjectGrid({
  title,
  projects,
  onNewProject,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onToggleStarProject,
  onMoveProjectFolder,
  onMoveProjectWorkspace,
  onPublishTemplate,
}: ProjectGridProps) {
  const workspaces = useDashboardStore((s) => s.workspaces);
  const activeWorkspaceId = useDashboardStore((s) => s.activeWorkspaceId);
  const folders = useDashboardStore((s) => s.folders).filter((f) => f.workspaceId === activeWorkspaceId);
  const viewMode = useDashboardStore((s) => s.viewMode);
  const setViewMode = useDashboardStore((s) => s.setViewMode);
  const sortBy = useDashboardStore((s) => s.sortBy);
  const setSortBy = useDashboardStore((s) => s.setSortBy);
  const filterStarredOnly = useDashboardStore((s) => s.filterStarredOnly);
  const setFilterStarredOnly = useDashboardStore((s) => s.setFilterStarredOnly);
  const filterType = useDashboardStore((s) => s.filterType);
  const setFilterType = useDashboardStore((s) => s.setFilterType);
  const filterOwner = useDashboardStore((s) => s.filterOwner);
  const setFilterOwner = useDashboardStore((s) => s.setFilterOwner);
  const searchQuery = useDashboardStore((s) => s.searchQuery);
  const setSearchQuery = useDashboardStore((s) => s.setSearchQuery);
  const getProjectMeta = useDashboardStore((s) => s.getProjectMeta);

  const q = searchQuery.trim().toLowerCase();
  const filtered = projects
    .filter((p) => {
      const meta = getProjectMeta(p.id);
      if (filterStarredOnly && !meta.starred) return false;
      if (filterType !== 'all' && meta.kind !== filterType) return false;
      if (filterOwner === 'me' && meta.owner !== 'me') return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      return b.updatedAt.localeCompare(a.updatedAt);
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Header Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-3.5">
        <div className="flex items-center gap-3">
          <h1 className="text-base font-semibold text-foreground">{title}</h1>
          <span className="text-xs text-muted-foreground">{filtered.length}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            placeholder="Search projects..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-7 w-44 text-xs"
          />

          <select
            aria-label="Filter by type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'all' | 'Motion' | 'Screen')}
            className="h-7 rounded-sm border border-border bg-secondary px-2 text-xs text-foreground outline-none"
          >
            <option value="all">All types</option>
            <option value="Motion">Motion</option>
            <option value="Screen">Screen</option>
          </select>

          <select
            aria-label="Filter by owner"
            value={filterOwner}
            onChange={(e) => setFilterOwner(e.target.value as 'all' | 'me')}
            className="h-7 rounded-sm border border-border bg-secondary px-2 text-xs text-foreground outline-none"
          >
            <option value="all">All owners</option>
            <option value="me">Owned by me</option>
          </select>

          <Button
            size="sm"
            variant={filterStarredOnly ? 'primary' : 'secondary'}
            onClick={() => setFilterStarredOnly(!filterStarredOnly)}
            className="h-7 text-xs"
          >
            ★ Starred
          </Button>

          <select
            aria-label="Sort projects"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ProjectSortBy)}
            className="h-7 rounded-sm border border-border bg-secondary px-2 text-xs text-foreground outline-none"
          >
            <option value="last-edited">Last edited</option>
            <option value="newest">Newest</option>
            <option value="name">Name</option>
          </select>

          <div className="flex items-center rounded-sm border border-border bg-secondary/60 p-0.5">
            <Button
              size="xs"
              variant={viewMode === 'grid' ? 'primary' : 'ghost'}
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className="h-6 px-2 text-[11px]"
            >
              Grid
            </Button>
            <Button
              size="xs"
              variant={viewMode === 'list' ? 'primary' : 'ghost'}
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className="h-6 px-2 text-[11px]"
            >
              List
            </Button>
          </div>

          <Button
            data-ui="dashboard.new-project"
            size="sm"
            variant="primary"
            onClick={onNewProject}
            className="h-7 gap-1.5 text-xs"
          >
            <Icon name="plus" size={12} />
            <span>New project</span>
          </Button>
        </div>
      </header>

      {/* Grid / List Canvas */}
      <div className="flex-1 overflow-y-auto p-6">
        {filtered.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border text-center">
            <p className="text-sm font-medium text-foreground">No matching projects</p>
            <p className="text-xs text-muted-foreground">
              Create a new motion project or clear your active filters.
            </p>
            <Button size="sm" variant="primary" onClick={onNewProject}>
              + New project
            </Button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                meta={getProjectMeta(project.id)}
                viewMode="grid"
                workspaces={workspaces}
                folders={folders}
                onOpen={onOpenProject}
                onRename={onRenameProject}
                onDuplicate={onDuplicateProject}
                onToggleStar={onToggleStarProject}
                onPublishTemplate={onPublishTemplate}
                onMoveFolder={onMoveProjectFolder}
                onMoveWorkspace={onMoveProjectWorkspace}
                onDelete={onDeleteProject}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                meta={getProjectMeta(project.id)}
                viewMode="list"
                workspaces={workspaces}
                folders={folders}
                onOpen={onOpenProject}
                onRename={onRenameProject}
                onDuplicate={onDuplicateProject}
                onToggleStar={onToggleStarProject}
                onPublishTemplate={onPublishTemplate}
                onMoveFolder={onMoveProjectFolder}
                onMoveWorkspace={onMoveProjectWorkspace}
                onDelete={onDeleteProject}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
