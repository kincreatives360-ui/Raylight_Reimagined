import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { deleteShot } from '@/engine/timeline/timeline-ops';
import { removeLightFromShot } from '@/engine/lighting/LightActor';
import { createSolidFillPaint, ensureLayerFills, syncLegacyFill } from '@/engine/paint/paint-model';
import { computeNudgeDelta } from '@/engine/tools/selection-geometry';
import { flipSelectedLayersInShot, nudgeSelectedLayersInShot } from '@/engine/tools/selection-ops';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import {
  cloneLayerWithFreshIds,
  duplicateLayerInShot,
  findLayerById,
  groupLayersInShot,
  moveLayerOrder,
  removeLayerById,
  ungroupLayerInShot,
  updateLayerById,
} from '@/lib/layer-tree-ops';
import { createId } from '@/model/factories';
import type { CompNode } from '@/model/project-document';
import type { WorkspaceId } from '@/router';
import { saveSnapshotToIDB } from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useEyedropperStore } from '@/stores/eyedropper-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { useWebGLStore } from '@/stores/webgl-store';

export interface UseEditorHotkeysOptions {
  activeComp: CompNode | null;
  inComp: boolean;
  onToggleCommandPalette: () => void;
  onCopySelectedLayers: (cut: boolean) => void;
  onPasteClipboardLayers: () => void;
  onAddEffectsLayer: () => void;
  onSwitchWorkspace: (next: WorkspaceId) => void;
}

/**
 * Global editor keyboard shortcuts (`⌘K`, `Esc`, `⌘Z`/`⇧⌘Z`, `⌫`, `⌘D`, `⌘G`, `⌘C`/`X`/`V`,
 * `Tab` camera scope, single-key tools, and `⌥1..4` workspaces).
 * Uses a ref to always read fresh callbacks/comp state with zero listener churn.
 */
