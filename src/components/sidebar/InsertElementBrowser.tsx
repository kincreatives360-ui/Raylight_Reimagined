import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import {
  ELEMENT_CATEGORIES,
  ICON_PACKS,
  SHAPE_ITEMS,
  type ElementCategoryId,
} from '@/data/element-catalog';
import {
  createComponentFromLayer,
  instantiateComponent,
} from '@/engine/design-system/components';
import { ALL_BACKGROUND_SHADERS } from '@/engine/shaders/backgrounds';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { findLayerById, updateLayerById } from '@/lib/layer-tree-ops';
import { createLayer } from '@/model/factories';
import type { BackgroundShaderId, BrandKit, ComponentDefinition, LayerType } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface InsertElementBrowserProps {
  compId: string | null;
}

const DEFAULT_BRAND_KIT: BrandKit = {
  name: 'My Brand',
  primaryColor: '3B82F6',
  secondaryColor: '0A0A0C',
  fontFamily: 'Manrope Variable',
};

const EMPTY_COMPONENTS: ReadonlyArray<ComponentDefinition> = [];

export function InsertElementBrowser({ compId }: InsertElementBrowserProps) {
  const [activeCat, setActiveCat] = useState<ElementCategoryId>('Icons');
  const document = useDocumentStore((s) => s.document);
  const mutate = useDocumentStore((s) => s.mutate);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const setSidebarTab = useEditorUIStore((s) => s.setSidebarTab);

  const components = document.components ?? EMPTY_COMPONENTS;
  const brandKit = document.brandKit ?? DEFAULT_BRAND_KIT;

  const insertLayerIntoShot = (type: LayerType, name: string) => {
    if (!compId) {
      toast.info('Open a Comp to insert elements');
      return;
    }
    const newLayer = createLayer(type, name);
    mutate(`Insert ${name}`, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      const ui = useEditorUIStore.getState();
      const targetShot = resolveTargetShot(comp, ui.activeShotId, ui.selectedShotId, usePlaybackStore.getState().currentTime);
      if (!targetShot) return;
      newLayer.clipDuration = targetShot.duration;
      targetShot.layers.push(newLayer);
    });
    selectLayer(newLayer.id);
    setSidebarTab('file');
    toast.success(`Inserted ${name}`);
  };

  const applyShader = (shaderId: BackgroundShaderId) => {
    if (!compId) return;
    mutate(`Apply ${shaderId} shader`, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      if (comp) comp.background = { type: 'shader', shaderId, params: { speed: 1 } };
    });
    toast.success(`Applied ${shaderId} background shader`);
  };

  const saveSelectedAsComponent = () => {
    const targetId = selectedLayerIds[0];
    if (!compId || !targetId) {
      toast.info('Select a layer on the canvas first');
      return;
    }
    const comp = document.canvas.comps.find((c) => c.id === compId);
    let sourceLayer = null;
    let sourceShotId: string | null = null;
    for (const shot of comp?.shots ?? []) {
      const hit = findLayerById(shot.layers, targetId);
      if (hit) {
        sourceLayer = hit;
        sourceShotId = shot.id;
        break;
      }
    }
    if (!sourceLayer) return;
    const def = createComponentFromLayer(sourceLayer, sourceLayer.name);
    mutate(`Create component "${def.name}"`, (draft) => {
      if (!draft.components) draft.components = [];
      draft.components.push(def);
      if (sourceShotId) {
        const draftShot = draft.canvas.comps
          .find((c) => c.id === compId)
          ?.shots.find((s) => s.id === sourceShotId);
        if (draftShot) {
          updateLayerById(draftShot.layers, targetId, (l) => {
            l.componentInstance = {
              componentId: def.id,
              componentSetId: null,
              overrides: {},
            };
          });
        }
      }
    });
    toast.success(`Created component "${def.name}"`);
  };

  const updateBrand = (patch: Partial<BrandKit>) => {
    mutate('Update brand kit', (draft) => {
      draft.brandKit = { ...(draft.brandKit ?? DEFAULT_BRAND_KIT), ...patch };
    });
  };

  return (
    <div data-ui="layers.insert-browser" className="flex h-full flex-col gap-2 p-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-foreground">Insert element</span>
        <Button size="xs" variant="ghost" onClick={() => setSidebarTab('file')}>
          Done
        </Button>
      </div>

      {/* 8 Observed Categories */}
      <div className="grid grid-cols-2 gap-1">
        {ELEMENT_CATEGORIES.map((cat) => (
          <Button
            key={cat}
            size="xs"
            variant={activeCat === cat ? 'primary' : 'secondary'}
            onClick={() => setActiveCat(cat)}
            className="justify-start"
          >
            {cat}
          </Button>
        ))}
      </div>

      {/* Category Details */}
      <div className="mt-1 flex-1 space-y-1.5 overflow-y-auto border-t border-border pt-2">
        {activeCat === 'Icons' ? (
          <div className="space-y-1">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              9 Icon Packs
            </div>
            {ICON_PACKS.map((pack) => (
              <button
                key={pack}
                type="button"
                onClick={() => insertLayerIntoShot('rectangle', `${pack} Icon`)}
                className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left hover:bg-sidebar-accent"
              >
                <span>{pack}</span>
                <Badge variant="muted">Pack</Badge>
              </button>
            ))}
          </div>
        ) : activeCat === 'Shapes' ? (
          <div className="space-y-1">
            {SHAPE_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => insertLayerIntoShot(item.id, item.label)}
                className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left hover:bg-sidebar-accent"
              >
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        ) : activeCat === 'Shaders' ? (
          <div className="space-y-1">
            {ALL_BACKGROUND_SHADERS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => applyShader(s.id)}
                className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left hover:bg-sidebar-accent"
              >
                <span>{s.id}</span>
                <Badge variant="muted">Shader</Badge>
              </button>
            ))}
          </div>
        ) : activeCat === 'Components' ? (
          <div className="space-y-2">
            {components.length === 0 ? (
              <div className="space-y-2 py-4 text-center text-muted-foreground">
                <p className="text-[11px] leading-relaxed">
                  Select layers on the canvas and press ⌥⌘K to turn them into a component of your own.
                </p>
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={selectedLayerIds.length === 0}
                  onClick={saveSelectedAsComponent}
                >
                  Create component
                </Button>
              </div>
            ) : (
              <div className="space-y-1">
                {components.map((cmp) => (
                  <button
                    key={cmp.id}
                    type="button"
                    onClick={() => {
                      if (!compId) return;
                      const inst = instantiateComponent(cmp.id, document, { x: 0, y: 0 });
                      if (!inst) return;
                      mutate(`Insert instance "${cmp.name}"`, (draft) => {
                        const comp = draft.canvas.comps.find((c) => c.id === compId);
                        const ui = useEditorUIStore.getState();
                        const targetShot = resolveTargetShot(comp, ui.activeShotId, ui.selectedShotId, usePlaybackStore.getState().currentTime);
                        if (!targetShot) return;
                        inst.clipDuration = targetShot.duration;
                        targetShot.layers.push(inst);
                      });
                      selectLayer(inst.id);
                      setSidebarTab('file');
                      toast.success(`Inserted "${cmp.name}" instance`);
                    }}
                    className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 text-left hover:bg-sidebar-accent"
                  >
                    <span className="truncate">{cmp.name}</span>
                    <Badge variant="muted">Component</Badge>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : activeCat === 'Brand' ? (
          <div className="space-y-2.5">
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Brand name</label>
              <Input
                aria-label="Brand name"
                value={brandKit.name}
                onChange={(e) => updateBrand({ name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Primary color</label>
              <ColorRow hex={brandKit.primaryColor} onChangeHex={(primaryColor) => updateBrand({ primaryColor })} />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Secondary color</label>
              <ColorRow hex={brandKit.secondaryColor} onChangeHex={(secondaryColor) => updateBrand({ secondaryColor })} />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Brand font</label>
              <Select
                ariaLabel="Brand font"
                value={brandKit.fontFamily}
                options={['Manrope Variable', 'Montserrat Variable', 'Poppins', 'Inter', 'Space Grotesk']}
                onValueChange={(fontFamily) => updateBrand({ fontFamily })}
                className="h-6"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  if (!compId) return;
                  const txt = createLayer('text', brandKit.name);
                  if (txt.typography) {
                    txt.typography.text = brandKit.name;
                    txt.typography.fontFamily = brandKit.fontFamily;
                  }
                  txt.fill.color = brandKit.primaryColor;
                  mutate('Insert brand heading', (draft) => {
                    const comp = draft.canvas.comps.find((c) => c.id === compId);
                    const ui = useEditorUIStore.getState();
                    const targetShot = resolveTargetShot(comp, ui.activeShotId, ui.selectedShotId, usePlaybackStore.getState().currentTime);
                    if (!targetShot) return;
                    txt.clipDuration = targetShot.duration;
                    targetShot.layers.push(txt);
                  });
                  selectLayer(txt.id);
                  setSidebarTab('file');
                }}
              >
                Insert heading
              </Button>
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  if (!compId) return;
                  mutate('Apply brand background', (draft) => {
                    const comp = draft.canvas.comps.find((c) => c.id === compId);
                    if (comp) comp.background = { type: 'color', hex: brandKit.secondaryColor };
                  });
                  toast.success('Applied brand background');
                }}
              >
                Apply backdrop
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2 py-4 text-center text-muted-foreground">
            <p>{activeCat} library</p>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => insertLayerIntoShot('text', `${activeCat} Element`)}
            >
              Insert sample {activeCat}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
