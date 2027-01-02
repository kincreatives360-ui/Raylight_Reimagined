import { useEffect, useState } from 'react';
import { DepthOfFieldEditor } from '@/components/inspector/DepthOfFieldEditor';
import { GradientMapEditor } from '@/components/inspector/GradientMapEditor';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { POST_EFFECT_SCHEMAS } from '@/engine/postfx/effect-schemas';
import { findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import type { PostEffectNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { useVideoGradeStore, type GradeLookId } from '@/stores/video-grade-store';

export interface EffectSettingsPopoverProps {
  effect: PostEffectNode;
  onPatchParams: (patch: Record<string, number | string | boolean>) => void;
  onChangeMix: (mix: number) => void;
  onChangeMaskSource?: (maskSource: string) => void;
}

export function EffectSettingsPopover({
  effect,
  onPatchParams,
  onChangeMix,
  onChangeMaskSource,
}: EffectSettingsPopoverProps) {
  const [open, setOpen] = useState(false);
  const schema = POST_EFFECT_SCHEMAS[effect.effectId];

  useEffect(() => {
    if (effect.effectId !== 'Depth of field') return;
    useEditorUIStore.getState().setEditingDofEffectId(open ? effect.id : null);
    return () => {
      if (useEditorUIStore.getState().editingDofEffectId === effect.id) {
        useEditorUIStore.getState().setEditingDofEffectId(null);
      }
    };
  }, [open, effect.id, effect.effectId]);

  const openColorGradingWorkspace = () => {
    const doc = useDocumentStore.getState().document;
    const compId = useEditorUIStore.getState().activeCompId;
    const comp = doc.canvas.comps.find((c) => c.id === compId) ?? doc.canvas.comps[0];
    const shot = comp ? findActiveShot(comp, usePlaybackStore.getState().currentTime) : null;
    if (shot) {
      const gradeKey = `shot:${shot.id}`;
      const gradeStore = useVideoGradeStore.getState();
      gradeStore.patchGrade(gradeKey, {
        exposure: Number(effect.params.exposure ?? 0),
        saturation: Number(effect.params.saturation ?? 100),
        look: (effect.params.look as GradeLookId) ?? 'None',
      });
    }
    useVideoGradeStore.getState().setTargetScope('shot');
    setOpen(false);
    useEditorUIStore.getState().setActiveWorkspace('footage');
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          data-ui="sidebar.effects.row.settings"
          size="xs"
          variant="ghost"
          aria-label={`${effect.effectId} settings`}
          className="h-5 px-1.5 text-[10px]"
        >
          Edit
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className={`${effect.effectId === 'Gradient map' ? 'w-[272px]' : 'w-60'} space-y-2.5 p-3 text-xs`}
      >
        <div className="font-semibold text-foreground">{effect.effectId}</div>

        {effect.effectId === 'Gradient map' ? (
          <GradientMapEditor effect={effect} onPatchParams={onPatchParams} />
        ) : effect.effectId === 'Depth of field' ? (
          <DepthOfFieldEditor effect={effect} onPatchParams={onPatchParams} />
        ) : (
        <div className="space-y-2">
          {schema.params.map((ctrl) => {
            if (ctrl.kind === 'scrub') {
              return (
                <div key={ctrl.key} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground">{ctrl.label}</span>
                  <NumberField
                    unit={ctrl.unit}
                    value={Number(effect.params[ctrl.key] ?? ctrl.defaultValue)}
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step ?? 1}
                    showKeyframe={Boolean(ctrl.animatable)}
                    onChange={(v) => onPatchParams({ [ctrl.key]: v })}
                    className="w-28"
                  />
                </div>
              );
            }
            if (ctrl.kind === 'select') {
              return (
                <div key={ctrl.key} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground">{ctrl.label}</span>
                  <Select
                    ariaLabel={ctrl.label}
                    value={String(effect.params[ctrl.key] ?? ctrl.defaultValue)}
                    options={ctrl.options}
                    onValueChange={(v) => onPatchParams({ [ctrl.key]: v })}
                    align="end"
                    className="h-6 w-28 text-[11px]"
                  />
                </div>
              );
            }
            if (ctrl.kind === 'color') {
              return (
                <div key={ctrl.key} className="space-y-1">
                  <span className="text-[11px] text-muted-foreground">{ctrl.label}</span>
                  <ColorRow
                    hex={String(effect.params[ctrl.key] ?? ctrl.defaultValue)}
                    onChangeHex={(hex) => onPatchParams({ [ctrl.key]: hex })}
                  />
                </div>
              );
            }
            return (
              <div key={ctrl.key} className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">{ctrl.label}</span>
                <Switch
                  checked={Boolean(effect.params[ctrl.key] ?? ctrl.defaultValue)}
                  onCheckedChange={(v) => onPatchParams({ [ctrl.key]: v })}
                />
              </div>
            );
          })}
        </div>
        )}

        {effect.effectId === 'Color grade' ? (
          <div className="border-t border-border pt-2">
            <button
              type="button"
              data-ui="sidebar.effects.color-grade.open-video"
              onClick={openColorGradingWorkspace}
              className="flex h-7 w-full cursor-pointer items-center justify-between rounded-md bg-secondary/70 px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <span>Wheels, curves, keys and scopes</span>
              <Icon name="chevron-right" size={12} className="text-muted-foreground" />
            </button>
          </div>
        ) : null}

        <div className="space-y-2 border-t border-border pt-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted-foreground">Mix</span>
            <NumberField
              unit="%"
              value={effect.mix}
              min={0}
              max={100}
              onChange={onChangeMix}
              className="w-24"
            />
          </div>
          {onChangeMaskSource ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">Mask</span>
              <Select
                ariaLabel="Effect mask source"
                value={effect.maskSource}
                options={(() => {
                  const doc = useDocumentStore.getState().document;
                  const compId = useEditorUIStore.getState().activeCompId;
                  const comp = doc.canvas.comps.find((c) => c.id === compId) ?? doc.canvas.comps[0];
                  const shot = comp ? findActiveShot(comp, usePlaybackStore.getState().currentTime) : null;
                  const names: string[] = [];
                  const walk = (list: typeof shot extends null ? never : NonNullable<typeof shot>['layers']) => {
                    for (const l of list) {
                      if (l.type !== 'effects') names.push(l.name);
                      if (l.children) walk(l.children);
                    }
                  };
                  if (shot) walk(shot.layers);
                  return ['Everywhere', 'Center', 'Edges', 'Noise', 'Gradient', 'This picture', ...names];
                })()}
                onValueChange={onChangeMaskSource}
                align="end"
                className="h-6 w-28 text-[11px]"
              />
            </div>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  );
}
