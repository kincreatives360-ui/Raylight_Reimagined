import { useState } from 'react';
import { toast } from 'sonner';
import { EffectPicker } from '@/components/inspector/EffectPicker';
import { EffectSettingsPopover } from '@/components/inspector/EffectSettingsPopover';
import { EffectStylesDialog } from '@/components/inspector/EffectStylesDialog';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { sortPostEffectsCanonical } from '@/engine/postfx/canonical-order';
import {
  PER_LAYER_EFFECT_MAP,
  getAvailablePerLayerEffects,
} from '@/engine/shaders/layer-effects/registry';
import { createEffectNode, createId } from '@/model/factories';
import type { LayerNode, PerLayerEffectId, PostEffectId } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useVideoGradeStore, type GradeLookId } from '@/stores/video-grade-store';

export interface EffectsLayerInspectorProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

const EMPTY_EFFECT_STYLES: ReadonlyArray<NonNullable<ReturnType<typeof useDocumentStore.getState>['document']['effectStyles']>[number]> = [];

export function EffectsLayerInspector({
  layer,
  showKeyframes,
  onUpdateLayer,
}: EffectsLayerInspectorProps) {
  const [stylesOpen, setStylesOpen] = useState(false);
  const [styleQuery, setStyleQuery] = useState('');
  const savedStyles = useDocumentStore((s) => s.document.effectStyles) ?? EMPTY_EFFECT_STYLES;
  const mutateDoc = useDocumentStore((s) => s.mutate);

  if (layer.type === 'effects') {
    const effects = layer.adjustmentEffects ?? [];
    const filteredStyles = savedStyles.filter((st) =>
      !styleQuery.trim() ? true : st.name.toLowerCase().includes(styleQuery.trim().toLowerCase()),
    );
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1.5 border-b border-border pb-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold">Effects layer</span>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  data-ui="sidebar.effects.settings"
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Effects layer settings"
                >
                  <Icon name="sliders" size={12} />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 space-y-2.5 p-3 text-xs">
                <div className="font-semibold text-foreground">Effects layer settings</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground">Cover layers on top lanes</span>
                  <Switch
                    aria-label="Cover layers on top lanes"
                    checked={Boolean(layer.coverLayersOnTopLanes)}
                    onCheckedChange={(checked) =>
                      onUpdateLayer('Cover layers on top lanes', (l) => {
                        l.coverLayersOnTopLanes = checked;
                      })
                    }
                  />
                </div>
              </PopoverContent>
            </Popover>
          </div>
          <NumberField
            prefix="Strength"
            unit="%"
            value={layer.adjustmentStrength ?? 100}
            min={0}
            max={100}
            showKeyframe={showKeyframes}
            onChange={(v) => onUpdateLayer('Effects strength', (l) => { l.adjustmentStrength = v; })}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold">Effects ({effects.length})</span>
            <div className="flex items-center gap-1">
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    data-ui="sidebar.effects.styles"
                    size="xs"
                    variant="ghost"
                    className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
                  >
                    Effect styles
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-60 space-y-2 p-2.5 text-xs">
                  <Input
                    aria-label="Search styles"
                    placeholder="Search styles…"
                    value={styleQuery}
                    onChange={(e) => setStyleQuery(e.target.value)}
                  />
                  <ScrollArea className="max-h-40">
                    {filteredStyles.length === 0 ? (
                      <p className="py-3 text-center text-[11px] text-muted-foreground">
                        No effect styles yet
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {filteredStyles.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => {
                              onUpdateLayer(`Apply ${st.name}`, (l) => {
                                l.adjustmentEffects = sortPostEffectsCanonical(
                                  st.effects.map((fx) => ({
                                    ...structuredClone(fx),
                                    id: createId('fx'),
                                  })),
                                );
                              });
                              toast.success(`Applied "${st.name}"`);
                            }}
                            className="flex w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1 text-left text-[11px] hover:bg-sidebar-accent"
                          >
                            <span className="truncate font-medium text-foreground">{st.name}</span>
                            <span className="text-[10px] text-muted-foreground">
                              {st.effects.length} fx
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                  <Button
                    data-ui="sidebar.effects.create-style"
                    size="xs"
                    variant="secondary"
                    className="w-full"
                    disabled={effects.length === 0}
                    onClick={() => {
                      const name = `Style ${savedStyles.length + 1}`;
                      mutateDoc('Create effect style', (draft) => {
                        if (!draft.effectStyles) draft.effectStyles = [];
                        draft.effectStyles.push({
                          id: createId('fxstyle'),
                          name,
                          effects: effects.map((fx) => structuredClone(fx)),
                        });
                      });
                      toast.success(`Created "${name}"`);
                    }}
                  >
                    Create effect style
                  </Button>
                </PopoverContent>
              </Popover>
              <EffectPicker
                dataUi="sidebar.adjustment.add"
                triggerLabel="Add effect"
                onSelect={(effectId: PostEffectId) => {
                  const fx = createEffectNode(effectId);
                  onUpdateLayer(`Add ${fx.effectId}`, (l) => {
                    if (!l.adjustmentEffects) l.adjustmentEffects = [];
                    l.adjustmentEffects.push(fx);
                    l.adjustmentEffects = sortPostEffectsCanonical(l.adjustmentEffects);
                  });
                }}
              />
            </div>
          </div>

          <div className="space-y-1">
            {effects.map((fx, idx) => (
              <ContextMenu key={fx.id}>
                <ContextMenuTrigger asChild>
                  <div className="flex h-7 items-center justify-between rounded-sm border border-border bg-card px-1.5">
                    <EffectPicker
                      dataUi={`sidebar.effects.row.change.${fx.effectId}`}
                      triggerLabel={fx.effectId}
                      ariaLabel={`Change ${fx.effectId}`}
                      hidePlusIcon
                      className={`h-5 justify-start truncate border-0 bg-transparent px-1 text-[11px] font-normal hover:bg-sidebar-accent ${
                        fx.visible ? 'text-foreground' : 'text-foreground opacity-45'
                      }`}
                      onSelect={(nextEffectId: PostEffectId) => {
                        if (nextEffectId === fx.effectId) return;
                        const replacement = createEffectNode(nextEffectId);
                        onUpdateLayer(`Change to ${nextEffectId}`, (l) => {
                          const arr = l.adjustmentEffects ?? [];
                          const i = arr.findIndex((item) => item.id === fx.id);
                          if (i >= 0) {
                            arr[i] = { ...replacement, id: fx.id, visible: fx.visible, maskSource: fx.maskSource };
                          }
                        });
                      }}
                    />
                    <div className="flex items-center gap-0.5">
                      <EffectSettingsPopover
                        effect={fx}
                        onPatchParams={(patch) =>
                          onUpdateLayer(`Edit ${fx.effectId}`, (l) => {
                            const target = l.adjustmentEffects?.find((item) => item.id === fx.id);
                            if (target) Object.assign(target.params, patch);
                          })
                        }
                        onChangeMix={(mix) =>
                          onUpdateLayer(`Mix ${fx.effectId}`, (l) => {
                            const target = l.adjustmentEffects?.find((item) => item.id === fx.id);
                            if (target) target.mix = mix;
                          })
                        }
                        onChangeMaskSource={(maskSource) =>
                          onUpdateLayer(`Mask ${fx.effectId}`, (l) => {
                            const target = l.adjustmentEffects?.find((item) => item.id === fx.id);
                            if (target) target.maskSource = maskSource;
                          })
                        }
                      />
                      <Button
                        data-ui="sidebar.effects.row.visibility"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={fx.visible ? 'Hide effect' : 'Show effect'}
                        onClick={() =>
                          onUpdateLayer('Toggle effect', (l) => {
                            const target = l.adjustmentEffects?.find((item) => item.id === fx.id);
                            if (target) target.visible = !target.visible;
                          })
                        }
                      >
                        <Icon name={fx.visible ? 'eye' : 'eye-off'} size={12} />
                      </Button>
                      <Button
                        data-ui="sidebar.effects.row.remove"
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Remove effect"
                        onClick={() =>
                          onUpdateLayer('Remove effect', (l) => {
                            l.adjustmentEffects = (l.adjustmentEffects ?? []).filter((item) => item.id !== fx.id);
                          })
                        }
                      >
                        <Icon name="x" size={12} />
                      </Button>
                    </div>
                  </div>
                </ContextMenuTrigger>
                <ContextMenuContent className="w-40 text-xs">
                  <ContextMenuItem
                    disabled={idx === 0}
                    onSelect={() =>
                      onUpdateLayer(`Move ${fx.effectId} up`, (l) => {
                        const arr = l.adjustmentEffects ?? [];
                        if (idx > 0 && idx < arr.length) {
                          [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                        }
                      })
                    }
                  >
                    Move up
                  </ContextMenuItem>
                  <ContextMenuItem
                    disabled={idx === effects.length - 1}
                    onSelect={() =>
                      onUpdateLayer(`Move ${fx.effectId} down`, (l) => {
                        const arr = l.adjustmentEffects ?? [];
                        if (idx >= 0 && idx < arr.length - 1) {
                          [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                        }
                      })
                    }
                  >
                    Move down
                  </ContextMenuItem>
                  <ContextMenuItem
                    onSelect={() =>
                      onUpdateLayer(`Duplicate ${fx.effectId}`, (l) => {
                        const arr = l.adjustmentEffects ?? [];
                        const copy = { ...structuredClone(fx), id: createId('fx') };
                        arr.splice(idx + 1, 0, copy);
                      })
                    }
                  >
                    Duplicate
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Per-Layer Effects (14 effects incl. Liquid glass)
  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[11px] font-semibold text-foreground">Layer effects</span>
        <div className="flex items-center gap-1">
          <Button
            size="xs"
            variant="ghost"
            aria-label="Effect styles"
            onClick={() => setStylesOpen(true)}
            className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
          >
            Styles
          </Button>
          <Select
            dataUi="sidebar.effects.add"
            ariaLabel="Add layer effect"
            value=""
            placeholder="+ Add"
            align="end"
            options={getAvailablePerLayerEffects(layer.type).map((fx) => fx.id)}
            onValueChange={(val) => {
              if (!val) return;
              const id = val as PerLayerEffectId;
              onUpdateLayer(`Add ${id}`, (l) => {
                l.layerEffects.push({
                  id: createId('lfx'),
                  effectId: id,
                  visible: true,
                  params: { ...PER_LAYER_EFFECT_MAP[id].defaults },
                });
              });
            }}
            className="h-5 w-24 px-1.5 text-[10px]"
          />
        </div>
      </div>

      <EffectStylesDialog
        open={stylesOpen}
        onOpenChange={setStylesOpen}
        onApplyStyle={(effects, styleName) =>
          onUpdateLayer(`Apply ${styleName}`, (l) => {
            l.layerEffects = effects;
          })
        }
      />

      {layer.layerEffects.map((fx) => {
        const spec = PER_LAYER_EFFECT_MAP[fx.effectId];
        const patchFxParam = (key: string, value: number | string | boolean) =>
          onUpdateLayer(`${fx.effectId} ${key}`, (l) => {
            const target = l.layerEffects.find((item) => item.id === fx.id);
            if (target) target.params[key] = value;
          });

        return (
          <div key={fx.id} className="space-y-1.5 rounded-md border border-border bg-card p-2">
            <div className="flex items-center justify-between">
              <span className={fx.visible ? 'text-[11px] font-medium' : 'text-[11px] font-medium opacity-45'}>
                {fx.effectId}
              </span>
              <div className="flex items-center gap-0.5">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={fx.visible ? `Hide ${fx.effectId}` : `Show ${fx.effectId}`}
                  onClick={() =>
                    onUpdateLayer('Toggle layer effect', (l) => {
                      const target = l.layerEffects.find((item) => item.id === fx.id);
                      if (target) target.visible = !target.visible;
                    })
                  }
                >
                  <Icon name={fx.visible ? 'eye' : 'eye-off'} size={11} />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove ${fx.effectId}`}
                  onClick={() =>
                    onUpdateLayer('Remove layer effect', (l) => {
                      l.layerEffects = l.layerEffects.filter((item) => item.id !== fx.id);
                    })
                  }
                >
                  <Icon name="x" size={11} />
                </Button>
              </div>
            </div>

            {spec && spec.params.length > 0 ? (
              <div className="space-y-1.5">
                {spec.params.map((ctrl) => {
                  if (ctrl.kind === 'scrub') {
                    return (
                      <div key={ctrl.key} className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-muted-foreground">{ctrl.label}</span>
                        <NumberField
                          unit={ctrl.unit}
                          value={Number(fx.params[ctrl.key] ?? ctrl.defaultValue)}
                          min={ctrl.min}
                          max={ctrl.max}
                          step={ctrl.step ?? 1}
                          showKeyframe={showKeyframes && Boolean(ctrl.animatable)}
                          onChange={(v) => patchFxParam(ctrl.key, v)}
                          className="w-24"
                        />
                      </div>
                    );
                  }
                  if (ctrl.kind === 'select') {
                    return (
                      <div key={ctrl.key} className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-muted-foreground">{ctrl.label}</span>
                        <Select
                          ariaLabel={`${fx.effectId} ${ctrl.label}`}
                          value={String(fx.params[ctrl.key] ?? ctrl.defaultValue)}
                          options={ctrl.options}
                          onValueChange={(v) => patchFxParam(ctrl.key, v)}
                          align="end"
                          className="h-6 w-28 text-[10px]"
                        />
                      </div>
                    );
                  }
                  if (ctrl.kind === 'color') {
                    return (
                      <div key={ctrl.key} className="space-y-1">
                        <span className="text-[10px] text-muted-foreground">{ctrl.label}</span>
                        <ColorRow
                          hex={String(fx.params[ctrl.key] ?? ctrl.defaultValue)}
                          onChangeHex={(hex) => patchFxParam(ctrl.key, hex)}
                        />
                      </div>
                    );
                  }
                  return (
                    <div key={ctrl.key} className="flex items-center justify-between">
                      <span className="text-[10px] text-muted-foreground">{ctrl.label}</span>
                      <Switch
                        checked={Boolean(fx.params[ctrl.key] ?? ctrl.defaultValue)}
                        onCheckedChange={(v) => patchFxParam(ctrl.key, v)}
                      />
                    </div>
                  );
                })}
              </div>
            ) : null}

            {fx.effectId === 'Color grade' ? (
              <button
                type="button"
                onClick={() => {
                  const gradeStore = useVideoGradeStore.getState();
                  gradeStore.patchGrade(`layer:${layer.id}`, {
                    exposure: Number(fx.params.exposure ?? 0),
                    saturation: Number(fx.params.saturation ?? 100),
                    look: (fx.params.look as GradeLookId) ?? 'None',
                  });
                  gradeStore.setTargetScope('layer');
                  useEditorUIStore.getState().setActiveWorkspace('footage');
                }}
                className="flex h-6 w-full cursor-pointer items-center justify-between rounded-sm bg-secondary/70 px-2 text-[10px] font-medium text-foreground hover:bg-secondary"
              >
                <span>Wheels, curves, keys and scopes</span>
                <Icon name="chevron-right" size={11} className="text-muted-foreground" />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
