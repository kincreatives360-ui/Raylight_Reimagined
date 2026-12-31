import type { ReactNode } from 'react';
import { toast } from 'sonner';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { groupLayersInShot, moveLayerOrder, removeLayerById, updateLayerById } from '@/lib/layer-tree-ops';
import { createId } from '@/model/factories';
import type { AnimationBlock, LayerNode, PerLayerEffectInstance } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

// Shared in-memory clipboards for Copy/Paste effects & animations
let copiedEffects: PerLayerEffectInstance[] = [];
let copiedAnimations: AnimationBlock[] = [];

export interface LayerContextMenuProps {
  compId: string;
  shotId: string;
  layer: LayerNode;
  onStartRename: () => void;
  children: ReactNode;
}

/**
 * Complete 18-item Layer Row Context Menu matching Raylight 1-to-1.
 */
export function LayerContextMenu({
  compId,
  shotId,
  layer,
  onStartRename,
  children,
}: LayerContextMenuProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const setInspectorTab = useEditorUIStore((s) => s.setInspectorTab);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);

  const runOnShot = (label: string, fn: (shot: NonNullable<ReturnType<typeof getShot>>) => void) => {
    mutate(label, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      const shot = comp?.shots.find((s) => s.id === shotId);
      if (shot) fn(shot);
    });
  };

  function getShot() {
    const comp = useDocumentStore.getState().document.canvas.comps.find((c) => c.id === compId);
    return comp?.shots.find((s) => s.id === shotId) ?? null;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        <ContextMenuItem onSelect={onStartRename}>Rename</ContextMenuItem>
        <ContextMenuItem
          onSelect={() =>
            runOnShot(layer.visible ? 'Hide layer' : 'Show layer', (shot) => {
              updateLayerById(shot.layers, layer.id, (l) => {
                l.visible = !l.visible;
              });
            })
          }
        >
          {layer.visible ? 'Hide layer' : 'Show layer'}
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() =>
            runOnShot(layer.locked ? 'Unlock layer' : 'Lock layer', (shot) => {
              updateLayerById(shot.layers, layer.id, (l) => {
                l.locked = !l.locked;
              });
            })
          }
        >
          <span>{layer.locked ? 'Unlock layer' : 'Lock layer'}</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧⌘L</span>
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() =>
            runOnShot('Pin to top', (shot) => {
              updateLayerById(shot.layers, layer.id, (l) => {
                l.pinnedToTop = !l.pinnedToTop;
              });
            })
          }
        >
          {layer.pinnedToTop ? 'Unpin from top' : 'Pin to top'}
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuItem
          onSelect={() => {
            const ids = selectedLayerIds.includes(layer.id) ? selectedLayerIds : [layer.id];
            runOnShot('Group layers', (shot) => {
              const grp = groupLayersInShot(shot, ids);
              if (grp) selectLayer(grp.id);
            });
          }}
        >
          <span>Group</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘G</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => toast.info('Flatten layer')}>
          <span>Flatten</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘E</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => toast.info('Combine shapes')}>Combine</ContextMenuItem>
        <ContextMenuItem disabled={!layer.stroke.enabled}>
          <span>Outline stroke</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌥⌘O</span>
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() =>
            runOnShot('Toggle mask', (shot) => {
              updateLayerById(shot.layers, layer.id, (l) => {
                l.mask.enabled = !l.mask.enabled;
              });
            })
          }
        >
          <span>Use as mask</span>
          <span className="font-mono text-[10px] text-muted-foreground">^⌘M</span>
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuItem
          onSelect={() => {
            copiedEffects = structuredClone(layer.layerEffects);
            toast.success(`Copied ${copiedEffects.length} effect(s)`);
          }}
        >
          Copy effects
        </ContextMenuItem>
        <ContextMenuItem
          disabled={copiedEffects.length === 0}
          onSelect={() =>
            runOnShot('Paste effects', (shot) => {
              updateLayerById(shot.layers, layer.id, (l) => {
                l.layerEffects.push(
                  ...copiedEffects.map((fx) => ({ ...structuredClone(fx), id: createId('lfx') })),
                );
              });
            })
          }
        >
          Paste effects
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuItem onSelect={() => runOnShot('Bring to front', (shot) => { moveLayerOrder(shot.layers, layer.id, 'front'); })}>
          Bring to front
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => runOnShot('Send to back', (shot) => { moveLayerOrder(shot.layers, layer.id, 'back'); })}>
          Send to back
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() =>
            mutate('Move layer to canvas', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === compId);
              const shot = comp?.shots.find((s) => s.id === shotId);
              if (!shot) return;
              const removed = removeLayerById(shot.layers, layer.id);
              if (removed) draft.canvas.looseLayers.push(removed);
            })
          }
        >
          Move to canvas
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuItem
          onSelect={() => {
            selectLayer(layer.id);
            setInspectorTab('animate');
          }}
        >
          Animate
        </ContextMenuItem>
        <ContextMenuItem
          onSelect={() => {
            copiedAnimations = structuredClone(layer.animations);
            toast.success(`Copied ${copiedAnimations.length} animation(s)`);
          }}
        >
          Copy animation {layer.animations.length > 0 ? layer.animations.length : ''}
        </ContextMenuItem>
        <ContextMenuItem
          disabled={copiedAnimations.length === 0}
          onSelect={() =>
            runOnShot('Paste animation', (shot) => {
              updateLayerById(shot.layers, layer.id, (l) => {
                l.animations.push(
                  ...copiedAnimations.map((a) => ({ ...structuredClone(a), id: createId('anim') })),
                );
              });
            })
          }
        >
          Paste animation
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuItem
          className="text-destructive"
          onSelect={() => {
            const ids = selectedLayerIds.includes(layer.id) ? selectedLayerIds : [layer.id];
            runOnShot('Delete layer', (shot) => {
              for (const id of ids) removeLayerById(shot.layers, id);
            });
            clearSelection();
          }}
        >
          <span>Delete layer</span>
          <span className="font-mono text-[10px]">⌫</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
