import { useState } from 'react';
import { EffectPicker } from '@/components/inspector/EffectPicker';
import { EffectSettingsPopover } from '@/components/inspector/EffectSettingsPopover';
import { EffectStylesDialog } from '@/components/inspector/EffectStylesDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { sortPostEffectsCanonical } from '@/engine/postfx/canonical-order';
import { PER_LAYER_EFFECTS, PER_LAYER_EFFECT_MAP } from '@/engine/shaders/layer-effects/registry';
import { createEffectNode, createId } from '@/model/factories';
import type { LayerNode, PerLayerEffectId, PostEffectId } from '@/model/project-document';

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
          <select
            data-ui="sidebar.effects.add"
            aria-label="Add layer effect"
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              const id = e.target.value as PerLayerEffectId;
              onUpdateLayer(`Add ${id}`, (l) => {
                l.layerEffects.push({
                  id: createId('lfx'),
                  effectId: id,
                  visible: true,
                  params: { ...PER_LAYER_EFFECT_MAP[id].defaults },
                });
              });
            }}
            className="h-5 w-24 rounded-sm bg-secondary px-1 text-[10px] text-foreground outline-none"
          >
            <option value="">+ Add</option>
            {PER_LAYER_EFFECTS.map((fx) => (
              <option key={fx.id} value={fx.id}>
                {fx.id}
              </option>
            ))}
          </select>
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

      {layer.layerEffects.map((fx) => (
        <div key={fx.id} className="space-y-1.5 rounded-md border border-border bg-card p-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium">{fx.effectId}</span>
            <div className="flex items-center gap-0.5">
              <Button
                size="icon-sm"
                variant="ghost"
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

          {fx.effectId === 'Liquid glass' ? (
            <div className="grid grid-cols-2 gap-1">
              <NumberField
                prefix="Frost"
                value={Number(fx.params.frost ?? 27)}
                min={0}
                max={100}
                onChange={(v) =>
                  onUpdateLayer('Liquid glass frost', (l) => {
                    const target = l.layerEffects.find((item) => item.id === fx.id);
                    if (target) target.params.frost = v;
                  })
                }
              />
              <NumberField
                prefix="Refr"
                unit="%"
                value={Number(fx.params.refract ?? 50)}
                min={0}
                max={100}
                onChange={(v) =>
                  onUpdateLayer('Liquid glass refract', (l) => {
                    const target = l.layerEffects.find((item) => item.id === fx.id);
                    if (target) target.params.refract = v;
                  })
                }
              />
              <NumberField
                prefix="Disp"
                unit="%"
                value={Number(fx.params.disperse ?? 40)}
                min={0}
                max={100}
                onChange={(v) =>
                  onUpdateLayer('Liquid glass disperse', (l) => {
                    const target = l.layerEffects.find((item) => item.id === fx.id);
                    if (target) target.params.disperse = v;
                  })
                }
              />
              <NumberField
                prefix="Shine"
                unit="%"
                value={Number(fx.params.shine ?? 100)}
                min={0}
                max={100}
                onChange={(v) =>
                  onUpdateLayer('Liquid glass shine', (l) => {
                    const target = l.layerEffects.find((item) => item.id === fx.id);
                    if (target) target.params.shine = v;
                  })
                }
              />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
