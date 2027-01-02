import { useState, type DragEvent, type MouseEvent } from 'react';
import type { IconName } from '@/assets/icons/registry';
import { LayerContextMenu } from '@/components/menus/LayerContextMenu';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/cn';
import { reparentLayerInShot, updateLayerById } from '@/lib/layer-tree-ops';
import type { LayerNode, LayerType } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';

export interface LayerRowProps {
  compId: string;
  shotId: string;
  layer: LayerNode;
  depth: number;
  selected: boolean;
  parentShotSelected?: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
  onSelect: (e: MouseEvent) => void;
}

const TYPE_ICON: Record<LayerType, IconName> = {
  effects: 'effects',
  group: 'layers',
  cloner: 'layers',
  rectangle: 'rectangle',
  ellipse: 'ellipse',
  polygon: 'diamond',
  line: 'pen',
  arrow: 'pointer',
  image: 'image',
  video: 'play',
  text: 'text',
  model: 'layers',
  audio: 'play',
};

const TYPE_COLOR: Record<LayerType, string> = {
  effects: 'var(--color-adjustment)',
  group: 'var(--color-asset-layer)',
  cloner: 'var(--color-asset-layer)',
  rectangle: 'var(--color-shape)',
  ellipse: 'var(--color-shape)',
  polygon: 'var(--color-shape)',
  line: 'var(--color-shape)',
  arrow: 'var(--color-shape)',
  image: 'var(--color-asset-layer)',
  video: 'var(--color-asset-layer)',
  text: 'var(--color-text)',
  model: 'var(--color-effect)',
  audio: 'var(--color-brand-teal)',
};

export function LayerRow({
  compId,
  shotId,
  layer,
  depth,
  selected,
  parentShotSelected = false,
  expanded,
  onToggleExpand,
  onSelect,
}: LayerRowProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(layer.name);
  const [dropMode, setDropMode] = useState<'before' | 'inside' | 'after' | null>(null);

  const hasChildren = Boolean(layer.children && layer.children.length > 0);

  const handleDragStart = (e: DragEvent<HTMLDivElement>) => {
    e.dataTransfer.setData('application/x-raylight-tree-layer', layer.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('application/x-raylight-tree-layer')) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientY - rect.top) / Math.max(1, rect.height);
    if ((layer.type === 'group' || layer.type === 'cloner') && ratio > 0.25 && ratio < 0.75) {
      setDropMode('inside');
    } else if (ratio < 0.5) {
      setDropMode('before');
    } else {
      setDropMode('after');
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const sourceId = e.dataTransfer.getData('application/x-raylight-tree-layer');
    const mode = dropMode ?? 'before';
    setDropMode(null);
    if (!sourceId || sourceId === layer.id) return;
    mutate('Reorder layer', (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      const shot = comp?.shots.find((s) => s.id === shotId);
      if (shot) reparentLayerInShot(shot, sourceId, layer.id, mode);
    });
  };

  const commitRename = () => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== layer.name) {
      mutate('Rename layer', (draft) => {
        const comp = draft.canvas.comps.find((c) => c.id === compId);
        const shot = comp?.shots.find((s) => s.id === shotId);
        if (shot) updateLayerById(shot.layers, layer.id, (l) => { l.name = trimmed; });
      });
    }
    setRenaming(false);
  };

  const toggleLock = (e: MouseEvent) => {
    e.stopPropagation();
    mutate(layer.locked ? 'Unlock layer' : 'Lock layer', (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      const shot = comp?.shots.find((s) => s.id === shotId);
      if (shot) updateLayerById(shot.layers, layer.id, (l) => { l.locked = !l.locked; });
    });
  };

  const toggleVisible = (e: MouseEvent) => {
    e.stopPropagation();
    mutate(layer.visible ? 'Hide layer' : 'Show layer', (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      const shot = comp?.shots.find((s) => s.id === shotId);
      if (shot) updateLayerById(shot.layers, layer.id, (l) => { l.visible = !l.visible; });
    });
  };

  return (
    <LayerContextMenu
      compId={compId}
      shotId={shotId}
      layer={layer}
      onStartRename={() => {
        setDraftName(layer.name);
        setRenaming(true);
      }}
    >
      <div
        role="button"
        tabIndex={0}
        draggable={!renaming}
        data-ui="layers.row"
        data-layer-id={layer.id}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragLeave={() => setDropMode(null)}
        onDrop={handleDrop}
        onClick={onSelect}
        onDoubleClick={() => {
          setDraftName(layer.name);
          setRenaming(true);
        }}
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        className={cn(
          'group flex h-[25px] w-full cursor-pointer items-center gap-1 rounded-sm pr-1.5 text-xs select-none transition-colors',
          selected
            ? 'bg-primary/20 text-foreground'
            : parentShotSelected
              ? 'bg-primary/35 text-foreground'
              : 'text-foreground/85 hover:bg-sidebar-accent',
          !layer.visible && 'opacity-45',
          dropMode === 'before' && 'border-t-2 border-primary',
          dropMode === 'after' && 'border-b-2 border-primary',
          dropMode === 'inside' && 'ring-1 ring-primary bg-primary/15',
        )}
      >
        {hasChildren ? (
          <button
            type="button"
            data-ui="layers.row.expand"
            aria-expanded={expanded}
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand();
            }}
            className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
          >
            <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={10} />
          </button>
        ) : (
          <span className="w-3.5 shrink-0" />
        )}

        <Icon name={TYPE_ICON[layer.type]} size={13} style={{ color: TYPE_COLOR[layer.type] }} />

        {renaming ? (
          <input
            autoFocus
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') setRenaming(false);
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-5 min-w-0 flex-1 rounded-xs bg-secondary px-1 text-xs text-foreground outline-none"
          />
        ) : (
          <span className="min-w-0 flex-1 truncate">{layer.name}</span>
        )}

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            data-ui="layers.row.lock"
            aria-label={layer.locked ? 'Unlock layer' : 'Lock layer'}
            aria-pressed={layer.locked}
            onClick={toggleLock}
            className={cn(
              'flex size-4 items-center justify-center rounded-xs text-muted-foreground hover:text-foreground',
              layer.locked ? 'opacity-100 text-foreground' : 'opacity-0 group-hover:opacity-100',
            )}
          >
            <Icon name={layer.locked ? 'lock' : 'unlock'} size={11} />
          </button>
          <button
            type="button"
            data-ui="layers.row.visibility"
            aria-label={layer.visible ? 'Hide layer' : 'Show layer'}
            aria-pressed={!layer.visible}
            onClick={toggleVisible}
            className={cn(
              'flex size-4 items-center justify-center rounded-xs text-muted-foreground hover:text-foreground',
              !layer.visible ? 'opacity-100 text-foreground' : 'opacity-0 group-hover:opacity-100',
            )}
          >
            <Icon name={layer.visible ? 'eye' : 'eye-off'} size={11} />
          </button>
        </div>
      </div>
    </LayerContextMenu>
  );
}
