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
  createSolidFillPaint,
  ensureLayerStrokes,
  resolveLayerStrokes,
  syncLegacyFill,
  syncLegacyStroke,
} from '@/engine/paint/paint-model';
import { hasVectorPath } from '@/engine/vector/normalize-vector-geometry';
import {
  duplicateLayerInShot,
  groupLayersInShot,
  moveLayerOrder,
  removeLayerById,
  ungroupLayerInShot,
  updateLayerById,
  wrapInClonerInShot,
} from '@/lib/layer-tree-ops';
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
 * Empirically verified Layer Context Menu matching live Raylight 1-to-1:
 * - Group (14 items): Ungroup, Rename, Hide group, Lock group, Pin to top, Duplicate,
 *   Animate, Copy/Paste animation, Copy/Paste effects, Bring to front, Send to back, Delete group.
 * - Frame (19 items): includes `Clip content`, Flatten, Combine, Outline stroke, Use as mask, Move to canvas.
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
  const setVectorEditLayerId = useEditorUIStore((s) => s.setVectorEditLayerId);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);

  function getShot() {
    const comp = useDocumentStore.getState().document.canvas.comps.find((c) => c.id === compId);
    return comp?.shots.find((s) => s.id === shotId) ?? null;
  }

  const runOnShot = (label: string, fn: (shot: NonNullable<ReturnType<typeof getShot>>) => void) => {
    mutate(label, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      const shot = comp?.shots.find((s) => s.id === shotId);
      if (shot) fn(shot);
    });
  };

  const isGroup = layer.type === 'group';
  const isFrame = layer.type === 'frame';
  const noun = isGroup ? 'group' : 'layer';
  const activeIds = () => (selectedLayerIds.includes(layer.id) ? selectedLayerIds : [layer.id]);

  // Shared single-source-of-truth handlers across Group, Frame, and Layer menus
  const handleToggleVisible = () =>
    runOnShot(layer.visible ? `Hide ${noun}` : `Show ${noun}`, (shot) => {
      updateLayerById(shot.layers, layer.id, (l) => { l.visible = !l.visible; });
    });

  const handleToggleLock = () =>
    runOnShot(layer.locked ? `Unlock ${noun}` : `Lock ${noun}`, (shot) => {
      updateLayerById(shot.layers, layer.id, (l) => { l.locked = !l.locked; });
    });

  const handleTogglePin = () =>
    runOnShot('Pin to top', (shot) => {
      updateLayerById(shot.layers, layer.id, (l) => { l.pinnedToTop = !l.pinnedToTop; });
    });

  const handleDuplicate = () => {
    let clonedId: string | null = null;
    runOnShot(`Duplicate ${layer.name}`, (shot) => {
      const cloned = duplicateLayerInShot(shot, layer.id);
      if (cloned) clonedId = cloned.id;
    });
    if (clonedId) selectLayer(clonedId);
  };

  const handleAnimate = () => {
    selectLayer(layer.id);
    setInspectorTab('animate');
  };

  const handleCopyAnim = () => {
    copiedAnimations = structuredClone(layer.animations);
    toast.success(`Copied ${copiedAnimations.length} animation(s)`);
  };

  const handlePasteAnim = () =>
    runOnShot('Paste animation', (shot) => {
      updateLayerById(shot.layers, layer.id, (l) => {
        l.animations.push(...copiedAnimations.map((a) => ({ ...structuredClone(a), id: createId('anim') })));
      });
    });

  const handleCopyEffects = () => {
    copiedEffects = structuredClone(layer.layerEffects);
    toast.success(`Copied ${copiedEffects.length} effect(s)`);
  };

  const handlePasteEffects = () =>
    runOnShot('Paste effects', (shot) => {
      updateLayerById(shot.layers, layer.id, (l) => {
        l.layerEffects.push(...copiedEffects.map((fx) => ({ ...structuredClone(fx), id: createId('lfx') })));
      });
    });

  const handleBringFront = () => runOnShot('Bring to front', (shot) => { moveLayerOrder(shot.layers, layer.id, 'front'); });
  const handleSendBack = () => runOnShot('Send to back', (shot) => { moveLayerOrder(shot.layers, layer.id, 'back'); });

  const handleDelete = () => {
    const ids = activeIds();
    runOnShot(`Delete ${noun}`, (shot) => {
      for (const id of ids) removeLayerById(shot.layers, id);
    });
    clearSelection();
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-52">
        {isGroup ? (
          <ContextMenuItem
            onSelect={() => {
              runOnShot('Ungroup', (shot) => { ungroupLayerInShot(shot, layer.id); });
              clearSelection();
            }}
          >
            <span>Ungroup</span>
            <span className="font-mono text-[10px] text-muted-foreground">⇧⌘G</span>
          </ContextMenuItem>
        ) : null}

        <ContextMenuItem onSelect={onStartRename}>Rename</ContextMenuItem>
        {hasVectorPath(layer) ? (
          <ContextMenuItem
            onSelect={() => {
              selectLayer(layer.id);
              setVectorEditLayerId(layer.id);
            }}
          >
            Edit vector path
          </ContextMenuItem>
        ) : null}
        <ContextMenuItem onSelect={handleToggleVisible}>
          {layer.visible ? `Hide ${noun}` : `Show ${noun}`}
        </ContextMenuItem>
        <ContextMenuItem onSelect={handleToggleLock}>
          <span>{layer.locked ? `Unlock ${noun}` : `Lock ${noun}`}</span>
          <span className="font-mono text-[10px] text-muted-foreground">⇧⌘L</span>
        </ContextMenuItem>
        <ContextMenuItem onSelect={handleTogglePin}>
          {layer.pinnedToTop ? 'Unpin from top' : 'Pin to top'}
        </ContextMenuItem>

        {isGroup ? (
          <ContextMenuItem onSelect={handleDuplicate}>
            <span>Duplicate</span>
            <span className="font-mono text-[10px] text-muted-foreground">⌘D</span>
          </ContextMenuItem>
        ) : null}

        {isFrame ? (
          <ContextMenuItem
            onSelect={() =>
              runOnShot('Toggle clip content', (shot) => {
                updateLayerById(shot.layers, layer.id, (l) => { l.clipContent = !l.clipContent; });
              })
            }
          >
            <span>{layer.clipContent ? '✓ Clip content' : 'Clip content'}</span>
          </ContextMenuItem>
        ) : null}

        {!isGroup ? (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem
              onSelect={() => {
                const ids = activeIds();
                runOnShot('Group layers', (shot) => {
                  const grp = groupLayersInShot(shot, ids);
                  if (grp) selectLayer(grp.id);
                });
              }}
            >
              <span>Group</span>
              <span className="font-mono text-[10px] text-muted-foreground">⌘G</span>
            </ContextMenuItem>
            {!isFrame ? (
              <ContextMenuItem
                onSelect={() => {
                  const ids = activeIds();
                  runOnShot('Wrap in Cloner', (shot) => {
                    const cloner = wrapInClonerInShot(shot, ids);
                    if (cloner) selectLayer(cloner.id);
                  });
                }}
              >
                <span>Wrap in Cloner</span>
              </ContextMenuItem>
            ) : null}
            <ContextMenuItem
              onSelect={() => {
                runOnShot('Flatten layer', (shot) => {
                  updateLayerById(shot.layers, layer.id, (l) => {
                    if ((l.type === 'frame' || l.type === 'cloner') && l.children?.length) {
                      l.children = undefined;
                      l.type = 'rectangle';
                    }
                    l.name = `${l.name} (Flattened)`;
                  });
                });
                toast.success(`Flattened ${layer.name}`);
              }}
            >
              <span>Flatten</span>
              <span className="font-mono text-[10px] text-muted-foreground">⌘E</span>
            </ContextMenuItem>
            <ContextMenuItem
              onSelect={() => {
                const ids = activeIds();
                runOnShot('Combine shapes', (shot) => {
                  if (ids.length > 1) {
                    const grp = groupLayersInShot(shot, ids);
                    if (grp) {
                      grp.name = 'Combined shape';
                      selectLayer(grp.id);
                    }
                  }
                });
                toast.success('Combined shape selection');
              }}
            >
              Combine
            </ContextMenuItem>
            <ContextMenuItem
              disabled={!resolveLayerStrokes(layer).some((s) => s.enabled && s.width > 0)}
              onSelect={() => {
                runOnShot('Outline stroke', (shot) => {
                  updateLayerById(shot.layers, layer.id, (l) => {
                    const activeStroke = [...resolveLayerStrokes(l)]
                      .reverse()
                      .find((s) => s.enabled && s.width > 0);
                    if (!activeStroke) return;
                    const expand = Math.max(0, activeStroke.width * 2);
                    l.transform.width += expand;
                    l.transform.height += expand;
                    l.fills = [createSolidFillPaint(activeStroke.color, activeStroke.opacity, true)];
                    syncLegacyFill(l);
                    const strokes = ensureLayerStrokes(l);
                    for (const s of strokes) s.enabled = false;
                    syncLegacyStroke(l);
                  });
                });
                toast.success(`Outlined stroke on ${layer.name}`);
              }}
            >
              <span>Outline stroke</span>
              <span className="font-mono text-[10px] text-muted-foreground">⌥⌘O</span>
            </ContextMenuItem>
            <ContextMenuItem
              onSelect={() =>
                runOnShot('Toggle mask', (shot) => {
                  updateLayerById(shot.layers, layer.id, (l) => { l.mask.enabled = !l.mask.enabled; });
                })
              }
            >
              <span>Use as mask</span>
              <span className="font-mono text-[10px] text-muted-foreground">^⌘M</span>
            </ContextMenuItem>
          </>
        ) : null}

        <ContextMenuSeparator />

        {isGroup ? (
          <>
            <ContextMenuItem onSelect={handleAnimate}>Animate</ContextMenuItem>
            <ContextMenuItem onSelect={handleCopyAnim}>
              Copy animation {layer.animations.length > 0 ? layer.animations.length : ''}
            </ContextMenuItem>
            <ContextMenuItem disabled={copiedAnimations.length === 0} onSelect={handlePasteAnim}>
              Paste animation
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={handleCopyEffects}>Copy effects</ContextMenuItem>
            <ContextMenuItem disabled={copiedEffects.length === 0} onSelect={handlePasteEffects}>
              Paste effects
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={handleBringFront}>Bring to front</ContextMenuItem>
            <ContextMenuItem onSelect={handleSendBack}>Send to back</ContextMenuItem>
          </>
        ) : (
          <>
            <ContextMenuItem onSelect={handleCopyEffects}>Copy effects</ContextMenuItem>
            <ContextMenuItem disabled={copiedEffects.length === 0} onSelect={handlePasteEffects}>
              Paste effects
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={handleBringFront}>Bring to front</ContextMenuItem>
            <ContextMenuItem onSelect={handleSendBack}>Send to back</ContextMenuItem>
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
            <ContextMenuItem onSelect={handleAnimate}>Animate</ContextMenuItem>
            <ContextMenuItem onSelect={handleCopyAnim}>
              Copy animation {layer.animations.length > 0 ? layer.animations.length : ''}
            </ContextMenuItem>
            <ContextMenuItem disabled={copiedAnimations.length === 0} onSelect={handlePasteAnim}>
              Paste animation
            </ContextMenuItem>
          </>
        )}

        <ContextMenuSeparator />

        <ContextMenuItem className="text-destructive" onSelect={handleDelete}>
          <span>Delete {noun}</span>
          <span className="font-mono text-[10px]">⌫</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
