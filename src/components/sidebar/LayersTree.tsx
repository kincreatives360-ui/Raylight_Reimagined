import { useState, type MouseEvent } from 'react';
import { toast } from 'sonner';
import { LayerRow } from '@/components/sidebar/LayerRow';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { duplicateShot, rippleShotStartTimes } from '@/engine/timeline/timeline-ops';
import { cn } from '@/lib/cn';
import { flattenOrderedLayerIds } from '@/lib/layer-tree-ops';
import type { CompNode, LayerNode, ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface LayersTreeProps {
  comp: CompNode;
  showSearch: boolean;
}

export function LayersTree({ comp, showSearch }: LayersTreeProps) {
  const [query, setQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [renamingShotId, setRenamingShotId] = useState<string | null>(null);
  const [draftShotName, setDraftShotName] = useState('');

  const mutate = useDocumentStore((s) => s.mutate);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectShot = useEditorUIStore((s) => s.selectShot);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const rangeSelectLayers = useEditorUIStore((s) => s.rangeSelectLayers);
  const setActiveShot = useEditorUIStore((s) => s.setActiveShot);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);

  const commitShotRename = (shot: ShotNode) => {
    const trimmed = draftShotName.trim();
    if (trimmed && trimmed !== shot.name) {
      mutate('Rename shot', (draft) => {
        const target = draft.canvas.comps
          .find((c) => c.id === comp.id)
          ?.shots.find((s) => s.id === shot.id);
        if (target) target.name = trimmed;
      });
    }
    setRenamingShotId(null);
  };

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const normalizedQuery = query.trim().toLowerCase();

  const matchesFilter = (layer: LayerNode): boolean => {
    if (!normalizedQuery) return true;
    if (layer.name.toLowerCase().includes(normalizedQuery)) return true;
    return Boolean(layer.children?.some(matchesFilter));
  };

  const renderLayerRecursive = (
    shot: ShotNode,
    layer: LayerNode,
    depth: number,
    orderedIds: string[],
    parentShotSelected: boolean,
  ) => {
    if (!matchesFilter(layer)) return null;
    const isExpanded = !collapsedIds.has(layer.id);

    const handleSelect = (e: MouseEvent) => {
      // Auto-seek playhead to this shot's start when selecting a layer in another shot (matches raylight.app)
      const pb = usePlaybackStore.getState();
      if (pb.currentTime < shot.startTime || pb.currentTime >= shot.startTime + shot.duration) {
        pb.seek(shot.startTime);
      }
      if (useEditorUIStore.getState().activeShotId && useEditorUIStore.getState().activeShotId !== shot.id) {
        setActiveShot(shot.id);
      }
      if (e.shiftKey) {
        rangeSelectLayers(orderedIds, layer.id);
      } else {
        selectLayer(layer.id, { additive: e.metaKey || e.ctrlKey });
      }
    };

    return (
      <div key={layer.id}>
        <LayerRow
          compId={comp.id}
          shotId={shot.id}
          layer={layer}
          depth={depth}
          selected={selectedLayerIds.includes(layer.id)}
          parentShotSelected={parentShotSelected}
          expanded={isExpanded}
          onToggleExpand={() => toggleCollapse(layer.id)}
          onSelect={handleSelect}
        />
        {isExpanded && layer.children
          ? layer.children.map((child) =>
              renderLayerRecursive(shot, child, depth + 1, orderedIds, parentShotSelected),
            )
          : null}
      </div>
    );
  };

  return (
    <div className="space-y-1">
      {showSearch ? (
        <div className="px-1 pb-1">
          <Input
            autoFocus
            aria-label="Search layers"
            placeholder="Search layers"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      ) : null}

      {comp.shots.map((shot) => {
        const hasLayers = shot.layers.length > 0;
        const shotExpanded = !collapsedIds.has(shot.id);
        const isShotSelected = selectedShotId === shot.id;
        const orderedIds = flattenOrderedLayerIds(shot.layers);

        return (
          <div key={shot.id} className="space-y-0.5">
            <ContextMenu>
              <ContextMenuTrigger asChild>
                <div
                  role="button"
                  tabIndex={0}
                  data-ui="layers.row"
                  data-selected={isShotSelected || undefined}
                  onClick={() => {
                    selectShot(shot.id);
                    const ui = useEditorUIStore.getState();
                    if (ui.activeShotId && ui.activeShotId !== shot.id) {
                      setActiveShot(shot.id);
                    }
                    const pb = usePlaybackStore.getState();
                    if (pb.currentTime < shot.startTime || pb.currentTime >= shot.startTime + shot.duration) {
                      pb.seek(shot.startTime);
                    }
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setRenamingShotId(shot.id);
                    setDraftShotName(shot.name);
                  }}
                  className={cn(
                    'flex h-[25px] cursor-pointer items-center gap-1 rounded-sm px-1.5 text-xs font-medium select-none transition-colors',
                    isShotSelected
                      ? 'bg-primary text-white'
                      : 'text-foreground hover:bg-sidebar-accent',
                  )}
                >
                  {hasLayers ? (
                    <button
                      type="button"
                      data-ui="layers.row.expand"
                      aria-expanded={shotExpanded}
                      aria-label={shotExpanded ? 'Collapse shot' : 'Expand shot'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCollapse(shot.id);
                      }}
                      className={cn(
                        'flex size-3.5 items-center justify-center',
                        isShotSelected ? 'text-white/80 hover:text-white' : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <Icon name={shotExpanded ? 'chevron-down' : 'chevron-right'} size={10} />
                    </button>
                  ) : null}
                  <Icon
                    name="shot"
                    size={13}
                    style={{ color: isShotSelected ? 'currentColor' : `var(${shot.colorToken})` }}
                  />
                  {renamingShotId === shot.id ? (
                    <input
                      autoFocus
                      aria-label="Rename shot"
                      value={draftShotName}
                      onClick={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onChange={(e) => setDraftShotName(e.target.value)}
                      onBlur={() => commitShotRename(shot)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitShotRename(shot);
                        if (e.key === 'Escape') setRenamingShotId(null);
                      }}
                      className="h-5 min-w-0 flex-1 rounded-xs border border-primary bg-background px-1 text-xs text-foreground outline-none"
                    />
                  ) : (
                    <span className="truncate">{shot.name}</span>
                  )}
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent className="w-44">
                <ContextMenuItem
                  onSelect={() => {
                    setRenamingShotId(shot.id);
                    setDraftShotName(shot.name);
                  }}
                >
                  Rename
                </ContextMenuItem>
                <ContextMenuItem
                  onSelect={() => {
                    let nextDuration: number | null = null;
                    mutate('Duplicate shot', (draft) => {
                      const targetComp = draft.canvas.comps.find((c) => c.id === comp.id);
                      if (targetComp && duplicateShot(targetComp, shot.id)) {
                        nextDuration = targetComp.shots.reduce((sum, item) => sum + item.duration, 0);
                      }
                    });
                    if (nextDuration !== null) usePlaybackStore.getState().setDuration(Math.max(1, nextDuration));
                  }}
                >
                  Duplicate
                </ContextMenuItem>
                <ContextMenuItem
                  disabled={shot.layers.length === 0 && shot.lights.length === 0 && !shot.room.enabled}
                  onSelect={() => {
                    mutate(`Clear ${shot.name}`, (draft) => {
                      const target = draft.canvas.comps
                        .find((c) => c.id === comp.id)
                        ?.shots.find((s) => s.id === shot.id);
                      if (!target) return;
                      target.layers = [];
                      target.lights = [];
                      target.room.enabled = false;
                      target.room.ambience = 0;
                    });
                    toast.success(`Cleared ${shot.name}`);
                  }}
                >
                  Clear layers
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem
                  className="text-destructive"
                  onSelect={() => {
                    let clearedOnly = false;
                    let nextDuration: number | null = null;
                    mutate('Delete shot', (draft) => {
                      const targetComp = draft.canvas.comps.find((c) => c.id === comp.id);
                      if (!targetComp) return;
                      if (targetComp.shots.length > 1) {
                        targetComp.shots = targetComp.shots.filter((s) => s.id !== shot.id);
                        nextDuration = rippleShotStartTimes(targetComp);
                      } else {
                        const onlyShot = targetComp.shots.find((s) => s.id === shot.id);
                        if (onlyShot) {
                          onlyShot.layers = [];
                          onlyShot.lights = [];
                          onlyShot.room.enabled = false;
                          onlyShot.room.ambience = 0;
                          clearedOnly = true;
                        }
                      }
                    });
                    if (nextDuration !== null) usePlaybackStore.getState().setDuration(Math.max(1, nextDuration));
                    if (clearedOnly) {
                      toast.success(`Cleared ${shot.name}`);
                    } else {
                      if (useEditorUIStore.getState().activeShotId === shot.id) setActiveShot(null);
                      clearSelection();
                    }
                  }}
                >
                  <span>Delete shot</span>
                  <span className="font-mono text-[10px]">⌫</span>
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>

            {hasLayers && shotExpanded
              ? shot.layers.map((layer) =>
                  renderLayerRecursive(shot, layer, 1, orderedIds, isShotSelected),
                )
              : null}
          </div>
        );
      })}
    </div>
  );
}
