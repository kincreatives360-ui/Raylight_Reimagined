import { useState } from 'react';
import { EffectPicker } from '@/components/inspector/EffectPicker';
import { EffectSettingsPopover } from '@/components/inspector/EffectSettingsPopover';
import { EffectStylesDialog } from '@/components/inspector/EffectStylesDialog';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { sortPostEffectsCanonical } from '@/engine/postfx/canonical-order';
import {
  PER_LAYER_EFFECT_MAP,
  getAvailablePerLayerEffects,
} from '@/engine/shaders/layer-effects/registry';
import { createEffectNode, createId } from '@/model/factories';
import type { LayerNode, PerLayerEffectId, PostEffectId } from '@/model/project-document';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useVideoGradeStore, type GradeLookId } from '@/stores/video-grade-store';

export interface EffectsLayerInspectorProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

export function EffectsLayerInspector({
  layer,
  showKeyframes,
  onUpdateLayer,
}: EffectsLayerInspectorProps) {
  const [stylesOpen, setStylesOpen] = useState(false);

  if (layer.type === 'effects') {
    const effects = layer.adjustmentEffects ?? [];
    return (
      <div className="space-y-3 text-xs">
        <div className="space-y-1.5 border-b border-border pb-3">
          <span className="text-[11px] font-semibold">Effects layer</span>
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
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold">Effects ({effects.length})</span>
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

          <div className="space-y-1">
            {effects.map((fx) => (
              <div
                key={fx.id}
                className="flex h-7 items-center justify-between rounded-sm border border-border bg-card px-2"
              >
                <span className={fx.visible ? 'truncate' : 'truncate opacity-45'}>{fx.effectId}</span>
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
