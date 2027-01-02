import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { instantiateComponent } from '@/engine/design-system/components';
import { setVariableCollectionMode } from '@/engine/design-system/styles-and-variables';
import { fillPaintToCssPreview } from '@/engine/paint/paint-model';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { createId } from '@/model/factories';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface DesignSystemPanelProps {
  compId: string | null;
}

export function DesignSystemPanel({ compId }: DesignSystemPanelProps) {
  const doc = useDocumentStore((s) => s.document);
  const mutate = useDocumentStore((s) => s.mutate);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);

  const components = doc.components ?? [];
  const paintStyles = doc.paintStyles ?? [];
  const textStyles = doc.textStyles ?? [];
  const collections = doc.variableCollections ?? [];
  const variables = doc.variables ?? [];

  const insertInstance = (componentId: string) => {
    const activeComp = doc.canvas.comps.find((c) => c.id === compId) ?? doc.canvas.comps[0];
    if (!activeComp) return;
    const inst = instantiateComponent(componentId, doc, { x: 0, y: 0 });
    if (!inst) return;
    mutate(`Insert instance "${inst.name}"`, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
      const ui = useEditorUIStore.getState();
      const shot = resolveTargetShot(comp, ui.activeShotId, ui.selectedShotId, usePlaybackStore.getState().currentTime);
      if (shot) shot.layers.unshift(inst);
    });
    selectLayer(inst.id);
    toast.success(`Inserted "${inst.name}" instance`);
  };

  const handleAddThemeCollection = () => {
    const colId = createId('vcol');
    mutate('Create Theme variable collection', (draft) => {
      if (!draft.variableCollections) draft.variableCollections = [];
      if (!draft.variables) draft.variables = [];
      draft.variableCollections.push({
        id: colId,
        name: 'Theme',
        modes: ['Light', 'Dark'],
        activeMode: 'Dark',
      });
      draft.variables.push(
        {
          id: createId('var'),
          name: 'Surface',
          collectionId: colId,
          type: 'color',
          valuesByMode: { Light: 'F4F5F7', Dark: '181A20' },
        },
        {
          id: createId('var'),
          name: 'Accent',
          collectionId: colId,
          type: 'color',
          valuesByMode: { Light: '2563EB', Dark: '60A5FA' },
        },
      );
    });
    toast.success('Created Theme variables (Light / Dark)');
  };

  return (
    <div data-ui="sidebar.design-system" className="flex-1 space-y-3 overflow-y-auto text-xs">
      {/* Components */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Components ({components.length})</span>
        </div>
        {components.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-2.5 text-center text-[11px] text-muted-foreground">
            Select a layer and press ⌘⌥K or click Create component to reuse it across shots.
          </div>
        ) : (
          <div className="space-y-1">
            {components.map((cmp) => (
              <div
                key={cmp.id}
                className="flex items-center justify-between gap-1.5 rounded-sm bg-secondary/70 px-2 py-1"
              >
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-medium text-foreground">{cmp.name}</div>
                  {cmp.variantValues ? (
                    <div className="truncate text-[9px] text-muted-foreground">
                      {Object.entries(cmp.variantValues)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(' · ')}
                    </div>
                  ) : null}
                </div>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => insertInstance(cmp.id)}
                  className="h-5 shrink-0 px-1.5 text-[10px]"
                >
                  Insert
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Variable Collections & Mode Switcher */}
      <div className="space-y-1.5 border-t border-border pt-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Variables ({variables.length})</span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Add theme variable collection"
            onClick={handleAddThemeCollection}
            className="size-5"
          >
            <Icon name="plus" size={11} />
          </Button>
        </div>
        {collections.map((col) => {
          const colVars = variables.filter((v) => v.collectionId === col.id);
          return (
            <div key={col.id} className="space-y-1.5 rounded-md border border-border/70 bg-secondary/40 p-2">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-medium text-foreground">{col.name}</span>
                <div className="flex items-center gap-0.5 rounded bg-secondary p-0.5">
                  {col.modes.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        mutate(`Switch ${col.name} mode to ${mode}`, (draft) => {
                          setVariableCollectionMode(draft, col.id, mode);
                        })
                      }
                      className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                        col.activeMode === mode
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              {colVars.map((v) => {
                const val = v.valuesByMode[col.activeMode];
                return (
                  <div key={v.id} className="flex items-center justify-between text-[10px]">
                    <span className="truncate text-muted-foreground">{v.name}</span>
                    <div className="flex items-center gap-1">
                      {v.type === 'color' && typeof val === 'string' ? (
                        <span
                          className="size-3 rounded-xs border border-white/20"
                          style={{ backgroundColor: `#${val.replace(/^#/, '')}` }}
                        />
                      ) : null}
                      <span className="font-mono text-foreground">{String(val ?? '')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Shared Paint & Text Styles */}
      <div className="space-y-1.5 border-t border-border pt-2.5">
        <span className="text-[11px] font-semibold text-foreground">
          Shared styles ({paintStyles.length + textStyles.length})
        </span>
        {paintStyles.map((ps) => (
          <div key={ps.id} className="flex items-center justify-between gap-1.5 rounded-sm bg-secondary/60 px-2 py-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className="size-3.5 shrink-0 rounded-xs border border-white/15"
                style={{ background: ps.fills[0] ? fillPaintToCssPreview(ps.fills[0]) : '#888' }}
              />
              <span className="truncate text-[11px] text-foreground">{ps.name}</span>
            </div>
            <button
              type="button"
              aria-label={`Delete ${ps.name}`}
              onClick={() =>
                mutate(`Delete fill style "${ps.name}"`, (draft) => {
                  draft.paintStyles = (draft.paintStyles ?? []).filter((s) => s.id !== ps.id);
                  const clearRef = (nodes: typeof draft.canvas.looseLayers) => {
                    for (const n of nodes) {
                      if (n.fillStyleId === ps.id) n.fillStyleId = null;
                      if (n.children?.length) clearRef(n.children);
                    }
                  };
                  clearRef(draft.canvas.looseLayers);
                  for (const c of draft.canvas.comps) {
                    for (const s of c.shots) clearRef(s.layers);
                  }
                })
              }
              className="flex size-4 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <Icon name="minus" size={10} />
            </button>
          </div>
        ))}
        {textStyles.map((ts) => (
          <div key={ts.id} className="flex items-center justify-between gap-1.5 rounded-sm bg-secondary/60 px-2 py-1">
            <div className="min-w-0">
              <div className="truncate text-[11px] text-foreground">{ts.name}</div>
              <div className="truncate text-[9px] text-muted-foreground">
                {ts.fontFamily} · {ts.weight} · {ts.fontSize}px
              </div>
            </div>
            <button
              type="button"
              aria-label={`Delete ${ts.name}`}
              onClick={() =>
                mutate(`Delete text style "${ts.name}"`, (draft) => {
                  draft.textStyles = (draft.textStyles ?? []).filter((s) => s.id !== ts.id);
                  const clearRef = (nodes: typeof draft.canvas.looseLayers) => {
                    for (const n of nodes) {
                      if (n.textStyleId === ts.id) n.textStyleId = null;
                      if (n.children?.length) clearRef(n.children);
                    }
                  };
                  clearRef(draft.canvas.looseLayers);
                  for (const c of draft.canvas.comps) {
                    for (const s of c.shots) clearRef(s.layers);
                  }
                })
              }
              className="flex size-4 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <Icon name="minus" size={10} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
