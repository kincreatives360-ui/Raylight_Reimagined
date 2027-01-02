import { useEffect, useMemo, useRef } from 'react';
import {
  emitTimelineScrollTop,
  subscribeTimelineScrollTop,
} from '@/components/timeline/timeline-scroll-sync';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { Icon } from '@/components/ui/Icon';
import { removeLightFromShot } from '@/engine/lighting/LightActor';
import { cn } from '@/lib/cn';
import {
  duplicateLayerInShot,
  findLayerById,
  isContainerLayerType,
  removeLayerById,
  updateLayerById,
} from '@/lib/layer-tree-ops';
import type { LayerNode, ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface FlattenedTrackRow {
  kind: 'layer' | 'animation' | 'camera' | 'room' | 'light';
  id: string;
  label: string;
  depth: number;
  layer?: LayerNode;
  lightId?: string;
  ownerKind?: 'layer' | 'room' | 'light';
  hasExpandableChildren?: boolean;
  expanded?: boolean;
  ancestorLayerIds?: string[];
}

export function buildShotTrackRows(
  shot: ShotNode,
  focusedGroupId?: string | null,
  collapsedIds?: ReadonlySet<string>,
): FlattenedTrackRow[] {
  const rows: FlattenedTrackRow[] = [];
  const walk = (layers: LayerNode[], depth: number, ancestors: string[]) => {
    for (const l of layers) {
      const hasKids = Boolean((l.children && l.children.length > 0) || l.animations.length > 0);
      const isExpanded = !collapsedIds?.has(l.id);
      rows.push({
        kind: 'layer',
        id: l.id,
        label: l.name,
        depth,
        layer: l,
        hasExpandableChildren: hasKids,
        expanded: isExpanded,
        ancestorLayerIds: ancestors,
      });
      if (isExpanded) {
        const nextAncestors = [...ancestors, l.id];
        for (const anim of l.animations) {
          rows.push({
            kind: 'animation',
            id: anim.id,
            label: anim.property,
            depth: depth + 1,
            layer: l,
            ancestorLayerIds: nextAncestors,
          });
        }
        if (l.children) walk(l.children, depth + 1, nextAncestors);
      }
    }
  };
  const focusedGroup = focusedGroupId ? findLayerById(shot.layers, focusedGroupId) : null;
  if (focusedGroup) {
    walk([focusedGroup], 0, []);
  } else {
    walk(shot.layers, 0, []);
  }
  rows.push({ kind: 'camera', id: 'camera', label: 'Camera', depth: 0 });
  if (shot.room.enabled) {
    rows.push({ kind: 'room', id: 'room', label: 'Room', depth: 0 });
    for (const anim of shot.room.animations ?? []) {
      rows.push({ kind: 'animation', id: anim.id, label: anim.property, depth: 1, ownerKind: 'room' });
    }
  }
  for (const light of shot.lights) {
    rows.push({ kind: 'light', id: light.id, label: light.name, depth: 0, lightId: light.id });
    for (const anim of light.animations ?? []) {
      rows.push({ kind: 'animation', id: anim.id, label: anim.property, depth: 1, lightId: light.id, ownerKind: 'light' });
    }
  }
  return rows;
}

export interface TrackGutterProps {
  compId: string;
  shot: ShotNode;
}

/**
 * Shot-level Left Timeline Gutter mounted in the bottom split of the Left Sidebar,
 * vertically scroll-synced with the center ShotTimelineView track lanes (`30px` rows + `4px` gap).
 */
export function TrackGutter({ compId, shot }: TrackGutterProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const mutate = useDocumentStore((s) => s.mutate);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectedBlockIds = useEditorUIStore((s) => s.selectedBlockIds);
  const selectedLightId = useEditorUIStore((s) => s.selectedLightId);
  const selectedRoom = useEditorUIStore((s) => s.selectedRoom);
  const selectedCameraMoveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const selectBlock = useEditorUIStore((s) => s.selectBlock);
  const setInspectorTab = useEditorUIStore((s) => s.setInspectorTab);
  const setSidebarTab = useEditorUIStore((s) => s.setSidebarTab);
  const selectLight = useEditorUIStore((s) => s.selectLight);
  const selectRoom = useEditorUIStore((s) => s.selectRoom);
  const selectCameraMove = useEditorUIStore((s) => s.selectCameraMove);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);
  const focusedGroupId = useEditorUIStore((s) => s.focusedGroupId);
  const setFocusedGroupId = useEditorUIStore((s) => s.setFocusedGroupId);
  const collapsedTimelineIds = useEditorUIStore((s) => s.collapsedTimelineIds);
  const toggleTimelineCollapse = useEditorUIStore((s) => s.toggleTimelineCollapse);

  const collapsedSet = useMemo(() => new Set(collapsedTimelineIds), [collapsedTimelineIds]);
  const rows = buildShotTrackRows(shot, focusedGroupId, collapsedSet);

  useEffect(() => {
    return subscribeTimelineScrollTop((scrollTop, source) => {
      if (source !== 'gutter' && scrollRef.current && scrollRef.current.scrollTop !== scrollTop) {
        scrollRef.current.scrollTop = scrollTop;
      }
    });
  }, []);

  const toggleVisibility = (layerId: string) => {
    mutate('Toggle layer visibility', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id);
      if (!targetShot) return;
      updateLayerById(targetShot.layers, layerId, (l) => {
        l.visible = !l.visible;
      });
    });
  };

  const toggleLightVisibility = (lightId: string) => {
    mutate('Toggle light visibility', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id);
      const targetLight = targetShot?.lights.find((l) => l.id === lightId);
      if (targetLight) targetLight.visible = !targetLight.visible;
    });
  };

  const removeLight = (lightId: string) => {
    mutate('Remove light', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id);
      if (!targetShot) return;
      removeLightFromShot(targetShot, lightId);
    });
    if (selectedLightId === lightId) clearSelection();
  };

  const removeRoom = () => {
    mutate('Remove room', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id);
      if (targetShot) targetShot.room.enabled = false;
    });
    if (selectedRoom) clearSelection();
  };

  return (
    <div
      ref={scrollRef}
      onScroll={(e) => emitTimelineScrollTop(e.currentTarget.scrollTop, 'gutter')}
      className="min-h-0 flex-1 overflow-y-auto bg-sidebar px-2 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {/* Top dashed `+ Add layer` slot matching reference */}
      <button
        type="button"
        onClick={() => setSidebarTab('insert')}
        className="group mt-1 flex h-[30px] w-full cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-primary/15 pl-2 pr-1.5 text-[10px] tracking-wide text-muted-foreground/0 transition-colors duration-150 hover:border-primary/40 hover:bg-primary/5 hover:text-muted-foreground"
      >
        <Icon name="plus" size={12} className="shrink-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
        <span className="opacity-0 transition-opacity duration-200 group-hover:opacity-100">Add layer</span>
      </button>

      {rows.map((row) => {
        const cameraMoves = shot.camera.moves ?? [];
        const hasCameraMove = row.kind === 'camera' && cameraMoves.length > 0;
        const isCameraInteractive = row.kind !== 'camera' || hasCameraMove;

        const isSelected =
          (row.kind === 'layer' && selectedLayerIds.includes(row.id)) ||
          (row.kind === 'animation' && selectedBlockIds.includes(row.id)) ||
          (row.kind === 'light' && selectedLightId === row.lightId) ||
          (row.kind === 'room' && selectedRoom) ||
          (row.kind === 'camera' && Boolean(selectedCameraMoveId && cameraMoves.some((m) => m.id === selectedCameraMoveId)));

        const isDescendantOfSelected =
          !isSelected &&
          Boolean(row.ancestorLayerIds?.some((ancId) => selectedLayerIds.includes(ancId)));

        const padLeft = row.kind === 'animation' ? 24 + row.depth * 14 : 8 + row.depth * 16;
        const isGroup = row.kind === 'layer' && row.layer?.type === 'group';
        const isFrame = row.kind === 'layer' && (row.layer?.type === 'frame' || row.layer?.type === 'cloner');
        const isEffects = row.kind === 'layer' && row.layer?.type === 'effects';
        const isText = row.kind === 'layer' && row.layer?.type === 'text';

        const rowContent = (
          <div
            key={`${row.kind}-${row.id}`}
            role={hasCameraMove ? 'button' : undefined}
            aria-pressed={hasCameraMove ? isSelected : undefined}
            data-ui={
              isGroup
                ? 'timeline.gutter.group-row'
                : row.kind === 'layer'
                  ? 'timeline.gutter.layer-row'
                  : 'timeline.gutter.track-row'
            }
            onClick={() => {
              if (row.kind === 'layer') selectLayer(row.id);
              else if (row.kind === 'animation') {
                if (row.layer) selectLayer(row.layer.id);
                else if (row.ownerKind === 'room') selectRoom();
                else if (row.ownerKind === 'light' && row.lightId) selectLight(row.lightId);
                selectBlock(row.id);
                setInspectorTab('animate');
              } else if (row.kind === 'room') selectRoom();
              else if (row.kind === 'light' && row.lightId) selectLight(row.lightId);
              else if (row.kind === 'camera' && hasCameraMove) {
                selectCameraMove(cameraMoves[0].id, shot.id);
              }
            }}
            style={{
              paddingLeft: `${padLeft}px`,
              ...(isFrame ? ({ '--layer-color': 'var(--color-frame)' } as React.CSSProperties) : {}),
            }}
            className={cn(
              'group mt-1 flex h-[30px] items-center justify-between gap-1.5 rounded-md pr-1.5 select-none transition-colors',
              isCameraInteractive ? 'cursor-pointer' : 'cursor-default text-muted-foreground',
              row.kind === 'animation'
                ? 'text-[10px] text-muted-foreground'
                : isCameraInteractive
                  ? 'text-[11px] text-foreground/90'
                  : 'text-[11px] text-muted-foreground',
              isSelected
                ? 'bg-primary text-white'
                : isDescendantOfSelected
                  ? 'bg-primary/25 text-foreground hover:bg-primary/35'
                  : isCameraInteractive
                    ? 'hover:bg-sidebar-accent'
                    : '',
            )}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {row.kind === 'layer' && row.hasExpandableChildren ? (
                <button
                  type="button"
                  data-ui="timeline.gutter.expand"
                  aria-expanded={row.expanded}
                  aria-label={
                    isGroup
                      ? row.expanded ? 'Collapse group' : 'Expand group'
                      : isFrame
                        ? row.expanded ? 'Collapse frame' : 'Expand frame'
                        : row.expanded ? 'Collapse layer' : 'Expand layer'
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTimelineCollapse(row.id);
                  }}
                  className={cn(
                    'flex size-3.5 shrink-0 items-center justify-center',
                    isSelected ? 'text-white/80 hover:text-white' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon name={row.expanded ? 'chevron-down' : 'chevron-right'} size={10} />
                </button>
              ) : row.kind === 'layer' ? (
                <span className="w-3.5 shrink-0" />
              ) : null}

              {row.kind === 'room' ? (
                <Icon name="room-lamp" size={14} className={cn('shrink-0', !isSelected && 'text-[var(--color-light-key)]')} />
              ) : row.kind === 'light' ? (
                <Icon name="light-bulb" size={14} className={cn('shrink-0', !isSelected && 'text-[var(--color-light-key)]')} />
              ) : row.kind === 'camera' ? (
                <Icon name="camera-zoom" size={14} className={cn('shrink-0', !isSelected && 'text-[var(--color-camera-zoom)]')} />
              ) : row.kind === 'animation' ? (
                <Icon
                  name="diamond"
                  size={11}
                  className={cn(
                    'shrink-0',
                    isSelected
                      ? 'text-white'
                      : row.ownerKind === 'room' || row.ownerKind === 'light'
                        ? 'text-[var(--color-light-key)]'
                        : 'text-[var(--color-animation)]',
                  )}
                />
              ) : isGroup ? (
                <Icon name="layers" size={14} className={cn('shrink-0', isSelected ? 'text-white' : 'text-foreground')} />
              ) : isFrame ? (
                <Icon name="frame" size={14} className={cn('shrink-0', isSelected ? 'text-white' : 'text-[var(--color-frame)]')} />
              ) : isEffects ? (
                <Icon name="effects" size={14} className={cn('shrink-0', isSelected ? 'text-white' : 'text-[var(--color-adjustment)]')} />
              ) : isText ? (
                <Icon name="text" size={14} className={cn('shrink-0', isSelected ? 'text-white' : 'text-[var(--color-text)]')} />
              ) : row.layer?.type === 'image' || row.layer?.type === 'video' ? (
                <Icon name="image" size={14} className={cn('shrink-0', isSelected ? 'text-white' : 'text-primary')} />
              ) : row.layer?.type === 'rectangle' || row.layer?.type === 'ellipse' ? (
                <Icon
                  name={row.layer.type === 'ellipse' ? 'ellipse' : 'rectangle'}
                  size={14}
                  className={cn('shrink-0', isSelected ? 'text-white' : 'text-[var(--color-shape)]')}
                />
              ) : (
                <Icon name="layers" size={14} className={cn('shrink-0', isSelected ? 'text-white' : 'text-primary')} />
              )}
              <span
                className={cn(
                  'truncate capitalize',
                  isEffects && 'font-semibold',
                  row.layer && !row.layer.visible && 'opacity-45 line-through',
                  row.kind === 'light' &&
                    row.lightId &&
                    shot.lights.find((l) => l.id === row.lightId)?.visible === false &&
                    'opacity-45 line-through',
                )}
              >
                {row.label}
              </span>
            </span>

            {row.kind === 'layer' && row.layer ? (
              <div className="flex shrink-0 items-center gap-0.5">
                {isContainerLayerType(row.layer.type) ? (
                  <button
                    type="button"
                    data-ui="timeline.gutter.focus-group"
                    title={
                      focusedGroupId === row.layer.id
                        ? 'Exit group focus'
                        : 'Focus timeline on this container'
                    }
                    aria-label={
                      focusedGroupId === row.layer.id
                        ? `Exit focus on ${row.label}`
                        : `Focus timeline on ${row.label}`
                    }
                    aria-pressed={focusedGroupId === row.layer.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setFocusedGroupId(focusedGroupId === row.layer!.id ? null : row.layer!.id);
                    }}
                    className={cn(
                      'flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs',
                      isSelected ? 'text-white/85 hover:bg-white/15 hover:text-white' : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
                      focusedGroupId === row.layer.id
                        ? 'bg-primary/20 text-primary opacity-100'
                        : 'opacity-0 group-hover:opacity-100',
                    )}
                  >
                    <Icon name="orbit" size={11} />
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label={
                    isGroup
                      ? row.layer.visible ? 'Hide group' : 'Show group'
                      : row.layer.visible ? `Hide ${row.label}` : `Show ${row.label}`
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleVisibility(row.layer!.id);
                  }}
                  className={cn(
                    'flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs',
                    isSelected ? 'text-white/85 hover:bg-white/15 hover:text-white' : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
                    row.layer.visible ? 'opacity-0 group-hover:opacity-100' : 'opacity-100',
                  )}
                >
                  <Icon name={row.layer.visible ? 'eye' : 'eye-off'} size={12} />
                </button>
              </div>
            ) : row.kind === 'room' ? (
              <button
                type="button"
                aria-label="Remove Room"
                onClick={(e) => {
                  e.stopPropagation();
                  removeRoom();
                }}
                className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted-foreground opacity-0 transition-opacity hover:bg-background/60 hover:text-foreground group-hover:opacity-100"
              >
                <Icon name="x" size={12} />
              </button>
            ) : row.kind === 'light' && row.lightId ? (
              <div className="flex shrink-0 items-center gap-0.5">
                {(() => {
                  const lightObj = shot.lights.find((l) => l.id === row.lightId);
                  const isVis = lightObj ? lightObj.visible : true;
                  return (
                    <button
                      type="button"
                      aria-label={isVis ? `Hide ${row.label}` : `Show ${row.label}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleLightVisibility(row.lightId!);
                      }}
                      className={cn(
                        'flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted-foreground hover:bg-background/60 hover:text-foreground',
                        isVis ? 'opacity-0 group-hover:opacity-100' : 'opacity-100 text-primary',
                      )}
                    >
                      <Icon name={isVis ? 'eye' : 'eye-off'} size={12} />
                    </button>
                  );
                })()}
                <button
                  type="button"
                  aria-label={`Remove ${row.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeLight(row.lightId!);
                  }}
                  className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted-foreground opacity-0 transition-opacity hover:bg-background/60 hover:text-foreground group-hover:opacity-100"
                >
                  <Icon name="x" size={12} />
                </button>
              </div>
            ) : null}
          </div>
        );

        if (row.kind === 'layer' && row.layer) {
          const targetLayer = row.layer;
          return (
            <ContextMenu key={`${row.kind}-${row.id}`}>
              <ContextMenuTrigger asChild>{rowContent}</ContextMenuTrigger>
              <ContextMenuContent className="w-48">
                <ContextMenuItem
                  onSelect={() => {
                    const next = window.prompt('Rename layer', targetLayer.name)?.trim();
                    if (!next) return;
                    mutate('Rename layer', (draft) => {
                      const s = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((sh) => sh.id === shot.id);
                      if (s) updateLayerById(s.layers, targetLayer.id, (l) => { l.name = next; });
                    });
                  }}
                >
                  Rename
                </ContextMenuItem>
                <ContextMenuItem onSelect={() => toggleVisibility(targetLayer.id)}>
                  {targetLayer.visible ? 'Hide layer' : 'Show layer'}
                </ContextMenuItem>
                <ContextMenuItem
                  onSelect={() =>
                    mutate(`Duplicate ${targetLayer.name}`, (draft) => {
                      const s = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((sh) => sh.id === shot.id);
                      if (s) duplicateLayerInShot(s, targetLayer.id);
                    })
                  }
                >
                  <span>Duplicate</span>
                  <span className="font-mono text-[10px] text-muted-foreground">⌘D</span>
                </ContextMenuItem>
                <ContextMenuItem
                  onSelect={() => {
                    selectLayer(targetLayer.id);
                    setInspectorTab('animate');
                  }}
                >
                  Animate
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem
                  className="text-destructive"
                  onSelect={() => {
                    mutate(`Delete ${targetLayer.name}`, (draft) => {
                      const s = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((sh) => sh.id === shot.id);
                      if (s) removeLayerById(s.layers, targetLayer.id);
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

        return rowContent;
      })}
    </div>
  );
}
