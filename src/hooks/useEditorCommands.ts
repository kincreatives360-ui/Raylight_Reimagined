import { toast } from 'sonner';
import { deleteShot, rippleShotStartTimes, splitShotAtTime } from '@/engine/timeline/timeline-ops';
import { removeLightFromShot } from '@/engine/lighting/LightActor';
import type { AlignAxis } from '@/engine/tools/selection-geometry';
import {
  alignSelectedLayersInShot,
  distributeSelectedLayersInShot,
  flipSelectedLayersInShot,
  tidySmartSelectionInShot,
} from '@/engine/tools/selection-ops';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { duplicateLayerInShot, removeLayerById } from '@/lib/layer-tree-ops';
import { createEmptyShot, createLayer, createProjectDocument } from '@/model/factories';
import type { CompNode } from '@/model/project-document';
import { deleteProjectFromIDB } from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface UseEditorCommandsOptions {
  projectId: string;
  activeComp: CompNode | null;
  firstCompId: string | null;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  onCopySelectedLayers: (cut: boolean) => void;
  onPasteClipboardLayers: () => void;
  onAddEffectsLayer: () => void;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  onOpenSettings: () => void;
}

/**
 * Command Palette (⌘K) action dispatcher extracted from EditorRoute.tsx.
 * Reads store actions via `.getState()` so the returned callback stays lightweight and free of stale state.
 */
