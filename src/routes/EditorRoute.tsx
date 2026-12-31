import { Suspense, lazy, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CameraHandlesOverlay } from '@/components/canvas/CameraHandlesOverlay';
import { CommentPinsOverlay } from '@/components/canvas/CommentPinsOverlay';
import { EmptyOnboarding } from '@/components/canvas/EmptyOnboarding';
import { FloatingToolbar } from '@/components/canvas/FloatingToolbar';
import { FreeOrbitBar } from '@/components/canvas/FreeOrbitBar';
import { ImageContextPill } from '@/components/canvas/ImageContextPill';
import { InfiniteCanvas } from '@/components/canvas/InfiniteCanvas';
import { LightHandlesOverlay } from '@/components/canvas/LightHandlesOverlay';
import { VectorDrawingOverlay } from '@/components/canvas/VectorDrawingOverlay';
import { useCanvasModeRules } from '@/components/canvas/ModeController';
import { ViewportOverlays } from '@/components/canvas/ViewportOverlays';
import { CanvasContextMenu } from '@/components/menus/CanvasContextMenu';
import { AepImportDialog } from '@/components/modals/AepImportDialog';
import { CommandMenu } from '@/components/modals/CommandMenu';
import { EditorSettingsDialog } from '@/components/modals/EditorSettingsDialog';
import { ExportModal } from '@/components/modals/ExportModal';
import { KeyboardShortcutsDialog } from '@/components/modals/KeyboardShortcutsDialog';
import { ShareModal } from '@/components/modals/ShareModal';
import { InspectorShell } from '@/components/inspector/InspectorShell';
import { EditorShell } from '@/components/shell/EditorShell';
import { AssetsLibraryTab } from '@/components/sidebar/AssetsLibraryTab';
import { CommentsPanel } from '@/components/sidebar/CommentsPanel';
import { InsertElementBrowser } from '@/components/sidebar/InsertElementBrowser';
import { LayersTree } from '@/components/sidebar/LayersTree';
import { ProjectMenu } from '@/components/sidebar/ProjectMenu';
import { VersionHistoryPanel } from '@/components/sidebar/VersionHistoryPanel';
import { TimelineDock } from '@/components/timeline/TimelineDock';
import { TrackGutter } from '@/components/timeline/TrackGutter';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import { WebGLCanvas } from '@/engine/webgl/WebGLCanvas';
import { dawAudioEngine } from '@/engine/audio/DawAudioEngine';
import { disposeMediaTexturePool } from '@/engine/media/VideoTexturePool';
import { resolveTargetShot as resolveCompTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { useEditorCommands } from '@/hooks/useEditorCommands';
import { useEditorHotkeys } from '@/hooks/useEditorHotkeys';
import {
  findLayerById,
  removeLayerById,
} from '@/lib/layer-tree-ops';
import { createDefaultComp, createDefaultLight, createEmptyComp, createId, createLayer, createProjectDocument } from '@/model/factories';
import type { CompNode, LayerType, ShotNode } from '@/model/project-document';
import { useTheme } from '@/providers/ThemeProvider';
import { useRouter, type WorkspaceId } from '@/router';
import { startAutosaveService } from '@/services/autosave';
import {
  loadProjectFromIDB,
  loadSnapshotsFromIDB,
  revokeHydratedAssetUrls,
  saveProjectToIDB,
} from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useEyedropperStore } from '@/stores/eyedropper-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { useDawStore } from '@/stores/daw-store';
import { useWebGLStore } from '@/stores/webgl-store';

const CreateWorkspace = lazy(() =>
  import('@/workspaces/create/CreateWorkspace').then((m) => ({ default: m.CreateWorkspace })),
);
const AudioWorkspace = lazy(() =>
  import('@/workspaces/audio/AudioWorkspace').then((m) => ({ default: m.AudioWorkspace })),
);
const VideoWorkspace = lazy(() =>
  import('@/workspaces/video/VideoWorkspace').then((m) => ({ default: m.VideoWorkspace })),
);