export function useEditorHotkeys(opts: UseEditorHotkeysOptions): void {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    const getShot = (comp: CompNode | undefined | null) => {
      const ui = useEditorUIStore.getState();
      return resolveTargetShot(comp, ui.activeShotId, ui.selectedShotId, usePlaybackStore.getState().currentTime);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return;

      const {
        activeComp,
        inComp,
        onToggleCommandPalette,
        onCopySelectedLayers,
        onPasteClipboardLayers,
        onAddEffectsLayer,
        onSwitchWorkspace,
      } = optsRef.current;

      const docStore = useDocumentStore.getState();
      const uiStore = useEditorUIStore.getState();
      const webglStore = useWebGLStore.getState();
      const eyedropper = useEyedropperStore.getState();

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onToggleCommandPalette();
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
        if (eyedropper.active) {
          eyedropper.cancelSampling();
          return;
        }
        uiStore.escapeSelection();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const snap = docStore.createVersionSnapshot(
          `Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          false,
        );
        saveSnapshotToIDB(docStore.document.id, snap).catch(() => {});
        toast.success('Saved snapshot to Version history');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) docStore.redo();
        else docStore.undo();
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'Delete') && activeComp) {
        if (uiStore.selectedCameraMoveId) {
          e.preventDefault();
          const moveId = uiStore.selectedCameraMoveId;
          docStore.mutate('Delete camera move', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            for (const shot of comp?.shots ?? []) {
              if (shot.camera.moves) shot.camera.moves = shot.camera.moves.filter((m) => m.id !== moveId);
            }
          });
          uiStore.selectCameraMove(null);
          return;
        }
        if (uiStore.selectedLightId) {
          e.preventDefault();
          const targetLightId = uiStore.selectedLightId;
          docStore.mutate('Delete selected light', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = getShot(comp);
            if (!shot) return;
            removeLightFromShot(shot, targetLightId);
          });
          uiStore.clearSelection();
          return;
        }
        if (uiStore.selectedRoom) {
          e.preventDefault();
          docStore.mutate('Remove room', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = getShot(comp);
            if (shot) shot.room.enabled = false;
          });
          uiStore.clearSelection();
          return;
        }
        const selectedIds = uiStore.selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          docStore.mutate('Delete selected layers', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            if (!comp) return;
            for (const id of selectedIds) {
              for (const s of comp.shots) {
                if (removeLayerById(s.layers, id)) break;
              }
            }
          });
          uiStore.clearSelection();
          return;
        }
        if (uiStore.selectedShotId) {
          e.preventDefault();
          const targetShotId = uiStore.selectedShotId;
          let nextDuration: number | null = null;
          docStore.mutate('Delete shot', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            if (comp && deleteShot(comp, targetShotId)) {
              nextDuration = comp.shots.reduce((sum, shot) => sum + shot.duration, 0);
            }
          });
          if (nextDuration !== null) usePlaybackStore.getState().setDuration(Math.max(1, nextDuration));
          if (uiStore.activeShotId === targetShotId) uiStore.setActiveShot(null);
          uiStore.clearSelection();
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && activeComp) {
        const selectedIds = uiStore.selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          let lastCloneId: string | null = null;
          docStore.mutate('Duplicate layer', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = getShot(comp);
            if (!shot) return;
            for (const id of selectedIds) {
              const cloned = duplicateLayerInShot(shot, id);
              if (cloned) lastCloneId = cloned.id;
            }
          });
          if (lastCloneId) uiStore.selectLayer(lastCloneId);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'h' && activeComp) {
        const selectedIds = uiStore.selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          docStore.mutate('Toggle layer visibility', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = getShot(comp);
            if (!shot) return;
            for (const id of selectedIds) {
              updateLayerById(shot.layers, id, (l) => { l.visible = !l.visible; });
            }
          });
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.key.toLowerCase() === 'k' && activeComp) {
        const targetId = uiStore.selectedLayerIds[0];
        if (targetId) {
          e.preventDefault();
          const shot = getShot(activeComp);
          const source = shot ? findLayerById(shot.layers, targetId) : null;
          if (source) {
            const cloned = cloneLayerWithFreshIds(source, new Map(), 0, false);
            docStore.mutate('Create component', (draft) => {
              if (!draft.savedComponents) draft.savedComponents = [];
              draft.savedComponents.push({ id: createId('cmp'), name: source.name, layer: cloned });
            });
            toast.success(`Saved "${source.name}" as component`);
          }
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'l' && activeComp) {
        const selectedIds = uiStore.selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          docStore.mutate('Toggle layer lock', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = getShot(comp);
            if (!shot) return;
            for (const id of selectedIds) {
              updateLayerById(shot.layers, id, (l) => { l.locked = !l.locked; });
            }
          });
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === ']' || e.key === '[') && activeComp) {
        const selectedIds = uiStore.selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          const dir = e.key === ']' ? 'front' : 'back';
          docStore.mutate(dir === 'front' ? 'Bring to front' : 'Send to back', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = getShot(comp);
            if (shot) moveLayerOrder(shot.layers, selectedIds[0], dir);
          });
          return;
        }
      }
      if (e.altKey && e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        uiStore.togglePane('comments');
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g' && activeComp) {
        const selectedIds = uiStore.selectedLayerIds;
        if (selectedIds.length > 0) {
          e.preventDefault();
          if (e.shiftKey) {
            docStore.mutate('Ungroup selection', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
              const shot = getShot(comp);
              if (shot) ungroupLayerInShot(shot, selectedIds[0]);
            });
          } else {
            let groupId: string | null = null;
            docStore.mutate('Group selection', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
              const shot = getShot(comp);
              if (shot) {
                const grp = groupLayersInShot(shot, selectedIds);
                if (grp) groupId = grp.id;
              }
            });
            if (groupId) uiStore.selectLayer(groupId);
          }
          return;
        }
      }
      if (e.shiftKey && e.key.toLowerCase() === 'g' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        webglStore.toggleFlag('showLayoutGuides');
        return;
      }
      if (e.shiftKey && (e.key === '"' || e.code === 'Quote') && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        webglStore.toggleFlag('showPixelGrid');
        return;
      }
      if (e.shiftKey && (e.metaKey || e.ctrlKey) && (e.key === '"' || e.code === 'Quote')) {
        e.preventDefault();
        webglStore.toggleFlag('snapToPixelGrid');
        return;
      }
      if (e.altKey && e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        uiStore.setActiveTool('screen');
        return;
      }
      if (e.key.toLowerCase() === 'i' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (eyedropper.active) {
          eyedropper.cancelSampling();
        } else {
          const targetCompId = activeComp?.id ?? null;
          const targetIds = [...uiStore.selectedLayerIds];
          eyedropper.startSampling((hex) => {
            navigator.clipboard?.writeText(`#${hex}`).catch(() => {});
            if (targetCompId && targetIds.length > 0) {
              const latestDoc = useDocumentStore.getState();
              latestDoc.mutate('Sample fill color', (draft) => {
                const comp = draft.canvas.comps.find((c) => c.id === targetCompId);
                const shot = getShot(comp);
                if (!shot) return;
                for (const id of targetIds) {
                  updateLayerById(shot.layers, id, (l) => {
                    const fills = ensureLayerFills(l);
                    let updated = false;
                    for (let i = fills.length - 1; i >= 0; i--) {
                      const f = fills[i];
                      if (f.enabled && f.type === 'solid') {
                        f.color = hex;
                        updated = true;
                        break;
                      }
                    }
                    if (!updated) {
                      fills.push(createSolidFillPaint(hex, 100, true));
                    }
                    syncLegacyFill(l);
                  });
                }
              });
              toast.success(`Applied #${hex} to fill`);
            } else {
              toast.success(`Sampled #${hex}`);
            }
          });
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'c' && activeComp) {
        if (uiStore.selectedLayerIds.length > 0) {
          e.preventDefault();
          onCopySelectedLayers(false);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'x' && activeComp) {
        if (uiStore.selectedLayerIds.length > 0) {
          e.preventDefault();
          onCopySelectedLayers(true);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'v' && activeComp) {
        if (uiStore.clipboardLayers.length > 0) {
          e.preventDefault();
          onPasteClipboardLayers();
          return;
        }
      }
      if (e.key === 'Tab' && !e.metaKey && !e.ctrlKey && !e.altKey && activeComp) {
        if (uiStore.selectedCameraMoveId) {
          e.preventDefault();
          const nextScope = uiStore.cycleCameraFrameScope();
          const shot = activeComp.shots.find((s) => s.id === uiStore.selectedCameraMoveShotId) ?? getShot(activeComp);
          const move = shot?.camera.moves?.find((m) => m.id === uiStore.selectedCameraMoveId);
          if (shot && move) {
            usePlaybackStore
              .getState()
              .seek(shot.startTime + (nextScope === 'start' ? move.startTime : move.startTime + move.duration));
          }
          return;
        }
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const hasOpenPopup = Boolean(
          window.document.querySelector(
            '[role="dialog"], [role="alertdialog"], [role="menu"], [data-radix-popper-content-wrapper]',
          ),
        );
        // Arrow-key nudge (1px normal, 10px with Shift) for selected unlocked layers
        const nudge = computeNudgeDelta(e.key, e.shiftKey);
        if (nudge && !hasOpenPopup && activeComp && inComp && uiStore.selectedLayerIds.length > 0 && !uiStore.vectorEditLayerId) {
          e.preventDefault();
          const ids = uiStore.selectedLayerIds;
          docStore.mutate('Nudge selection', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = getShot(comp);
            if (shot) nudgeSelectedLayersInShot(shot, ids, nudge.dx, nudge.dy);
          });
          return;
        }

        const lower = e.key.toLowerCase();
        if (e.shiftKey && lower === 'h' && !hasOpenPopup && activeComp && inComp && uiStore.selectedLayerIds.length > 0) {
          e.preventDefault();
          const ids = uiStore.selectedLayerIds;
          docStore.mutate('Flip horizontal', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = getShot(comp);
            if (shot) flipSelectedLayersInShot(shot, ids, 'horizontal');
          });
          return;
        }
        if (e.shiftKey && lower === 'v' && !hasOpenPopup && activeComp && inComp && uiStore.selectedLayerIds.length > 0) {
          e.preventDefault();
          const ids = uiStore.selectedLayerIds;
          docStore.mutate('Flip vertical', (draft) => {
            const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
            const shot = getShot(comp);
            if (shot) flipSelectedLayersInShot(shot, ids, 'vertical');
          });
          return;
        }
        if (e.shiftKey && lower === 'a') { uiStore.setActiveTool('animate'); return; }
        if (e.shiftKey && lower === 'c') { uiStore.setActiveTool('cut'); return; }
        if (e.shiftKey && lower === 'f') {
          if (uiStore.cameraViewMode === 'free-inspection') uiStore.returnToAuthoredCamera();
          else uiStore.setActiveTool('orbit');
          return;
        }
        if (e.shiftKey && lower === 'r' && !inComp) { uiStore.setActiveTool('frame'); return; }
        if (e.shiftKey && lower === 'l') { uiStore.setActiveTool('arrow'); return; }
        if (e.shiftKey && lower === 'i') { uiStore.setSidebarTab('assets'); return; }
        if (!e.shiftKey) {
          if (lower === 'k' && !usePlaybackStore.getState().isPlaying) {
            uiStore.setActiveTool('scale');
            return;
          }
          if (lower === 'v') { uiStore.setActiveTool('select'); return; }
          if (lower === 'h') { uiStore.setActiveTool('hand'); return; }
          if (lower === 'g') { uiStore.setActiveTool('move'); return; }
          if (lower === 'y') { uiStore.setActiveTool('tilt'); return; }
          if (lower === 'r') { uiStore.setActiveTool('rectangle'); return; }
          if (lower === 'o') { uiStore.setActiveTool('ellipse'); return; }
          if (lower === 'n') { uiStore.setActiveTool('line'); return; }
          if (lower === 't') { uiStore.setActiveTool('text'); return; }
          if (lower === 'p') { uiStore.setActiveTool('pen'); return; }
          if (lower === 'c') { uiStore.setActiveTool('comment'); return; }
          if (lower === 'x') { uiStore.setActiveTool('split'); return; }
          if (lower === 'f') { uiStore.setActiveTool(inComp ? 'frame' : 'comp'); return; }
          if (lower === 'e') { onAddEffectsLayer(); return; }
        }
      }
      if (!e.altKey) return;
      if (e.key === '1') onSwitchWorkspace('canvas');
      else if (e.key === '2') onSwitchWorkspace('agents');
      else if (e.key === '3') onSwitchWorkspace('generate');
      else if (e.key === '4') onSwitchWorkspace('audio');
      else if (e.key === '5') onSwitchWorkspace('footage');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
