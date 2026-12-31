import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';
import { ProjectGrid } from '@/components/dashboard/ProjectGrid';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { createId, createProjectDocument } from '@/model/factories';
import type { ProjectDocument } from '@/model/project-document';
import { useRouter } from '@/router';
import { deleteProjectFromIDB, listProjectsFromIDB, saveProjectToIDB } from '@/services/storage-idb';
import { useDashboardStore, type DashboardArea } from '@/stores/dashboard-store';

/**
 * `/projects` Home Dashboard Shell with Area Switcher (`Creative / Marketplace / API`),
 * Workspace & Folder URL sync, and IndexedDB project lifecycle (Stage S14 F-099 & F-100).
 */
export function ProjectsDashboard() {
  const { navigate, search } = useRouter();
  const [projects, setProjects] = useState<ProjectDocument[]>([]);

  const area = useDashboardStore((s) => s.area);
  const setArea = useDashboardStore((s) => s.setArea);
  const activeWorkspaceId = useDashboardStore((s) => s.activeWorkspaceId);
  const setActiveWorkspace = useDashboardStore((s) => s.setActiveWorkspace);
  const activeFolderId = useDashboardStore((s) => s.activeFolderId);
  const setActiveFolder = useDashboardStore((s) => s.setActiveFolder);
  const folders = useDashboardStore((s) => s.folders);
  const getProjectMeta = useDashboardStore((s) => s.getProjectMeta);
  const toggleStarProject = useDashboardStore((s) => s.toggleStarProject);
  const moveProjectToFolder = useDashboardStore((s) => s.moveProjectToFolder);
  const moveProjectToWorkspace = useDashboardStore((s) => s.moveProjectToWorkspace);
  const publishTemplate = useDashboardStore((s) => s.publishTemplate);

  // Sync URL query params (?area=...&folder=...&workspace=...) into store state
  useEffect(() => {
    const params = new URLSearchParams(search);
    const urlArea = params.get('area');
    if (urlArea === 'creative' || urlArea === 'marketplace' || urlArea === 'api') {
      setArea(urlArea as DashboardArea);
    }
    const urlWs = params.get('workspace');
    if (urlWs) setActiveWorkspace(urlWs);
    const urlFolder = params.get('folder');
    if (urlFolder !== null) setActiveFolder(urlFolder || null);
  }, [search, setArea, setActiveWorkspace, setActiveFolder]);

  useEffect(() => {
    let active = true;
    const hydrateMeta = (list: ProjectDocument[]) => {
      const store = useDashboardStore.getState();
      for (const p of list) {
        const existing = store.projectMetaById[p.id];
        if (!existing) {
          useDashboardStore.setState((s) => ({
            projectMetaById: {
              ...s.projectMetaById,
              [p.id]: {
                starred: Boolean(p.starred),
                folderId: p.folderId ?? null,
                workspaceId: p.workspaceId && p.workspaceId !== 'local-workspace' ? p.workspaceId : s.activeWorkspaceId,
                owner: 'me',
                kind: p.canvas.comps[0]?.kind === 'screen' ? 'Screen' : 'Motion',
              },
            },
          }));
        }
      }
    };
    listProjectsFromIDB()
      .then((list) => {
        if (!active) return;
        if (list.length === 0) {
          const starter = createProjectDocument('default-comp', 'Raylight Demo Project');
          void saveProjectToIDB(starter);
          hydrateMeta([starter]);
          setProjects([starter]);
        } else {
          hydrateMeta(list);
          setProjects(list);
        }
      })
      .catch(() => {
        if (!active) return;
        const fallback = [createProjectDocument('default-comp', 'Raylight Demo Project')];
        hydrateMeta(fallback);
        setProjects(fallback);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleNewProject = async () => {
    const newId = createId('proj');
    const doc = createProjectDocument(newId, `Untitled Project ${projects.length + 1}`);
    // Start empty so Empty Project Onboarding Canvas (`F-101`) renders immediately
    doc.canvas.comps = [];
    doc.canvas.looseLayers = [];
    if (activeFolderId) {
      moveProjectToFolder(newId, activeFolderId);
    }
    try {
      await saveProjectToIDB(doc);
    } catch {
      // Fallback for private/in-memory environments
    }
    setProjects((prev) => [doc, ...prev]);
    navigate(`/editor/${newId}`);
  };

  const handleRenameProject = async (id: string, nextName: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const updated: ProjectDocument = {
      ...target,
      name: nextName,
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
    await saveProjectToIDB(updated).catch(() => undefined);
    toast.success(`Renamed to "${nextName}"`);
  };

  const handleDuplicateProject = async (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const dupId = createId('proj');
    const now = new Date().toISOString();
    const copy: ProjectDocument = {
      ...structuredClone(target),
      id: dupId,
      name: `${target.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    setProjects((prev) => [copy, ...prev]);
    await saveProjectToIDB(copy).catch(() => undefined);
    toast.success(`Duplicated "${target.name}"`);
  };

  const handleDeleteProject = async (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    await deleteProjectFromIDB(id).catch(() => undefined);
    toast.success('Deleted project');
  };

  const handleToggleStar = async (id: string) => {
    toggleStarProject(id);
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const updated: ProjectDocument = { ...target, starred: !target.starred };
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
    await saveProjectToIDB(updated).catch(() => undefined);
  };

  const handleMoveFolder = async (id: string, folderId: string | null) => {
    moveProjectToFolder(id, folderId);
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const updated: ProjectDocument = { ...target, folderId };
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
    await saveProjectToIDB(updated).catch(() => undefined);
    toast.success(folderId ? 'Moved project to folder' : 'Removed from folder');
  };

  const handleMoveWorkspace = async (id: string, workspaceId: string) => {
    moveProjectToWorkspace(id, workspaceId);
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const updated: ProjectDocument = { ...target, workspaceId, folderId: null };
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
    await saveProjectToIDB(updated).catch(() => undefined);
    toast.success('Moved project to workspace');
  };

  const handlePublishTemplate = (id: string, title: string) => {
    publishTemplate(id, title);
    toast.success(`Published "${title}" to My content (+50 pts)`);
  };

  const workspaceProjects = projects.filter((p) => {
    const meta = getProjectMeta(p.id);
    if (meta.workspaceId !== activeWorkspaceId) return false;
    if (activeFolderId && meta.folderId !== activeFolderId) return false;
    return true;
  });

  const activeFolder = folders.find((f) => f.id === activeFolderId);

  return (
    <div
      data-ui="route.projects"
      className="flex h-svh w-screen overflow-hidden bg-background text-foreground"
    >
      <DashboardSidebar activeNav="projects" />

      {area === 'marketplace' ? (
        <main className="flex flex-1 flex-col overflow-y-auto p-6">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-base font-semibold">Marketplace</h1>
              <p className="text-xs text-muted-foreground">
                Curated 3D motion templates, device mockups, and shader packs.
              </p>
            </div>
            <Badge variant="primary">Community</Badge>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { title: '3D MacBook Product Launch', author: 'Raylight Studio', tag: 'Free' },
              { title: 'Kinetic Glass Typography', author: 'Motion Lab', tag: 'Free' },
              { title: 'iPhone 16 Pro App Showcase', author: 'Raylight Studio', tag: 'Pro' },
              { title: 'Cinematic Teal Film LUT Pack', author: 'Colorhouse', tag: 'Free' },
            ].map((item) => (
              <div
                key={item.title}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{item.title}</span>
                    <Badge variant="muted">{item.tag}</Badge>
                  </div>
                  <div className="text-[11px] text-muted-foreground">by {item.author}</div>
                </div>
                <Button size="sm" variant="secondary" onClick={handleNewProject}>
                  Remix in Editor
                </Button>
              </div>
            ))}
          </div>
        </main>
      ) : area === 'api' ? (
        <main className="flex flex-1 flex-col overflow-y-auto p-6">
          <div className="max-w-2xl space-y-4">
            <Badge variant="primary">Programmatic Video API & MCP</Badge>
            <h1 className="text-base font-semibold">Raylight API & Agent Integration</h1>
            <p className="text-xs text-muted-foreground">
              Connect Claude, Cursor, or custom pipelines to render 3D compositions programmatically via the Raylight MCP server.
            </p>
            <pre className="overflow-x-auto rounded-md border border-border bg-card p-3 font-mono text-[11px] text-foreground">
{`{
  "mcpServers": {
    "raylight": {
      "url": "https://www.raylight.app/mcp",
      "transport": "streamable-http"
    }
  }
}`}
            </pre>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  void navigator.clipboard?.writeText('https://www.raylight.app/mcp');
                  toast.success('Copied MCP endpoint URL');
                }}
              >
                Copy MCP endpoint
              </Button>
              <Button size="sm" variant="secondary" onClick={handleNewProject}>
                Open Empty Canvas
              </Button>
            </div>
          </div>
        </main>
      ) : (
        <main className="flex flex-1 flex-col overflow-hidden">
          <ProjectGrid
            title={activeFolder ? activeFolder.name : 'All projects'}
            projects={workspaceProjects}
            onNewProject={handleNewProject}
            onOpenProject={(id) => navigate(`/editor/${id}`)}
            onRenameProject={handleRenameProject}
            onDuplicateProject={handleDuplicateProject}
            onDeleteProject={handleDeleteProject}
            onToggleStarProject={handleToggleStar}
            onMoveProjectFolder={handleMoveFolder}
            onMoveProjectWorkspace={handleMoveWorkspace}
            onPublishTemplate={handlePublishTemplate}
          />
        </main>
      )}
    </div>
  );
}