export function EditorRoute({
  projectId,
  initialView = 'canvas',
}: {
  projectId: string;
  initialView?: WorkspaceId;
}) {
  const { navigate } = useRouter();
  const { setTheme } = useTheme();
  const [showLayerSearch, setShowLayerSearch] = useState(false);
  const [overviewSearch, setOverviewSearch] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [aepOpen, setAepOpen] = useState(false);

  const document = useDocumentStore((s) => s.getEffectiveDocument());
  const mutate = useDocumentStore((s) => s.mutate);
  const loadDocument = useDocumentStore((s) => s.loadDocument);
  const loadVersions = useDocumentStore((s) => s.loadVersions);
  const persistDawForProject = useDawStore((s) => s.persistForProject);

  const workspace = useEditorUIStore((s) => s.activeWorkspace);
  const setActiveWorkspace = useEditorUIStore((s) => s.setActiveWorkspace);
  const activeCompId = useEditorUIStore((s) => s.activeCompId);
  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const bottomPanel = useEditorUIStore((s) => s.bottomPanel);
  const setActiveComp = useEditorUIStore((s) => s.setActiveComp);
  const sidebarTab = useEditorUIStore((s) => s.sidebarTab);
  const setSidebarTab = useEditorUIStore((s) => s.setSidebarTab);
  const rightPanelMode = useEditorUIStore((s) => s.rightPanelMode);
  const showLeftSidebar = useEditorUIStore((s) => s.showLeftSidebar);
  const showRightSidebar = useEditorUIStore((s) => s.showRightSidebar);
  const showTimeline = useEditorUIStore((s) => s.showTimeline);
  const showCanvas = useEditorUIStore((s) => s.showCanvas);
  const previewMode = useEditorUIStore((s) => s.previewMode);

  const showRulers = useWebGLStore((s) => s.showRulers);
  const showSafeZones = useWebGLStore((s) => s.showSafeZones);
  const showPixelGrid = useWebGLStore((s) => s.showPixelGrid);
  const showLayoutGuides = useWebGLStore((s) => s.showLayoutGuides);
  const layoutGridSize = useWebGLStore((s) => s.layoutGridSize);

  const eyedropperActive = useEyedropperStore((s) => s.active);
  const cancelSampling = useEyedropperStore((s) => s.cancelSampling);

  const setDuration = usePlaybackStore((s) => s.setDuration);
  const setFps = usePlaybackStore((s) => s.setFps);
  const setActiveTool = useEditorUIStore((s) => s.setActiveTool);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);

  const resolveTargetShot = (comp: CompNode | undefined | null): ShotNode | null => {
    const ui = useEditorUIStore.getState();
    return resolveCompTargetShot(comp, ui.activeShotId, ui.selectedShotId, usePlaybackStore.getState().currentTime);
  };

  const copySelectedLayers = (cut = false) => {
    if (!activeComp) return;
    const selectedIds = useEditorUIStore.getState().selectedLayerIds;
    if (selectedIds.length === 0) return;
    const shot = resolveTargetShot(activeComp);
    if (!shot) return;
    const collected: typeof shot.layers = [];
    const findInList = (list: typeof shot.layers) => {
      for (const l of list) {
        if (selectedIds.includes(l.id)) collected.push(structuredClone(l));
        else if (l.children) findInList(l.children);
      }
    };
    findInList(shot.layers);
    if (collected.length === 0) return;
    useEditorUIStore.getState().setClipboardLayers(collected);
    if (cut) {
      mutate('Cut selection', (draft) => {
        const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
        const s = resolveTargetShot(comp);
        if (!s) return;
        for (const id of selectedIds) removeLayerById(s.layers, id);
      });
      clearSelection();
      toast.success(`Cut ${collected.length} layer(s)`);
    } else {
      toast.success(`Copied ${collected.length} layer(s)`);
    }
  };

  const pasteClipboardLayers = () => {
    if (!activeComp) return;
    const clip = useEditorUIStore.getState().clipboardLayers;
    if (clip.length === 0) return;
    const reId = (node: (typeof clip)[number]): (typeof clip)[number] => ({
      ...structuredClone(node),
      id: createId('layer'),
      name: `${node.name} Copy`,
      transform: { ...node.transform, x: node.transform.x + 24, y: node.transform.y + 24 },
      children: node.children?.map(reId),
    });
    const clones = clip.map(reId);
    mutate('Paste layers', (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
      const s = resolveTargetShot(comp);
      if (!s) return;
      for (const c of clones) s.layers.unshift(c);
    });
    if (clones[0]) selectLayer(clones[0].id);
    toast.success(`Pasted ${clones.length} layer(s)`);
  };

  // Selected comp while on Infinite Canvas overview
  const [overviewSelectedCompId, setOverviewSelectedCompId] = useState<string | null>(
    () => document.canvas.comps[0]?.id ?? null,
  );

  // Open first comp by default on initial boot (matches Raylight /editor/:id)
  useEffect(() => {
    persistDawForProject(projectId);
    setActiveWorkspace(initialView);
    if (!useEditorUIStore.getState().activeCompId && document.canvas.comps[0]) {
      setActiveComp(document.canvas.comps[0].id);
    }
    let active = true;
    loadProjectFromIDB(projectId)
      .then((saved) => {
        if (!active || !saved) return;
        loadDocument(saved);
        const currentDoc = useDocumentStore.getState().document;
        const currentActiveCompId = useEditorUIStore.getState().activeCompId;
        if (
          currentActiveCompId &&
          !currentDoc.canvas.comps.some((c) => c.id === currentActiveCompId) &&
          currentDoc.canvas.comps[0]
        ) {
          setActiveComp(currentDoc.canvas.comps[0].id);
        }
      })
      .catch(() => {});
    loadSnapshotsFromIDB(projectId)
      .then((snaps) => {
        if (active && snaps.length > 0) loadVersions(snaps);
      })
      .catch(() => {});
    const stopAutosave = startAutosaveService();
    return () => {
      active = false;
      stopAutosave();
    };
  }, [projectId, initialView, loadDocument, loadVersions, persistDawForProject, setActiveWorkspace]);

  // Dispose cached GPU media textures & decode worker only when switching projects or leaving the editor
  useEffect(() => {
    return () => {
      disposeMediaTexturePool();
      revokeHydratedAssetUrls();
      dawAudioEngine.clearBuffers();
    };
  }, [projectId]);

  const resolvedOpenComp = activeCompId
    ? document.canvas.comps.find((c) => c.id === activeCompId) ?? null
    : null;
  const inComp = resolvedOpenComp !== null;
  const modeRules = useCanvasModeRules(inComp);
  const activeComp = inComp
    ? resolvedOpenComp
    : document.canvas.comps.find((c) => c.id === overviewSelectedCompId) ?? document.canvas.comps[0] ?? null;

  // Keep playback clock duration & FPS synchronized with the active comp's shots
  useEffect(() => {
    if (!activeComp) return;
    setFps(activeComp.fps);
    const totalDuration = activeComp.shots.reduce((sum, s) => sum + s.duration, 0);
    setDuration(Math.max(0.5, totalDuration));
  }, [activeComp, setDuration, setFps]);

  const switchWorkspace = (next: WorkspaceId) => {
    setActiveWorkspace(next);
    const query = next === 'canvas' ? '' : `?view=${next}`;
    navigate(`/editor/${projectId}${query}`, { replace: true });
  };

  useEditorHotkeys({
    activeComp,
    inComp,
    onToggleCommandPalette: () => setCommandOpen((v) => !v),
    onCopySelectedLayers: copySelectedLayers,
    onPasteClipboardLayers: pasteClipboardLayers,
    onAddEffectsLayer: () => handleAddEffectsLayer(),
    onSwitchWorkspace: switchWorkspace,
  });

  const handleNewProject = () => {
    const next = createProjectDocument();
    loadDocument(next);
    navigate(`/editor/${next.id}`);
  };

  const handleDuplicateProject = () => {
    const clone = structuredClone(useDocumentStore.getState().document);
    clone.id = createId('proj');
    clone.name = `${clone.name} (Copy)`;
    clone.updatedAt = new Date().toISOString();
    saveProjectToIDB(clone).catch(() => {});
    loadDocument(clone);
    navigate(`/editor/${clone.id}`);
    toast.success(`Duplicated as "${clone.name}"`);
  };

  const handleAddLayer = (type: LayerType) => {
    if (!activeComp || activeComp.shots.length === 0) return;
    const label = type.charAt(0).toUpperCase() + type.slice(1);
    const created = createLayer(type, label);
    mutate(`Add ${label}`, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
      const shot = resolveTargetShot(comp);
      if (shot) {
        created.clipDuration = shot.duration;
        shot.layers.unshift(created);
      }
    });
    selectLayer(created.id);
    setActiveTool('select');
    toast.success(`Added ${label} layer`);
  };

  const handleViewportClick = () => {
    if (!inComp || !activeComp) return;
    if (activeTool === 'comment') {
      const now = new Date().toISOString();
      mutate('Add comment pin', (draft) => {
        draft.comments.push({
          id: `cmt_${Date.now().toString(36)}`,
          compId: activeComp.id,
          layerId: null,
          filmTime: usePlaybackStore.getState().currentTime,
          authorName: 'You',
          text: 'New comment',
          resolved: false,
          unread: false,
          createdAt: now,
          updatedAt: now,
        });
      });
      useEditorUIStore.getState().setRightPanelMode('comments');
      setActiveTool('select');
      toast.success('Dropped comment pin');
      return;
    }
    if (activeTool === 'text') {
      handleAddLayer('text');
    }
  };

  const handleAddEffectsLayer = () => {
    if (!activeComp || activeComp.shots.length === 0) return;
    mutate('Add effects layer', (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
      resolveTargetShot(comp)?.layers.unshift(createLayer('effects', 'Effects'));
    });
    toast.success('Added Effects adjustment layer');
  };

  const handleAddLight = (type: 'Room' | 'Spot' | 'Point' | 'Area' | 'Sun') => {
    if (!activeComp || activeComp.shots.length === 0) return;
    let targetName = 'Shot';
    let createdLightId: string | null = null;
    mutate(`Add ${type} light`, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
      const shot = resolveTargetShot(comp);
      if (shot) {
        targetName = shot.name;
        if (type === 'Room') {
          shot.room.enabled = true;
        } else {
          const next = createDefaultLight(type);
          createdLightId = next.id;
          shot.lights.push(next);
        }
      }
    });
    if (type === 'Room') {
      useEditorUIStore.getState().selectRoom();
    } else if (createdLightId) {
      useEditorUIStore.getState().selectLight(createdLightId);
    }
    toast.success(`Added ${type} light to ${targetName}`);
  };

  const handleExecuteCommand = useEditorCommands({
    projectId,
    activeComp,
    firstCompId: document.canvas.comps[0]?.id ?? null,
    navigate,
    setTheme,
    onCopySelectedLayers: copySelectedLayers,
    onPasteClipboardLayers: pasteClipboardLayers,
    onAddEffectsLayer: () => handleAddEffectsLayer(),
    onOpenExport: () => setExportOpen(true),
    onOpenShortcuts: () => setShortcutsOpen(true),
    onOpenSettings: () => setSettingsOpen(true),
  });

  const leftSidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-2.5">
        <ProjectMenu
          workspace={workspace}
          isVertical9x16={Boolean(activeComp && activeComp.height > activeComp.width)}
          onSwitchWorkspace={switchWorkspace}
          onNavigateProjects={() => navigate('/projects')}
          onNewProject={handleNewProject}
          onDuplicateProject={handleDuplicateProject}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenAepImport={() => setAepOpen(true)}
        />

        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                data-ui="layers.search-toggle"
                variant="ghost"
                size="icon-sm"
                aria-label="Search layers"
                aria-pressed={showLayerSearch}
                onClick={() => {
                  setSidebarTab('file');
                  setShowLayerSearch((v) => !v);
                }}
              >
                <Icon name="search" size={14} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Search layers</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                data-ui="layers.insert-element"
                variant="ghost"
                size="icon-sm"
                aria-label="Insert element"
                aria-pressed={sidebarTab === 'insert'}
                onClick={() => setSidebarTab(sidebarTab === 'insert' ? 'file' : 'insert')}
              >
                <Icon name="plus" size={14} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Insert element</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-2">
        <div className="flex items-center gap-1">
          <Button
            data-ui="layers.tab.file"
            variant="ghost"
            size="xs"
            aria-pressed={sidebarTab === 'file'}
            onClick={() => setSidebarTab('file')}
          >
            File
          </Button>
          <Button
            data-ui="layers.tab.assets"
            variant="ghost"
            size="xs"
            aria-pressed={sidebarTab === 'assets'}
            onClick={() => setSidebarTab('assets')}
          >
            Assets
          </Button>
        </div>
        <Button
          data-ui="layers.tab.agent"
          variant="ghost"
          size="icon-sm"
          aria-label="Open agent"
          aria-pressed={sidebarTab === 'agent'}
          onClick={() => setSidebarTab(sidebarTab === 'agent' ? 'file' : 'agent')}
        >
          <Icon name="agent" size={14} />
        </Button>
      </div>

      {sidebarTab === 'insert' ? (
        <InsertElementBrowser compId={activeComp?.id ?? null} />
      ) : sidebarTab === 'assets' ? (
        <AssetsLibraryTab compId={activeComp?.id ?? null} />
      ) : sidebarTab === 'agent' ? (
        <div className="flex flex-1 flex-col items-center justify-center p-4 text-center text-xs text-muted-foreground">
          <Badge variant="primary" className="mb-2">Iris AI Agent</Badge>
          <p>Full Iris conversational sidebar is built in Stage S15.</p>
        </div>
      ) : (
        <>
          {inComp && activeComp ? (
            <div className="flex h-8 shrink-0 items-center px-2">
              <Button
                data-ui="layers.back-to-canvas"
                variant="ghost"
                size="xs"
                onClick={() => {
                  setOverviewSelectedCompId(activeComp.id);
                  setActiveComp(null);
                }}
                className="w-full justify-start text-muted-foreground hover:text-foreground"
              >
                <Icon name="chevron-left" size={12} />
                <Icon name="canvas-grid" size={13} />
                <span>Canvas / {activeComp.name}</span>
              </Button>
            </div>
          ) : null}

          <ScrollArea className="flex-1 px-2 py-1">
            {inComp && activeComp ? (
              <LayersTree comp={activeComp} showSearch={showLayerSearch} />
            ) : (
              <div className="space-y-1 text-xs">
                {showLayerSearch ? (
                  <div className="px-1 pb-1">
                    <Input
                      autoFocus
                      aria-label="Search comps"
                      placeholder="Search comps"
                      value={overviewSearch}
                      onChange={(e) => setOverviewSearch(e.target.value)}
                    />
                  </div>
                ) : null}
                {document.canvas.comps
                  .filter((comp) =>
                    !overviewSearch.trim()
                      ? true
                      : comp.name.toLowerCase().includes(overviewSearch.trim().toLowerCase()),
                  )
                  .map((comp) => (
                  <div
                    key={comp.id}
                    data-ui="layers.comp-row"
                    onClick={() => setOverviewSelectedCompId(comp.id)}
                    onDoubleClick={() => setActiveComp(comp.id)}
                    className="group flex h-7 cursor-pointer items-center justify-between rounded-sm px-2 hover:bg-sidebar-accent"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <Icon name="shot" size={13} style={{ color: 'var(--color-shot)' }} />
                      <span>{comp.name}</span>
                    </span>
                    <Button
                      data-ui="layers.comp-row.open"
                      variant="ghost"
                      size="xs"
                      aria-label={`Open ${comp.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveComp(comp.id);
                      }}
                      className="h-5 px-1.5 text-[10px] opacity-0 group-hover:opacity-100"
                    >
                      Open
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </>
      )}
    </div>
  );

  const centerViewport = (
    <div className="relative h-full w-full overflow-hidden">
      {inComp && activeComp ? (
        <CanvasContextMenu compId={activeComp.id} shotId={resolveTargetShot(activeComp)?.id ?? null}>
          <div
            className="relative flex h-full w-full items-center justify-center bg-canvas"
            style={{ '--canvas': '#1e1e1e', '--canvas-ink': '#ffffff' } as React.CSSProperties}
          >
            {modeRules.showOffFrameGhosts ? (
              <div
                data-ui="canvas.offframe-ghosts"
                className="pointer-events-none absolute h-[65%] w-[86%] rounded-sm border border-dashed border-white/15"
              />
            ) : null}

            <div
              onClick={handleViewportClick}
              className="relative h-full w-full overflow-hidden"
              style={{
                cursor:
                  activeTool === 'rectangle' ||
                  activeTool === 'ellipse' ||
                  activeTool === 'polygon' ||
                  activeTool === 'line' ||
                  activeTool === 'arrow' ||
                  activeTool === 'text' ||
                  activeTool === 'frame'
                    ? 'crosshair'
                    : undefined,
              }}
            >
              <WebGLCanvas comp={activeComp} fullBleedMatte className="h-full w-full" />
              <VectorDrawingOverlay comp={activeComp} shotId={resolveTargetShot(activeComp)?.id ?? null} />
              <CameraHandlesOverlay comp={activeComp} />
              <LightHandlesOverlay comp={activeComp} />
            </div>

            <CommentPinsOverlay compId={activeComp.id} />
            <FreeOrbitBar compId={activeComp.id} shotId={resolveTargetShot(activeComp)?.id ?? null} />

            <ViewportOverlays
              camera={{ zoom: 1, pan: { x: 0, y: 0 } }}
              showRulers={showRulers}
              showSafeZones={showSafeZones}
              showPixelGrid={showPixelGrid}
              showLayoutGuides={showLayoutGuides}
              layoutGridSize={layoutGridSize}
              isVertical9x16={activeComp.height > activeComp.width}
            />

            {eyedropperActive ? (
              <div
                data-ui="canvas.eyedropper-banner"
                className="absolute top-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-primary/50 bg-popover/95 px-3 py-1.5 text-xs shadow-xl"
              >
                <Icon name="eyedropper" size={13} className="text-primary" />
                <span>Eyedropper active — click a swatch or press Esc to cancel</span>
                <Button size="xs" variant="ghost" onClick={cancelSampling}>
                  Cancel
                </Button>
              </div>
            ) : null}
          </div>
        </CanvasContextMenu>
      ) : document.canvas.comps.length === 0 && document.canvas.looseLayers.length === 0 ? (
        <EmptyOnboarding
          onDrawComp={() => {
            const comp = createEmptyComp('Comp 1');
            mutate('Draw Comp 1', (draft) => {
              draft.canvas.comps.push(comp);
            });
            setActiveComp(comp.id);
          }}
          onQuickstart={() => {
            const comp = createDefaultComp('Comp 1');
            mutate('Quickstart Comp 1', (draft) => {
              draft.canvas.comps.push(comp);
            });
            setActiveComp(comp.id);
            toast.success('Scaffolded Comp 1 with 3D stage');
          }}
          onImportAep={() => setAepOpen(true)}
          onDrawScreen={() => {
            const screen = createEmptyComp('Screen 1');
            screen.kind = 'screen';
            screen.width = 1440;
            screen.height = 900;
            mutate('Draw Screen 1', (draft) => {
              draft.canvas.comps.push(screen);
            });
            setActiveComp(screen.id);
          }}
          onImportFigma={() => {
            const screen = createEmptyComp('Figma Frame 1');
            screen.kind = 'screen';
            screen.width = 1440;
            screen.height = 900;
            mutate('Import Figma Frame', (draft) => {
              draft.canvas.comps.push(screen);
            });
            setActiveComp(screen.id);
          }}
          onSetupAgents={() => {
            navigate('/projects?area=api');
            toast.info('Opened API & /mcp agent setup');
          }}
        />
      ) : (
        <InfiniteCanvas
          selectedCompId={overviewSelectedCompId}
          onSelectComp={setOverviewSelectedCompId}
          onOpenComp={(id) => setActiveComp(id)}
        />
      )}

      {(() => {
        if (!inComp || !activeComp || selectedLayerIds.length !== 1) return null;
        const shot = resolveTargetShot(activeComp);
        const selLayer = shot ? findLayerById(shot.layers, selectedLayerIds[0]) : null;
        if (!shot || !selLayer || (selLayer.type !== 'image' && selLayer.type !== 'video')) return null;
        return <ImageContextPill compId={activeComp.id} shotId={shot.id} layer={selLayer} />;
      })()}

      <FloatingToolbar
        inComp={inComp}
        onAddEffectsLayer={handleAddEffectsLayer}
        onAddLight={handleAddLight}
        onAddLayer={handleAddLayer}
        onOpenCommandMenu={() => setCommandOpen(true)}
      />
    </div>
  );

  const bottomDock = activeComp ? <TimelineDock comp={activeComp} /> : null;
  const activeDrilledShot =
    activeComp && activeShotId && bottomPanel === 'timeline'
      ? activeComp.shots.find((s) => s.id === activeShotId) ?? null
      : null;
  const leftBottomDock =
    activeComp && activeDrilledShot ? (
      <TrackGutter compId={activeComp.id} shot={activeDrilledShot} />
    ) : null;

  const rightInspector =
    rightPanelMode === 'version-history' ? (
      <VersionHistoryPanel />
    ) : rightPanelMode === 'comments' ? (
      <CommentsPanel />
    ) : (
      <InspectorShell
        comp={activeComp}
        inComp={inComp}
        showFrameRate={modeRules.showFrameRateField}
        showKeyframes={modeRules.showKeyframeDiamonds}
        exportAriaLabel={modeRules.exportAriaLabel}
        onOpenShare={() => setShareOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />
    );

  return (
    <div className="relative h-svh w-screen overflow-hidden">
      <div
        className="h-full w-full"
        aria-hidden={workspace !== 'canvas'}
        inert={workspace !== 'canvas' ? true : undefined}
      >
        <EditorShell
          leftSidebar={leftSidebar}
          leftBottomDock={leftBottomDock}
          centerViewport={centerViewport}
          bottomDock={bottomDock}
          centerCornerOverlay={
            <div className="absolute bottom-3 right-3 z-30">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    data-ui="help.open"
                    variant="secondary"
                    size="icon-sm"
                    aria-label="Help"
                    className="size-6 rounded-full border border-border text-xs font-semibold shadow-md"
                  >
                    ?
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" sideOffset={8}>
                  <DropdownMenuItem data-ui="help.academy" onSelect={() => toast.info('Raylight Academy (/academy)')}>
                    Raylight academy
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    data-ui="help.keyboard-shortcuts"
                    onSelect={() => setShortcutsOpen(true)}
                  >
                    Keyboard shortcuts
                  </DropdownMenuItem>
                  <DropdownMenuItem data-ui="help.send-feedback" onSelect={() => toast.info('Send feedback')}>
                    Send feedback
                  </DropdownMenuItem>
                  <DropdownMenuItem data-ui="help.discord" onSelect={() => toast.info('Join the Discord')}>
                    Join the Discord
                  </DropdownMenuItem>
                  <DropdownMenuItem data-ui="help.contact" onSelect={() => toast.info('Contact us')}>
                    Contact us
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
          rightInspector={rightInspector}
          showLeftSidebar={showLeftSidebar && !previewMode}
          showRightSidebar={showRightSidebar && !previewMode}
          showBottomDock={modeRules.showBottomDock && showTimeline && !previewMode}
          showCanvas={showCanvas}
        />
      </div>

      {workspace !== 'canvas' ? (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-background text-xs text-muted-foreground">
              Loading workspace...
            </div>
          }
        >
          {workspace === 'generate' ? (
            <CreateWorkspace
              activeComp={activeComp}
              onSwitchWorkspace={switchWorkspace}
              onNavigateProjects={() => navigate('/projects')}
              onNewProject={handleNewProject}
              onDuplicateProject={handleDuplicateProject}
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenAepImport={() => setAepOpen(true)}
            />
          ) : workspace === 'audio' ? (
            <AudioWorkspace
              activeComp={activeComp}
              onSwitchWorkspace={switchWorkspace}
              onNavigateProjects={() => navigate('/projects')}
              onNewProject={handleNewProject}
              onDuplicateProject={handleDuplicateProject}
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenAepImport={() => setAepOpen(true)}
            />
          ) : workspace === 'footage' ? (
            <VideoWorkspace
              activeComp={activeComp}
              onSwitchWorkspace={switchWorkspace}
              onNavigateProjects={() => navigate('/projects')}
              onNewProject={handleNewProject}
              onDuplicateProject={handleDuplicateProject}
              onOpenSettings={() => setSettingsOpen(true)}
              onOpenAepImport={() => setAepOpen(true)}
            />
          ) : null}
        </Suspense>
      ) : null}

      {activeComp ? (
        <ExportModal
          open={exportOpen}
          onOpenChange={setExportOpen}
          comp={activeComp}
          currentTime={exportOpen ? usePlaybackStore.getState().currentTime : 0}
          initialFormat={!inComp || modeRules.isDesignMode ? 'image' : 'mp4'}
        />
      ) : null}

      <ShareModal open={shareOpen} onOpenChange={setShareOpen} projectId={projectId} />
      <CommandMenu open={commandOpen} onOpenChange={setCommandOpen} onExecute={handleExecuteCommand} />
      <EditorSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <KeyboardShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <AepImportDialog open={aepOpen} onOpenChange={setAepOpen} />
    </div>
  );
}
