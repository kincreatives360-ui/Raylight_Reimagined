import { useState } from 'react';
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
import type { ProjectDocument } from '@/model/project-document';
import type { FolderEntry, ProjectMeta, ProjectViewMode, WorkspaceEntry } from '@/stores/dashboard-store';

export interface ProjectCardProps {
  project: ProjectDocument;
  meta: ProjectMeta;
  viewMode: ProjectViewMode;
  workspaces: WorkspaceEntry[];
  folders: FolderEntry[];
  onOpen: (id: string) => void;
  onRename: (id: string, nextName: string) => void;
  onDuplicate: (id: string) => void;
  onToggleStar: (id: string) => void;
  onPublishTemplate: (id: string, title: string) => void;
  onMoveFolder: (id: string, folderId: string | null) => void;
  onMoveWorkspace: (id: string, workspaceId: string) => void;
  onDelete: (id: string) => void;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

/**
 * Project Card (`Grid | List`) with poster thumbnail, `Star project`, `Motion` badge,
 * inline rename, double-click open, and `Project actions` dropdown (Stage S14 F-100).
 */
export function ProjectCard({
  project,
  meta,
  viewMode,
  workspaces,
  folders,
  onOpen,
  onRename,
  onDuplicate,
  onToggleStar,
  onPublishTemplate,
  onMoveFolder,
  onMoveWorkspace,
  onDelete,
}: ProjectCardProps) {
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(project.name);

  const commitRename = () => {
    setRenaming(false);
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== project.name) {
      onRename(project.id, trimmed);
    } else {
      setDraftName(project.name);
    }
  };

  const actionsMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          data-ui="dashboard.project.actions"
          size="icon-sm"
          variant="ghost"
          aria-label="Project actions"
          onClick={(e) => e.stopPropagation()}
        >
          <Icon name="command" size={13} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem
          onSelect={() => {
            setDraftName(project.name);
            setRenaming(true);
          }}
        >
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onDuplicate(project.id)}>Duplicate</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onToggleStar(project.id)}>
          {meta.starred ? 'Unstar' : 'Star'}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onPublishTemplate(project.id, project.name)}>
          Publish as template
        </DropdownMenuItem>
        {folders.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            {meta.folderId ? (
              <DropdownMenuItem onSelect={() => onMoveFolder(project.id, null)}>
                Remove from folder
              </DropdownMenuItem>
            ) : null}
            {folders
              .filter((f) => f.id !== meta.folderId)
              .map((f) => (
                <DropdownMenuItem
                  key={f.id}
                  onSelect={() => onMoveFolder(project.id, f.id)}
                >
                  Move to {f.name}
                </DropdownMenuItem>
              ))}
          </>
        ) : null}
        {workspaces.length > 1 ? (
          <>
            <DropdownMenuSeparator />
            {workspaces
              .filter((w) => w.id !== meta.workspaceId)
              .map((w) => (
                <DropdownMenuItem
                  key={w.id}
                  onSelect={() => onMoveWorkspace(project.id, w.id)}
                >
                  Move to {w.name}
                </DropdownMenuItem>
              ))}
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onSelect={() => onDelete(project.id)}
        >
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  if (viewMode === 'list') {
    return (
      <div
        data-ui="dashboard.project.card"
        onDoubleClick={() => onOpen(project.id)}
        className="flex items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2 text-xs transition-colors hover:border-primary/50 hover:bg-secondary/40"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div
            onClick={() => onOpen(project.id)}
            className="flex h-9 w-16 shrink-0 cursor-pointer items-center justify-center rounded-sm bg-gradient-to-br from-[#1f2937] via-[#111827] to-[#1e1b4b] text-[10px] text-primary"
          >
            {project.canvas.comps.length}C
          </div>
          <div className="min-w-0 flex-1">
            {renaming ? (
              <Input
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setRenaming(false);
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => onOpen(project.id)}
                className="truncate text-left font-medium text-foreground hover:text-primary"
              >
                {project.name}
              </button>
            )}
            <div className="text-[11px] text-muted-foreground">
              Edited {formatRelativeTime(project.updatedAt)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="muted">{meta.kind}</Badge>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Star project"
            onClick={() => onToggleStar(project.id)}
            className={meta.starred ? 'text-amber-400' : 'text-muted-foreground'}
          >
            {meta.starred ? '★' : '☆'}
          </Button>
          {actionsMenu}
        </div>
      </div>
    );
  }

  return (
    <div
      data-ui="dashboard.project.card"
      onDoubleClick={() => onOpen(project.id)}
      className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/60"
    >
      {/* Poster Thumbnail */}
      <div
        onClick={() => onOpen(project.id)}
        className="relative flex aspect-video w-full cursor-pointer items-center justify-center bg-gradient-to-br from-[#1f2937] via-[#12131a] to-[#1e1b4b] p-3"
      >
        <div className="flex flex-col items-center gap-1 text-center">
          <span className="text-xs font-semibold text-foreground/90">
            {project.canvas.comps[0]?.name ?? 'Empty Canvas'}
          </span>
          <span className="font-mono text-[10px] text-muted-foreground">
            {project.canvas.comps.length} comp{project.canvas.comps.length === 1 ? '' : 's'}
          </span>
        </div>

        <button
          type="button"
          aria-label="Star project"
          onClick={(e) => {
            e.stopPropagation();
            onToggleStar(project.id);
          }}
          className={`absolute right-2 top-2 flex size-6 cursor-pointer items-center justify-center rounded-sm bg-black/50 text-xs transition-opacity ${
            meta.starred
              ? 'text-amber-400 opacity-100'
              : 'text-white/75 opacity-0 group-hover:opacity-100'
          }`}
        >
          {meta.starred ? '★' : '☆'}
        </button>

        <div className="absolute bottom-2 left-2">
          <Badge variant="primary">{meta.kind}</Badge>
        </div>
      </div>

      {/* Footer Metadata + Actions */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
        <div className="min-w-0 flex-1">
          {renaming ? (
            <Input
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') setRenaming(false);
              }}
            />
          ) : (
            <div className="truncate font-medium text-foreground">{project.name}</div>
          )}
          <div className="text-[11px] text-muted-foreground">
            Edited {formatRelativeTime(project.updatedAt)}
          </div>
        </div>
        {actionsMenu}
      </div>
    </div>
  );
}
