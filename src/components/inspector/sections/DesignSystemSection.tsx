import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Select } from '@/components/ui/Select';
import {
  createComponentFromLayer,
  detachComponentInstance,
  resetInstanceOverrides,
  resolveVariantComponent,
} from '@/engine/design-system/components';
import {
  createPaintStyleFromLayer,
  createTextStyleFromLayer,
} from '@/engine/design-system/styles-and-variables';
import { updateLayerById } from '@/lib/layer-tree-ops';
import type { LayerNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';

export interface DesignSystemSectionProps {
  compId: string;
  shotId: string;
  layer: LayerNode;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

export function DesignSystemSection({
  compId,
  shotId,
  layer,
  onUpdateLayer,
}: DesignSystemSectionProps) {
  const doc = useDocumentStore((s) => s.document);
  const mutateDoc = useDocumentStore((s) => s.mutate);

  const components = doc.components ?? [];
  const componentSets = doc.componentSets ?? [];
  const paintStyles = doc.paintStyles ?? [];
  const textStyles = doc.textStyles ?? [];
  const colorVariables = (doc.variables ?? []).filter((v) => v.type === 'color');

  const inst = layer.componentInstance;
  const boundComp = inst ? components.find((c) => c.id === inst.componentId) ?? null : null;
  const boundSet = inst?.componentSetId
    ? componentSets.find((s) => s.id === inst.componentSetId) ?? null
    : null;
  const hasOverrides = Boolean(
    inst &&
      ((inst.overrides && Object.keys(inst.overrides).length > 0) ||
        (inst.propertyValues && Object.keys(inst.propertyValues).length > 0)),
  );

  const handleCreateComponent = () => {
    const def = createComponentFromLayer(layer, layer.name);
    mutateDoc(`Create component "${def.name}"`, (draft) => {
      if (!draft.components) draft.components = [];
      draft.components.push(def);
      const shot = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((s) => s.id === shotId);
      if (shot) {
        updateLayerById(shot.layers, layer.id, (l) => {
          l.componentInstance = {
            componentId: def.id,
            componentSetId: null,
            overrides: {},
          };
        });
      }
    });
    toast.success(`Created component "${def.name}"`);
  };

  const handleDetachInstance = () => {
    const detached = detachComponentInstance(layer, doc);
    mutateDoc('Detach instance', (draft) => {
      const shot = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((s) => s.id === shotId);
      if (!shot) return;
      updateLayerById(shot.layers, layer.id, (l) => {
        Object.assign(l, detached);
      });
    });
    toast.success('Detached component instance');
  };

  const handleSavePaintStyle = () => {
    const style = createPaintStyleFromLayer(layer);
    mutateDoc(`Create fill style "${style.name}"`, (draft) => {
      if (!draft.paintStyles) draft.paintStyles = [];
      draft.paintStyles.push(style);
      const shot = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((s) => s.id === shotId);
      if (shot) {
        updateLayerById(shot.layers, layer.id, (l) => {
          l.fillStyleId = style.id;
        });
      }
    });
    toast.success(`Saved fill style "${style.name}"`);
  };

  const handleSaveTextStyle = () => {
    const style = createTextStyleFromLayer(layer);
    if (!style) return;
    mutateDoc(`Create text style "${style.name}"`, (draft) => {
      if (!draft.textStyles) draft.textStyles = [];
      draft.textStyles.push(style);
      const shot = draft.canvas.comps.find((c) => c.id === compId)?.shots.find((s) => s.id === shotId);
      if (shot) {
        updateLayerById(shot.layers, layer.id, (l) => {
          l.textStyleId = style.id;
        });
      }
    });
    toast.success(`Saved text style "${style.name}"`);
  };

  const supportsFillStyle = layer.type !== 'group' && layer.type !== 'cloner' && layer.type !== 'image' && layer.type !== 'video';

  return (
    <div data-ui="inspector.design-system" className="space-y-2 border-b border-border pb-3">
      {/* Component Instance or Create Component */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-foreground">Component</span>
          {inst ? <Badge variant="default">Instance</Badge> : null}
        </div>
        {inst ? (
          <div className="flex items-center gap-1">
            {hasOverrides ? (
              <Button
                size="xs"
                variant="ghost"
                onClick={() =>
                  onUpdateLayer('Reset instance overrides', (l) => {
                    resetInstanceOverrides(l);
                  })
                }
                className="h-5 px-1.5 text-[10px]"
              >
                Reset
              </Button>
            ) : null}
            <Button
              data-ui="inspector.component.detach"
              size="xs"
              variant="secondary"
              onClick={handleDetachInstance}
              className="h-5 px-1.5 text-[10px]"
            >
              Detach
            </Button>
          </div>
        ) : (
          <Button
            data-ui="inspector.component.create"
            size="xs"
            variant="ghost"
            onClick={handleCreateComponent}
            className="h-5 px-1.5 text-[10px]"
          >
            Create component
          </Button>
        )}
      </div>

      {inst ? (
        <div className="space-y-1.5">
          <div className="truncate text-[10px] text-muted-foreground">
            {boundSet ? boundSet.name : boundComp ? boundComp.name : 'Source component missing'}
          </div>

          {boundSet
            ? Object.entries(boundSet.variantAxes).map(([axis, options]) => (
                <div key={axis} className="grid grid-cols-[64px_1fr] items-center gap-1.5">
                  <span className="truncate text-[10px] text-muted-foreground">{axis}</span>
                  <Select
                    ariaLabel={`Variant ${axis}`}
                    value={inst.variantSelection?.[axis] ?? boundComp?.variantValues?.[axis] ?? options[0] ?? ''}
                    options={options}
                    onValueChange={(nextVal) => {
                      const nextSel = {
                        ...(boundComp?.variantValues ?? {}),
                        ...(inst.variantSelection ?? {}),
                        [axis]: nextVal,
                      };
                      const matched = resolveVariantComponent(doc, boundSet.id, nextSel);
                      onUpdateLayer(`Switch variant ${axis}=${nextVal}`, (l) => {
                        if (!l.componentInstance) return;
                        l.componentInstance.variantSelection = nextSel;
                        if (matched) {
                          l.componentInstance.componentId = matched.id;
                          l.transform.width = matched.source.transform.width;
                          l.transform.height = matched.source.transform.height;
                        }
                      });
                    }}
                    className="h-6"
                  />
                </div>
              ))
            : null}
        </div>
      ) : null}

      {/* Shared Fill Style */}
      {supportsFillStyle ? (
        <div className="flex items-center gap-1">
          <span className="w-16 shrink-0 text-[10px] text-muted-foreground">Fill style</span>
          <Select
            ariaLabel="Shared fill style"
            value={
              layer.fillStyleId && paintStyles.some((s) => s.id === layer.fillStyleId)
                ? layer.fillStyleId
                : '__none__'
            }
            options={[
              { value: '__none__', label: 'None' },
              ...paintStyles.map((s) => ({ value: s.id, label: s.name })),
            ]}
            onValueChange={(val) =>
              onUpdateLayer('Bind fill style', (l) => {
                l.fillStyleId = val === '__none__' ? null : val;
              })
            }
            className="h-6 min-w-0 flex-1"
          />
          <Button
            data-ui="inspector.style.save-fill"
            size="icon-sm"
            variant="ghost"
            aria-label="Save as shared fill style"
            onClick={handleSavePaintStyle}
            className="size-6 shrink-0"
          >
            <Icon name="plus" size={11} />
          </Button>
        </div>
      ) : null}

      {/* Shared Text Style */}
      {layer.type === 'text' ? (
        <div className="flex items-center gap-1">
          <span className="w-16 shrink-0 text-[10px] text-muted-foreground">Text style</span>
          <Select
            ariaLabel="Shared text style"
            value={
              layer.textStyleId && textStyles.some((s) => s.id === layer.textStyleId)
                ? layer.textStyleId
                : '__none__'
            }
            options={[
              { value: '__none__', label: 'None' },
              ...textStyles.map((s) => ({ value: s.id, label: s.name })),
            ]}
            onValueChange={(val) =>
              onUpdateLayer('Bind text style', (l) => {
                l.textStyleId = val === '__none__' ? null : val;
              })
            }
            className="h-6 min-w-0 flex-1"
          />
          <Button
            data-ui="inspector.style.save-text"
            size="icon-sm"
            variant="ghost"
            aria-label="Save as shared text style"
            onClick={handleSaveTextStyle}
            className="size-6 shrink-0"
          >
            <Icon name="plus" size={11} />
          </Button>
        </div>
      ) : null}

      {/* Color Variable Binding */}
      {supportsFillStyle && colorVariables.length > 0 ? (
        <div className="flex items-center gap-1">
          <span className="w-16 shrink-0 text-[10px] text-muted-foreground">Color var</span>
          <Select
            ariaLabel="Color variable"
            value={
              layer.variableBindings?.fillColor &&
              colorVariables.some((v) => v.id === layer.variableBindings?.fillColor)
                ? layer.variableBindings.fillColor
                : '__none__'
            }
            options={[
              { value: '__none__', label: 'None' },
              ...colorVariables.map((v) => ({ value: v.id, label: v.name })),
            ]}
            onValueChange={(val) =>
              onUpdateLayer('Bind color variable', (l) => {
                if (val === '__none__') {
                  if (l.variableBindings) delete l.variableBindings.fillColor;
                } else {
                  l.variableBindings = { ...(l.variableBindings ?? {}), fillColor: val };
                }
              })
            }
            className="h-6 min-w-0 flex-1"
          />
        </div>
      ) : null}
    </div>
  );
}