export function useEditorCommands(opts: UseEditorCommandsOptions): (commandId: string) => void {
  return (commandId: string) => {
    const docStore = useDocumentStore.getState();
    const uiStore = useEditorUIStore.getState();
    const pbStore = usePlaybackStore.getState();

    const getShot = (comp: CompNode | undefined | null) =>
      resolveTargetShot(comp, uiStore.activeShotId, uiStore.selectedShotId, pbStore.currentTime);

    switch (commandId) {
      case 'command.new-project': {
        const next = createProjectDocument();
        docStore.loadDocument(next);
        opts.navigate(`/editor/${next.id}`);
        break;
      }
      case 'command.switch-project':
        opts.navigate('/projects');
        break;
      case 'command.delete-project':
        void deleteProjectFromIDB(opts.projectId).catch(() => undefined);
        toast.success('Deleted project');
        opts.navigate('/projects');
        break;
      case 'command.export-mp4':
        opts.onOpenExport();
        break;
      case 'command.canvas.go-to-comp':
        if (opts.firstCompId) uiStore.setActiveComp(opts.firstCompId);
        break;
      case 'command.canvas.split-layers':
        uiStore.setActiveTool('split');
        break;
      case 'command.canvas.back-to-canvas':
        uiStore.setActiveComp(null);
        break;
      case 'command.play-pause':
        pbStore.togglePlay();
        break;
      case 'command.go-to-start':
        pbStore.seek(0);
        break;
      case 'command.go-to-end':
        pbStore.seek(pbStore.duration);
        break;
      case 'command.timeline-zoom-in':
        pbStore.setTimelineZoom(Math.min(100, pbStore.timelineZoom + 10));
        break;
      case 'command.timeline-zoom-out':
        pbStore.setTimelineZoom(Math.max(10, pbStore.timelineZoom - 10));
        break;
      case 'command.timeline-fit':
        pbStore.setTimelineZoom(40);
        break;
      case 'command.tool.select':
        uiStore.setActiveTool('select');
        break;
      case 'command.tool.scale':
        uiStore.setActiveTool('scale');
        break;
      case 'command.tool.cut':
        uiStore.setActiveTool('cut');
        break;
      case 'command.edit.flip-h':
      case 'command.edit.flip-v':
        if (opts.activeComp && uiStore.selectedLayerIds.length > 0) {
          const axis = commandId === 'command.edit.flip-h' ? 'horizontal' : 'vertical';
          const ids = uiStore.selectedLayerIds;
          const activeCompId = opts.activeComp.id;
          docStore.mutate(`Flip ${axis}`, (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
            const shot = getShot(comp);
            if (shot) flipSelectedLayersInShot(shot, ids, axis);
          });
        }
        break;
      case 'command.edit.align-left':
      case 'command.edit.align-center-h':
      case 'command.edit.align-right':
      case 'command.edit.align-top':
      case 'command.edit.align-center-v':
      case 'command.edit.align-bottom':
        if (opts.activeComp && uiStore.selectedLayerIds.length > 0) {
          const axisMap: Record<string, AlignAxis> = {
            'command.edit.align-left': 'left',
            'command.edit.align-center-h': 'center-h',
            'command.edit.align-right': 'right',
            'command.edit.align-top': 'top',
            'command.edit.align-center-v': 'center-v',
            'command.edit.align-bottom': 'bottom',
          };
          const axis = axisMap[commandId];
          const ids = uiStore.selectedLayerIds;
          const activeCompId = opts.activeComp.id;
          const compSize = { width: opts.activeComp.width, height: opts.activeComp.height };
          docStore.mutate(`Align ${axis}`, (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
            const shot = getShot(comp);
            if (shot) alignSelectedLayersInShot(shot, ids, axis, compSize, ids.length > 1 ? 'selection' : 'canvas');
          });
        }
        break;
      case 'command.edit.distribute-h':
      case 'command.edit.distribute-v':
        if (opts.activeComp && uiStore.selectedLayerIds.length >= 3) {
          const axis = commandId === 'command.edit.distribute-h' ? 'horizontal' : 'vertical';
          const ids = uiStore.selectedLayerIds;
          const activeCompId = opts.activeComp.id;
          docStore.mutate(`Distribute ${axis}`, (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
            const shot = getShot(comp);
            if (shot) distributeSelectedLayersInShot(shot, ids, axis);
          });
        }
        break;
      case 'command.edit.tidy-up':
        if (opts.activeComp && uiStore.selectedLayerIds.length >= 2) {
          const ids = uiStore.selectedLayerIds;
          const activeCompId = opts.activeComp.id;
          docStore.mutate('Tidy up selection', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
            const shot = getShot(comp);
            if (shot) tidySmartSelectionInShot(shot, ids);
          });
        }
        break;
      case 'command.split-selected':
      case 'command.split-all':
        if (opts.activeComp && opts.activeComp.shots.length > 0) {
          const activeCompId = opts.activeComp.id;
          docStore.mutate('Split shot at playhead', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
            const shot = getShot(comp);
            if (comp && shot) splitShotAtTime(comp, shot.id, pbStore.currentTime);
          });
        }
        break;
      case 'command.duplicate':
        if (opts.activeComp) {
          const ids = uiStore.selectedLayerIds;
          if (ids.length > 0) {
            const activeCompId = opts.activeComp.id;
            docStore.mutate('Duplicate selection', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
              const shot = getShot(comp);
              if (!shot) return;
              for (const id of ids) duplicateLayerInShot(shot, id);
            });
          }
        }
        break;
      case 'command.delete':
        if (opts.activeComp) {
          const activeCompId = opts.activeComp.id;
          if (uiStore.selectedCameraMoveId) {
            const moveId = uiStore.selectedCameraMoveId;
            docStore.mutate('Delete camera move', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
              for (const shot of comp?.shots ?? []) {
                if (shot.camera.moves) shot.camera.moves = shot.camera.moves.filter((m) => m.id !== moveId);
              }
            });
            uiStore.selectCameraMove(null);
          } else if (uiStore.selectedLightId) {
            const targetLightId = uiStore.selectedLightId;
            docStore.mutate('Delete light', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
              const shot = getShot(comp);
              if (shot) removeLightFromShot(shot, targetLightId);
            });
            uiStore.clearSelection();
          } else if (uiStore.selectedRoom) {
            docStore.mutate('Remove room', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
              const shot = getShot(comp);
              if (shot) shot.room.enabled = false;
            });
            uiStore.clearSelection();
          } else if (uiStore.selectedLayerIds.length > 0) {
            const ids = uiStore.selectedLayerIds;
            docStore.mutate('Delete selection', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
              if (!comp) return;
              for (const id of ids) {
                for (const s of comp.shots) {
                  if (removeLayerById(s.layers, id)) break;
                }
              }
            });
            uiStore.clearSelection();
          } else if (uiStore.selectedShotId) {
            const targetShotId = uiStore.selectedShotId;
            let nextDuration: number | null = null;
            docStore.mutate('Delete shot', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
              if (comp && deleteShot(comp, targetShotId)) {
                nextDuration = comp.shots.reduce((sum, shot) => sum + shot.duration, 0);
              }
            });
            if (nextDuration !== null) pbStore.setDuration(Math.max(1, nextDuration));
            if (uiStore.activeShotId === targetShotId) uiStore.setActiveShot(null);
            uiStore.clearSelection();
          }
        }
        break;
      case 'command.undo':
        docStore.undo();
        break;
      case 'command.redo':
        docStore.redo();
        break;
      case 'command.cut':
        opts.onCopySelectedLayers(true);
        break;
      case 'command.copy':
        opts.onCopySelectedLayers(false);
        break;
      case 'command.paste':
        opts.onPasteClipboardLayers();
        break;
      case 'command.deselect-all':
        uiStore.clearSelection();
        break;
      case 'command.add-shot':
        if (opts.activeComp) {
          const activeCompId = opts.activeComp.id;
          let newShotId: string | null = null;
          let newShotStart = 0;
          let newTotalDuration = pbStore.duration;
          docStore.mutate('Add shot', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
            if (comp) {
              const shot = createEmptyShot(`Shot ${comp.shots.length + 1}`, 0, 4);
              comp.shots.push(shot);
              rippleShotStartTimes(comp);
              newShotId = shot.id;
              newShotStart = shot.startTime;
              newTotalDuration = comp.shots.reduce((sum, s) => sum + s.duration, 0);
            }
          });
          pbStore.setDuration(Math.max(1, newTotalDuration));
          if (newShotId) uiStore.selectShot(newShotId);
          pbStore.seek(newShotStart);
          toast.success('Added new Shot');
        }
        break;
      case 'command.add-text':
        if (opts.activeComp) {
          const activeCompId = opts.activeComp.id;
          docStore.mutate('Add text', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeCompId);
            getShot(comp)?.layers.unshift(createLayer('text', 'Text'));
          });
          toast.success('Added Text layer');
        }
        break;
      case 'command.add-effects-layer':
        opts.onAddEffectsLayer();
        break;
      case 'command.toggle-sidebar':
        uiStore.togglePane('leftSidebar');
        break;
      case 'command.toggle-timeline':
        uiStore.togglePane('timeline');
        break;
      case 'command.toggle-canvas':
        uiStore.togglePane('canvas');
        break;
      case 'command.toggle-comments':
        uiStore.togglePane('comments');
        break;
      case 'command.toggle-preview-mode':
        uiStore.togglePane('previewMode');
        break;
      case 'command.toggle-agent-view':
        uiStore.setSidebarTab(uiStore.sidebarTab === 'agent' ? 'file' : 'agent');
        break;
      case 'command.ws-agents':
        uiStore.setActiveWorkspace('agents');
        break;
      case 'command.theme.light':
        opts.setTheme('light');
        break;
      case 'command.theme.dark':
        opts.setTheme('dark');
        break;
      case 'command.theme.system':
        opts.setTheme('system');
        break;
      case 'command.keyboard-shortcuts':
        opts.onOpenShortcuts();
        break;
      case 'command.editor-settings':
        opts.onOpenSettings();
        break;
      default:
        break;
    }
  };
}
