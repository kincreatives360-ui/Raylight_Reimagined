import { useState, type MouseEvent } from 'react';
import { LayerRow } from '@/components/sidebar/LayerRow';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { flattenOrderedLayerIds } from '@/lib/layer-tree-ops';
import type { CompNode, LayerNode, ShotNode } from '@/model/project-document';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface LayersTreeProps {
  comp: CompNode;
  showSearch: boolean;
}

export function LayersTree({ comp, showSearch }: LayersTreeProps) {
  const [query, setQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());

  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const rangeSelectLayers = useEditorUIStore((s) => s.rangeSelectLayers);
  const setActiveShot = useEditorUIStore((s) => s.setActiveShot);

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
              onClick={() => setActiveShot(shot.id)}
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
              <span className="truncate">{shot.name}</span>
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
