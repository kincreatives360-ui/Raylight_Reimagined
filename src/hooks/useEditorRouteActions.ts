import type { MouseEvent } from 'react';
import * as THREE from 'three';
import { toast } from 'sonner';
import { configureCompCamera } from '@/engine/webgl/CameraController';
import { viewportToNdc } from '@/engine/webgl/camera-coordinates';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import { createDefaultLight, createLayer, createProjectDocument, createId } from '@/model/factories';
import type { CompNode, LayerType, LightType, ShotNode } from '@/model/project-document';
import type { WorkspaceId } from '@/router';
import { useEditorCommands } from '@/hooks/useEditorCommands';
import { useEditorHotkeys } from '@/hooks/useEditorHotkeys';
import { removeLayerById } from '@/lib/layer-tree-ops';
import { resolveTargetShot as resolveCompTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { saveProjectToIDB } from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface EditorRouteActionsOptions {
  projectId: string;
  activeComp: CompNode | null;
  firstCompId: string | null;
  inComp: boolean;
  navigate: (to: string, options?: { replace?: boolean }) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  setCommandOpen: (update: (open: boolean) => boolean) => void;
  setExportOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
}

export function useEditorRouteActions({
  projectId,
  activeComp,
  firstCompId,
  inComp,
  navigate,
  setTheme,
  setCommandOpen,
  setExportOpen,
  setShortcutsOpen,
  setSettingsOpen,
}: EditorRouteActionsOptions) {
  const mutate = useDocumentStore((state) => state.mutate);
  const loadDocument = useDocumentStore((state) => state.loadDocument);
  const selectLayer = useEditorUIStore((state) => state.selectLayer);
  const activeTool = useEditorUIStore((state) => state.activeTool);
  const selectedLayerIds = useEditorUIStore((state) => state.selectedLayerIds);
  const clearSelection = useEditorUIStore((state) => state.clearSelection);
  const setActiveWorkspace = useEditorUIStore((state) => state.setActiveWorkspace);
  const setActiveTool = useEditorUIStore((state) => state.setActiveTool);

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
      for (const layer of list) {
        if (selectedIds.includes(layer.id)) collected.push(structuredClone(layer));
        else if (layer.children) findInList(layer.children);
      }
    };
    findInList(shot.layers);
    if (collected.length === 0) return;
    useEditorUIStore.getState().setClipboardLayers(collected);
    if (cut) {
      mutate('Cut selection', (draft) => {
        const comp = draft.canvas.comps.find((candidate) => candidate.id === activeComp.id);
        const targetShot = resolveTargetShot(comp);
        if (!targetShot) return;
        for (const id of selectedIds) removeLayerById(targetShot.layers, id);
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
      const comp = draft.canvas.comps.find((candidate) => candidate.id === activeComp.id);
      const shot = resolveTargetShot(comp);
      if (shot) for (const clone of clones) shot.layers.unshift(clone);
    });
    if (clones[0]) selectLayer(clones[0].id);
    toast.success(`Pasted ${clones.length} layer(s)`);
  };

  const switchWorkspace = (next: WorkspaceId) => {
    setActiveWorkspace(next);
    navigate(`/editor/${projectId}${next === 'canvas' ? '' : `?view=${next}`}`, { replace: true });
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
    void saveProjectToIDB(clone).catch(() => {});
    loadDocument(clone);
    navigate(`/editor/${clone.id}`);
    toast.success(`Duplicated as "${clone.name}"`);
  };

  const handleAddLayer = (type: LayerType) => {
    if (!activeComp || activeComp.shots.length === 0) return;
    const label = type.charAt(0).toUpperCase() + type.slice(1);
    const created = createLayer(type, label);
    mutate(`Add ${label}`, (draft) => {
      const comp = draft.canvas.comps.find((candidate) => candidate.id === activeComp.id);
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

  const handleViewportClick = (e: MouseEvent<HTMLDivElement>) => {
    const ui = useEditorUIStore.getState();
    if (!inComp || !activeComp) return;
    if (
      ui.activeTool === 'place-spot' ||
      ui.activeTool === 'place-point' ||
      ui.activeTool === 'place-area' ||
      ui.activeTool === 'place-sun'
    ) {
      if (activeComp.shots.length === 0) return;
      const lightType: LightType =
        ui.activeTool === 'place-spot'
          ? 'Spot'
          : ui.activeTool === 'place-point'
            ? 'Point'
            : ui.activeTool === 'place-area'
              ? 'Area'
              : 'Sun';
      const rect = e.currentTarget.getBoundingClientRect();
      let lx = 1.4;
      let ly = -5.7;
      if (rect.width > 0 && rect.height > 0) {
        const view = new THREE.PerspectiveCamera();
        const time = usePlaybackStore.getState().getPreviewTime();
        const frame = resolveCameraFrame(activeComp, time);
        const orbit = { ...ui.freeOrbit, ...ui.viewportPan, pinnedCamera: ui.pinnedCamera };
        configureCompCamera(view, activeComp.width, activeComp.height, activeComp.lensMm, orbit, frame.camera, {
          width: rect.width,
          height: rect.height,
          paddingPx: 12,
        });
        const ndc = viewportToNdc(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
        const ray = new THREE.Raycaster();
        ray.setFromCamera(ndc, view);
        const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
        if (hit) {
          lx = Math.round((hit.x / 120) * 100) / 100;
          ly = Math.round((-hit.y / 120) * 100) / 100;
        }
      }
      const light = createDefaultLight(lightType);
      light.position.x = lx;
      light.position.y = ly;
      light.aimAt.x = Math.round(lx * 0.35 * 100) / 100;
      light.aimAt.y = Math.round(ly * 0.35 * 100) / 100;
      let targetName = 'Shot';
      mutate(`Add ${lightType} light`, (draft) => {
        const comp = draft.canvas.comps.find((candidate) => candidate.id === activeComp.id);
        const shot = resolveTargetShot(comp);
        if (!shot) return;
        targetName = shot.name;
        shot.room.enabled = true;
        shot.lights.push(light);
      });
      ui.selectLight(light.id);
      setActiveTool('select');
      toast.success(`Added ${lightType} light to ${targetName}`);
      return;
    }
    if (ui.activeTool === 'comment') {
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
      ui.setRightPanelMode('comments');
      setActiveTool('select');
      toast.success('Dropped comment pin');
    } else if (ui.activeTool === 'text') {
      handleAddLayer('text');
    }
  };

  const handleAddEffectsLayer = () => {
    if (!activeComp || activeComp.shots.length === 0) return;
    mutate('Add effects layer', (draft) => {
      const comp = draft.canvas.comps.find((candidate) => candidate.id === activeComp.id);
      resolveTargetShot(comp)?.layers.unshift(createLayer('effects', 'Effects'));
    });
    toast.success('Added Effects adjustment layer');
  };

  const handleAddLight = (type: 'Room' | 'Spot' | 'Point' | 'Area' | 'Sun' | 'Key light') => {
    if (!activeComp || activeComp.shots.length === 0) return;
    let targetName = 'Shot';
    let createdLightId: string | null = null;
    mutate(`Add ${type}`, (draft) => {
      const comp = draft.canvas.comps.find((candidate) => candidate.id === activeComp.id);
      const shot = resolveTargetShot(comp);
      if (!shot) return;
      targetName = shot.name;
      shot.room.enabled = true;
      if (type !== 'Room') {
        const light = createDefaultLight(type);
        createdLightId = light.id;
        shot.lights.push(light);
      }
    });
    if (type === 'Room') useEditorUIStore.getState().selectRoom();
    else if (createdLightId) useEditorUIStore.getState().selectLight(createdLightId);
    toast.success(`Added ${type} to ${targetName}`);
  };

  const handleExecuteCommand = useEditorCommands({
    projectId,
    activeComp,
    firstCompId,
    navigate,
    setTheme,
    onCopySelectedLayers: copySelectedLayers,
    onPasteClipboardLayers: pasteClipboardLayers,
    onAddEffectsLayer: handleAddEffectsLayer,
    onOpenExport: () => setExportOpen(true),
    onOpenShortcuts: () => setShortcutsOpen(true),
    onOpenSettings: () => setSettingsOpen(true),
  });

  useEditorHotkeys({
    activeComp,
    inComp,
    onToggleCommandPalette: () => setCommandOpen((open) => !open),
    onCopySelectedLayers: copySelectedLayers,
    onPasteClipboardLayers: pasteClipboardLayers,
    onAddEffectsLayer: handleAddEffectsLayer,
    onSwitchWorkspace: switchWorkspace,
  });

  return {
    switchWorkspace,
    handleNewProject,
    handleDuplicateProject,
    handleAddLayer,
    handleViewportClick,
    handleAddEffectsLayer,
    handleAddLight,
    handleExecuteCommand,
    resolveTargetShot,
    activeTool,
    selectedLayerIds,
  };
}
