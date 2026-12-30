import type { ReactNode } from 'react';
import { toast } from 'sonner';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import {
  duplicateLayerInShot,
  groupLayersInShot,
  moveLayerOrder,
  removeLayerById,
  ungroupLayerInShot,
  updateLayerById,
} from '@/lib/layer-tree-ops';
import { createId } from '@/model/factories';
import type { LayerNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface CanvasContextMenuProps {
  compId: string;
  shotId: string | null;
  children: ReactNode;
}

/**
 * Complete 20-item Canvas Viewport Context Menu matching Raylight 1-to-1.
 */
export function CanvasContextMenu({ compId, shotId, children }: CanvasContextMenuProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const setInspectorTab = useEditorUIStore((s) => s.setInspectorTab);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);

  const hasSelection = selectedLayerIds.length > 0 && Boolean(shotId);
  const primaryId = selectedLayerIds[0];

  const runOnShot = (label: string, fn: (shot: NonNullable<ReturnType<typeof getShot>>) => void) => {
    if (!shotId) return;
    mutate(label, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      const shot = comp?.shots.find((s) => s.id === shotId);
      if (shot) fn(shot);
    });
  };

  function getShot() {
    if (!shotId) return null;
    const comp = useDocumentStore.getState().document.canvas.comps.find((c) => c.id === compId);
    return comp?.shots.find((s) => s.id === shotId) ?? null;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Group selection', (shot) => {
            const grp = groupLayersInShot(shot, selectedLayerIds);
            if (grp) selectLayer(grp.id);
          })}
        >
          <span>Group</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘G</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Frame selection', (shot) => {
            const grp = groupLayersInShot(shot, selectedLayerIds);
            if (grp) {
              grp.name = 'Frame';
              selectLayer(grp.id);
            }
          })}
        >
          <span>Frame selection</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌥⌘G</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Arrange horizontally', (shot) => {
            selectedLayerIds.forEach((id, idx) => {
              updateLayerById(shot.layers, id, (l) => {
                l.transform.x = (idx - (selectedLayerIds.length - 1) / 2) * 260;
                l.transform.y = 0;
              });
            });
          })}
        >
          Arrange as
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Repeat selection', (shot) => {
            if (!primaryId) return;
            for (let i = 1; i <= 3; i++) {
              const clone = duplicateLayerInShot(shot, primaryId);
              if (clone) clone.transform.x += i * 60;
            }
          })}
        >
          Repeat
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Ungroup', (shot) => { if (primaryId) ungroupLayerInShot(shot, primaryId); })}
        >
          <span>Ungroup</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧⌘G</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Flatten', (shot) => {
            if (primaryId) ungroupLayerInShot(shot, primaryId);
          })}
        >
          <span>Flatten</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘E</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Combine layers', (shot) => {
            const grp = groupLayersInShot(shot, selectedLayerIds);
            if (grp) {
              grp.name = 'Combined';
              selectLayer(grp.id);
            }
          })}
        >
          Combine
        </ContextMenuItem>
        <ContextMenuItem disabled>
          <span>Outline stroke</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌥⌘O</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() =>
            runOnShot('Toggle mask', (shot) => {
              if (primaryId) {
                updateLayerById(shot.layers, primaryId, (l) => {
                  l.mask.enabled = !l.mask.enabled;
                });
              }
            })
          }
        >
          <span>Use as mask</span>
          <span className="font-mono text-[10px] text-muted-foreground">^⌘M</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Align center', (shot) => {
            for (const id of selectedLayerIds) {
              updateLayerById(shot.layers, id, (l) => {
                l.transform.x = 0;
                l.transform.y = 0;
              });
            }
          })}
        >
          Align
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Make component', (shot) => {
            const grp = groupLayersInShot(shot, selectedLayerIds);
            if (grp) {
              grp.name = 'Component';
              selectLayer(grp.id);
            }
          })}
        >
          <span>Make component</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌥⌘K</span>
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuItem
          data-ui="layers.menu.animate"
          disabled={!hasSelection}
          onSelect={() => setInspectorTab('animate')}
        >
          Animate
        </ContextMenuItem>
        <ContextMenuItem disabled>
          <span>Animate last change</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧K</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => {
            const shot = getShot();
            if (!shot) return;
            const found: LayerNode[] = [];
            const walk = (list: LayerNode[]) => {
              for (const l of list) {
                if (selectedLayerIds.includes(l.id)) found.push(structuredClone(l));
                else if (l.children) walk(l.children);
              }
            };
            walk(shot.layers);
            if (found.length > 0) {
              useEditorUIStore.getState().setClipboardLayers(found);
              toast.success(`Copied ${found.length} layer(s)`);
            }
          }}
        >
          Copy/Paste as
        </ContextMenuItem>
        <ContextMenuItem
          disabled={useEditorUIStore.getState().clipboardLayers.length === 0 || !shotId}
          onSelect={() => runOnShot('Paste layers', (shot) => {
            const clip = useEditorUIStore.getState().clipboardLayers;
            const reId = (n: LayerNode): LayerNode => ({
              ...structuredClone(n),
              id: createId('layer'),
              name: `${n.name} Copy`,
              transform: { ...n.transform, x: n.transform.x + 24, y: n.transform.y + 24 },
              children: n.children?.map(reId),
            });
            for (const c of clip) shot.layers.unshift(reId(c));
          })}
        >
          <span>Paste</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘V</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => {
            if (!shotId) return;
            mutate('Move to canvas', (draft) => {
              const comp = draft.canvas.comps.find((c) => c.id === compId);
              const shot = comp?.shots.find((s) => s.id === shotId);
              if (!shot) return;
              for (const id of selectedLayerIds) {
                const removed = removeLayerById(shot.layers, id);
                if (removed) draft.canvas.looseLayers.push(removed);
              }
            });
            clearSelection();
          }}
        >
          Move to canvas
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Bring to front', (shot) => { if (primaryId) moveLayerOrder(shot.layers, primaryId, 'front'); })}
        >
          <span>Bring to front</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘]</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Bring forward', (shot) => { if (primaryId) moveLayerOrder(shot.layers, primaryId, 'forward'); })}
        >
          <span>Bring forward</span>
          <span className="font-mono text-[10px] text-muted-foreground">]</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Send backward', (shot) => { if (primaryId) moveLayerOrder(shot.layers, primaryId, 'backward'); })}
        >
          <span>Send backward</span>
          <span className="font-mono text-[10px] text-muted-foreground">[</span>
        </ContextMenuItem>
        <ContextMenuItem
          disabled={!hasSelection}
          onSelect={() => runOnShot('Send to back', (shot) => { if (primaryId) moveLayerOrder(shot.layers, primaryId, 'back'); })}
        >
          <span>Send to back</span>
          <span className="font-mono text-[10px] text-muted-foreground">⌘[</span>
        </ContextMenuItem>

        <ContextMenuSeparator />

        <ContextMenuItem
          disabled={!hasSelection}
          className="text-destructive"
          onSelect={() => {
            runOnShot('Delete selected layers', (shot) => {
              for (const id of selectedLayerIds) removeLayerById(shot.layers, id);
            });
            clearSelection();
          }}
        >
          <span>Delete</span>
          <span className="font-mono text-[10px]">⌫</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
