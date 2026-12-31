import { useState, type MouseEvent } from 'react';
import { LayerRow } from '@/components/sidebar/LayerRow';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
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
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const rangeSelectLayers = useEditorUIStore((s) => s.rangeSelectLayers);
  const setActiveShot = useEditorUIStore((s) => s.setActiveShot);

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
          expanded={isExpanded}
          onToggleExpand={() => toggleCollapse(layer.id)}
          onSelect={handleSelect}
        />
        {isExpanded && layer.children
          ? layer.children.map((child) => renderLayerRecursive(shot, child, depth + 1, orderedIds))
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
        const shotExpanded = !collapsedIds.has(shot.id);
        const orderedIds = flattenOrderedLayerIds(shot.layers);

        return (
          <div key={shot.id} className="space-y-0.5">
            <div
              role="button"
              tabIndex={0}
              data-ui="layers.row"
              onClick={() => {
                setActiveShot(shot.id);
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
              className="flex h-[25px] cursor-pointer items-center gap-1 rounded-sm px-1.5 text-xs font-medium text-foreground hover:bg-sidebar-accent select-none"
            >
              <button
                type="button"
                data-ui="layers.row.expand"
                aria-expanded={shotExpanded}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCollapse(shot.id);
                }}
                className="flex size-3.5 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                <Icon name={shotExpanded ? 'chevron-down' : 'chevron-right'} size={10} />
              </button>
              <Icon name="shot" size={13} style={{ color: `var(${shot.colorToken})` }} />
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

            {shotExpanded
              ? shot.layers.map((layer) => renderLayerRecursive(shot, layer, 1, orderedIds))
              : null}
          </div>
        );
      })}
    </div>
  );
}
