import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  ELEMENT_CATEGORIES,
  ICON_PACKS,
  SHAPE_ITEMS,
  type ElementCategoryId,
} from '@/data/element-catalog';
import { ALL_BACKGROUND_SHADERS } from '@/engine/shaders/backgrounds';
import { findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import { createLayer } from '@/model/factories';
import type { BackgroundShaderId, LayerType } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface InsertElementBrowserProps {
  compId: string | null;
}

export function InsertElementBrowser({ compId }: InsertElementBrowserProps) {
  const [activeCat, setActiveCat] = useState<ElementCategoryId>('Icons');
  const mutate = useDocumentStore((s) => s.mutate);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const setSidebarTab = useEditorUIStore((s) => s.setSidebarTab);

  const insertLayerIntoShot = (type: LayerType, name: string) => {
    if (!compId) {
      toast.info('Open a Comp to insert elements');
      return;
    }
    const newLayer = createLayer(type, name);
    mutate(`Insert ${name}`, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === compId);
      if (!comp || comp.shots.length === 0) return;
      const ui = useEditorUIStore.getState();
      const pinnedId = ui.activeShotId ?? ui.selectedShotId;
      const targetShot =
        (pinnedId ? comp.shots.find((s) => s.id === pinnedId) : null) ??
        findActiveShot(comp, usePlaybackStore.getState().currentTime) ??
        comp.shots[0];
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
