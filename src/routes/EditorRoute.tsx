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
import { findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import { WebGLCanvas } from '@/engine/webgl/WebGLCanvas';
import { disposeMediaTexturePool } from '@/engine/media/VideoTexturePool';
import { rippleShotStartTimes, splitShotAtTime } from '@/engine/timeline/timeline-ops';
import {
  duplicateLayerInShot,
  findLayerById,
  groupLayersInShot,
  moveLayerOrder,
  removeLayerById,
  ungroupLayerInShot,
  updateLayerById,
} from '@/lib/layer-tree-ops';
import { createDefaultComp, createDefaultLight, createEmptyComp, createEmptyShot, createId, createLayer, createProjectDocument } from '@/model/factories';
import type { CompNode, LayerType, ShotNode } from '@/model/project-document';
import { useTheme } from '@/providers/ThemeProvider';
import { useRouter, type WorkspaceId } from '@/router';
import { startAutosaveService } from '@/services/autosave';
import { deleteProjectFromIDB, loadProjectFromIDB, loadSnapshotsFromIDB, saveProjectToIDB, saveSnapshotToIDB } from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useEyedropperStore } from '@/stores/eyedropper-store';
import { usePlaybackStore } from '@/stores/playback-store';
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
  const undo = useDocumentStore((s) => s.undo);
  const redo = useDocumentStore((s) => s.redo);
  const loadDocument = useDocumentStore((s) => s.loadDocument);
  const loadVersions = useDocumentStore((s) => s.loadVersions);
  const createVersionSnapshot = useDocumentStore((s) => s.createVersionSnapshot);

  const workspace = useEditorUIStore((s) => s.activeWorkspace);
  const setActiveWorkspace = useEditorUIStore((s) => s.setActiveWorkspace);
  const activeCompId = useEditorUIStore((s) => s.activeCompId);
  const activeShotId = useEditorUIStore((s) => s.activeShotId);
  const bottomPanel = useEditorUIStore((s) => s.bottomPanel);
  const setActiveComp = useEditorUIStore((s) => s.setActiveComp);
  const escapeSelection = useEditorUIStore((s) => s.escapeSelection);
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
  const toggleFlag = useWebGLStore((s) => s.toggleFlag);

  const eyedropperActive = useEyedropperStore((s) => s.active);
  const cancelSampling = useEyedropperStore((s) => s.cancelSampling);

  const togglePlay = usePlaybackStore((s) => s.togglePlay);
  const seek = usePlaybackStore((s) => s.seek);
  const duration = usePlaybackStore((s) => s.duration);
  const setDuration = usePlaybackStore((s) => s.setDuration);
  const setFps = usePlaybackStore((s) => s.setFps);
  const timelineZoom = usePlaybackStore((s) => s.timelineZoom);
  const setTimelineZoom = usePlaybackStore((s) => s.setTimelineZoom);
  const setActiveTool = useEditorUIStore((s) => s.setActiveTool);
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);
  const togglePane = useEditorUIStore((s) => s.togglePane);

  const resolveTargetShot = (comp: CompNode | undefined | null): ShotNode | null => {
    if (!comp || comp.shots.length === 0) return null;
    const ui = useEditorUIStore.getState();
    const pinnedId = ui.activeShotId ?? ui.selectedShotId;
    if (pinnedId) {
      const pinned = comp.shots.find((s) => s.id === pinnedId);
      if (pinned) return pinned;
    }
    return findActiveShot(comp, usePlaybackStore.getState().currentTime) ?? comp.shots[0] ?? null;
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
  }, [projectId, initialView, loadDocument, loadVersions, setActiveWorkspace]);

  // Dispose cached GPU media textures & decode worker only when switching projects or leaving the editor
  useEffect(() => {
    return () => {
      disposeMediaTexturePool();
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

  // Global S02 hotkeys: Undo/Redo, Esc hierarchy unwind, Alt+1..4 workspaces, Shift+G guides, Shift+' pixel grid
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        if (
          window.document.querySelector(
            '[role="dialog"], [role="alertdialog"], [role="menu"], [data-radix-popper-content-wrapper]',
          )
        ) {
          return;
        }
        if (useEyedropperStore.getState().active) {
          cancelSampling();
          return;
        }
        escapeSelection();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const snap = createVersionSnapshot(
          `Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          false,
        );
        saveSnapshotToIDB(useDocumentStore.getState().document.id, snap).catch(() => {});
        toast.success('Saved snapshot to Version history');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && activeComp) {
        const uiState = useEditorUIStore.getState();
        if (uiState.selectedLightId) {
          e.preventDefault();
          const targetLightId = uiState.selectedLightId;
          mutate('Delete selected light', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = resolveTargetShot(comp);
            if (!shot) return;
            shot.lights = shot.lights.filter((l) => l.id !== targetLightId);
          });
          clearSelection();
          return;
        }
        if (uiState.selectedRoom) {
          e.preventDefault();
          mutate('Remove room', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = resolveTargetShot(comp);
            if (shot) shot.room.enabled = false;
          });
          clearSelection();
          return;
        }
        const selectedIds = uiState.selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          mutate('Delete selected layers', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            if (!comp) return;
            for (const id of selectedIds) {
              for (const s of comp.shots) {
                if (removeLayerById(s.layers, id)) break;
              }
            }
          });
          clearSelection();
          return;
        }
        if (uiState.selectedShotId) {
          e.preventDefault();
          const targetShotId = uiState.selectedShotId;
          let clearedOnly = false;
          mutate('Delete shot', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            if (!comp) return;
            if (comp.shots.length > 1) {
              comp.shots = comp.shots.filter((s) => s.id !== targetShotId);
              rippleShotStartTimes(comp);
            } else {
              const onlyShot = comp.shots.find((s) => s.id === targetShotId);
              if (onlyShot) {
                onlyShot.layers = [];
                onlyShot.lights = [];
                onlyShot.room.enabled = false;
                onlyShot.room.ambience = 0;
                clearedOnly = true;
              }
            }
          });
          if (!clearedOnly) {
            if (uiState.activeShotId === targetShotId) useEditorUIStore.getState().setActiveShot(null);
            clearSelection();
          }
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && activeComp) {
        const selectedIds = useEditorUIStore.getState().selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          let lastCloneId: string | null = null;
          mutate('Duplicate layer', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = resolveTargetShot(comp);
            if (!shot) return;
            for (const id of selectedIds) {
              const cloned = duplicateLayerInShot(shot, id);
              if (cloned) lastCloneId = cloned.id;
            }
          });
          if (lastCloneId) selectLayer(lastCloneId);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'h' && activeComp) {
        const selectedIds = useEditorUIStore.getState().selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          mutate('Toggle layer visibility', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = resolveTargetShot(comp);
            if (!shot) return;
            for (const id of selectedIds) {
              updateLayerById(shot.layers, id, (l) => { l.visible = !l.visible; });
            }
          });
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'l' && activeComp) {
        const selectedIds = useEditorUIStore.getState().selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          mutate('Toggle layer lock', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = resolveTargetShot(comp);
            if (!shot) return;
            for (const id of selectedIds) {
              updateLayerById(shot.layers, id, (l) => { l.locked = !l.locked; });
            }
          });
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === ']' || e.key === '[') && activeComp) {
        const selectedIds = useEditorUIStore.getState().selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          const dir = e.key === ']' ? 'front' : 'back';
          mutate(dir === 'front' ? 'Bring to front' : 'Send to back', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = resolveTargetShot(comp);
            if (shot) moveLayerOrder(shot.layers, selectedIds[0], dir);
          });
          return;
        }
      }
      if (e.altKey && e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        togglePane('comments');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g' && activeComp) {
        const selectedIds = useEditorUIStore.getState().selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          if (e.shiftKey) {
            mutate('Ungroup selection', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
              const shot = resolveTargetShot(comp);
              if (shot) ungroupLayerInShot(shot, selectedIds[0]);
            });
          } else {
            mutate('Group selection', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
              const shot = resolveTargetShot(comp);
              if (shot) {
                const grp = groupLayersInShot(shot, selectedIds);
                if (grp) selectLayer(grp.id);
              }
            });
          }
          return;
        }
      }
      if (e.shiftKey && e.key.toLowerCase() === 'g' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        toggleFlag('showLayoutGuides');
        return;
      }
      if (e.shiftKey && (e.key === '"' || e.code === 'Quote') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        toggleFlag('showPixelGrid');
        return;
      }
      if (e.shiftKey && (e.metaKey || e.ctrlKey) && (e.key === '"' || e.code === 'Quote')) {
        e.preventDefault();
        toggleFlag('snapToPixelGrid');
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setActiveTool('screen');
        return;
      }
      if (e.key.toLowerCase() === 'i' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (useEyedropperStore.getState().active) {
          cancelSampling();
        } else {
          useEyedropperStore.getState().startSampling((hex) => {
            navigator.clipboard?.writeText(`#${hex}`).catch(() => {});
            toast.success(`Sampled #${hex}`);
          });
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'c' && activeComp) {
        if (useEditorUIStore.getState().selectedLayerIds.length > 0) {
          e.preventDefault();
          copySelectedLayers(false);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'x' && activeComp) {
        if (useEditorUIStore.getState().selectedLayerIds.length > 0) {
          e.preventDefault();
          copySelectedLayers(true);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'v' && activeComp) {
        if (useEditorUIStore.getState().clipboardLayers.length > 0) {
          e.preventDefault();
          pasteClipboardLayers();
          return;
        }
      }
      // Tab cycles Start/End camera views when a Camera move is selected
      if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey && activeComp) {
        const ui = useEditorUIStore.getState();
        if (ui.selectedCameraMoveId) {
          e.preventDefault();
          const nextScope = ui.cycleCameraFrameScope();
          const shot = resolveTargetShot(activeComp);
          const move = shot?.camera.moves?.find((m) => m.id === ui.selectedCameraMoveId);
          if (shot && move) {
            seek(shot.startTime + (nextScope === 'start' ? move.startTime : move.startTime + move.duration));
          }
          return;
        }
      }
      // Single-key tool hotkeys (no Cmd/Ctrl/Alt); transport/shuttle hotkeys live in TransportBar.tsx
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const lower = e.key.toLowerCase();
        if (e.shiftKey && lower === 'a') { setActiveTool('animate'); return; }
        if (e.shiftKey && lower === 'c') { setActiveTool('cut'); return; }
        if (e.shiftKey && lower === 'f') { setActiveTool('orbit'); return; }
        if (e.shiftKey && lower === 'l') { setActiveTool('arrow'); return; }
        if (e.shiftKey && lower === 'i') { setSidebarTab('assets'); return; }
        if (!e.shiftKey) {
          if (lower === 'k' && !usePlaybackStore.getState().isPlaying) {
            setActiveTool('scale');
            return;
          }
          if (lower === 'v') { setActiveTool('select'); return; }
          if (lower === 'h') { setActiveTool('hand'); return; }
          if (lower === 'g') { setActiveTool('move'); return; }
          if (lower === 'y') { setActiveTool('tilt'); return; }
          if (lower === 'r') { setActiveTool('rectangle'); return; }
          if (lower === 'o') { setActiveTool('ellipse'); return; }
          if (lower === 't') { setActiveTool('text'); return; }
          if (lower === 'p') { setActiveTool('pen'); return; }
          if (lower === 'c') { setActiveTool('comment'); return; }
          if (lower === 'x') { setActiveTool('split'); return; }
          if (lower === 'f') { setActiveTool(inComp ? 'frame' : 'comp'); return; }
          if (lower === 'e') { handleAddEffectsLayer(); return; }
        }
      }
      if (!e.altKey) return;
      if (e.key === '1') switchWorkspace('canvas');
      else if (e.key === '2') switchWorkspace('generate');
      else if (e.key === '3') switchWorkspace('audio');
      else if (e.key === '4') switchWorkspace('footage');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [projectId, undo, redo, escapeSelection, toggleFlag]);

  const switchWorkspace = (next: WorkspaceId) => {
    setActiveWorkspace(next);
    const query = next === 'canvas' ? '' : `?view=${next}`;
    navigate(`/editor/${projectId}${query}`, { replace: true });
  };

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

  const handleExecuteCommand = (commandId: string) => {
    switch (commandId) {
      case 'command.new-project': {
        const next = createProjectDocument();
        loadDocument(next);
        navigate(`/editor/${next.id}`);
        break;
      }
      case 'command.switch-project':
        navigate('/projects');
        break;
      case 'command.delete-project':
        void deleteProjectFromIDB(projectId).catch(() => undefined);
        toast.success('Deleted project');
        navigate('/projects');
        break;
      case 'command.export-mp4':
        setExportOpen(true);
        break;
      case 'command.canvas.go-to-comp':
        if (document.canvas.comps[0]) setActiveComp(document.canvas.comps[0].id);
        break;
      case 'command.canvas.split-layers':
        setActiveTool('split');
        break;
      case 'command.canvas.back-to-canvas':
        setActiveComp(null);
        break;
      case 'command.play-pause':
        togglePlay();
        break;
      case 'command.go-to-start':
        seek(0);
        break;
      case 'command.go-to-end':
        seek(duration);
        break;
      case 'command.timeline-zoom-in':
        setTimelineZoom(Math.min(100, timelineZoom + 10));
        break;
      case 'command.timeline-zoom-out':
        setTimelineZoom(Math.max(10, timelineZoom - 10));
        break;
      case 'command.timeline-fit':
        setTimelineZoom(40);
        break;
      case 'command.tool.select':
        setActiveTool('select');
        break;
      case 'command.tool.cut':
        setActiveTool('cut');
        break;
      case 'command.split-selected':
      case 'command.split-all':
        if (activeComp && activeComp.shots.length > 0) {
          mutate('Split shot at playhead', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const t = usePlaybackStore.getState().currentTime;
            const shot = resolveTargetShot(comp);
            if (comp && shot) splitShotAtTime(comp, shot.id, t);
          });
        }
        break;
      case 'command.duplicate':
        if (activeComp) {
          const ids = useEditorUIStore.getState().selectedLayerIds;
          if (ids.length > 0) {
            mutate('Duplicate selection', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
              const shot = resolveTargetShot(comp);
              if (!shot) return;
              for (const id of ids) duplicateLayerInShot(shot, id);
            });
          }
        }
        break;
      case 'command.delete':
        if (activeComp) {
          const uiState = useEditorUIStore.getState();
          if (uiState.selectedLightId) {
            const targetLightId = uiState.selectedLightId;
            mutate('Delete light', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
              const shot = resolveTargetShot(comp);
              if (shot) shot.lights = shot.lights.filter((l) => l.id !== targetLightId);
            });
            clearSelection();
          } else if (uiState.selectedRoom) {
            mutate('Remove room', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
              const shot = resolveTargetShot(comp);
              if (shot) shot.room.enabled = false;
            });
            clearSelection();
          } else {
            const ids = uiState.selectedLayerIds;
            if (ids.length > 0) {
              mutate('Delete selection', (draft) => {
                const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
                const shot = resolveTargetShot(comp);
                if (!shot) return;
                for (const id of ids) removeLayerById(shot.layers, id);
              });
              clearSelection();
            }
          }
        }
        break;
      case 'command.undo':
        undo();
        break;
      case 'command.redo':
        redo();
        break;
      case 'command.cut':
        copySelectedLayers(true);
        break;
      case 'command.copy':
        copySelectedLayers(false);
        break;
      case 'command.paste':
        pasteClipboardLayers();
        break;
      case 'command.deselect-all':
        clearSelection();
        break;
      case 'command.add-shot':
        if (activeComp) {
          let newShotId: string | null = null;
          let newShotStart = 0;
          let newTotalDuration = duration;
          mutate('Add shot', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            if (comp) {
              const shot = createEmptyShot(`Shot ${comp.shots.length + 1}`, 0, 4);
              comp.shots.push(shot);
              rippleShotStartTimes(comp);
              newShotId = shot.id;
              newShotStart = shot.startTime;
              newTotalDuration = comp.shots.reduce((sum, s) => sum + s.duration, 0);
            }
          });
          setDuration(Math.max(1, newTotalDuration));
          if (newShotId) useEditorUIStore.getState().selectShot(newShotId);
          seek(newShotStart);
          toast.success('Added new Shot');
        }
        break;
      case 'command.add-text':
        if (activeComp) {
          mutate('Add text', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            resolveTargetShot(comp)?.layers.unshift(createLayer('text', 'Text'));
          });
          toast.success('Added Text layer');
        }
        break;
      case 'command.add-effects-layer':
        handleAddEffectsLayer();
        break;
      case 'command.toggle-sidebar':
        togglePane('leftSidebar');
        break;
      case 'command.toggle-timeline':
        togglePane('timeline');
        break;
      case 'command.toggle-canvas':
        togglePane('canvas');
        break;
      case 'command.toggle-comments':
        togglePane('comments');
        break;
      case 'command.toggle-preview-mode':
        togglePane('previewMode');
        break;
      case 'command.toggle-agent-view':
        setSidebarTab(sidebarTab === 'agent' ? 'file' : 'agent');
        break;
      case 'command.theme.light':
        setTheme('light');
        break;
      case 'command.theme.dark':
        setTheme('dark');
        break;
      case 'command.theme.system':
        setTheme('system');
        break;
      case 'command.keyboard-shortcuts':
        setShortcutsOpen(true);
        break;
      case 'command.editor-settings':
        setSettingsOpen(true);
        break;
      default:
        break;
    }
  };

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
