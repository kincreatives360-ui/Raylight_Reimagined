import { useState } from 'react';
import * as THREE from 'three';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { computeSnapToLayerParams, flattenFocusableLayers } from '@/engine/postfx/dof-math';
import { configureCompCamera, evaluateCameraAtTime } from '@/engine/webgl/CameraController';
import { findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import type { PostEffectNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface DepthOfFieldEditorProps {
  effect: PostEffectNode;
  onPatchParams: (patch: Record<string, number | string | boolean>) => void;
}

const BOKEH_OPTIONS = ['Spherical', 'Anamorphic', 'Vintage', 'Portrait'] as const;

/**
 * 1-to-1 Raylight Depth of Field HUD & `Blur settings` sub-dialog:
 * - `Focus on` (`A point` or any focusable layer in the active shot)
 * - `Aperture` (`f/ 0.7`) + `Blur settings` (`Scene size H cm`, `Highlights Boost %`, `Above %`)
 * - `Bokeh` (`Spherical` | `Anamorphic` | `Vintage` | `Portrait`)
 * - `Position (X, Y)` & `Depth (D)` + `Snap to <Layer>` crosshair (only when `Focus on === 'A point'`)
 */
export function DepthOfFieldEditor({ effect, onPatchParams }: DepthOfFieldEditorProps) {
  const [blurSettingsOpen, setBlurSettingsOpen] = useState(false);
  const doc = useDocumentStore((s) => s.document);
  const activeCompId = useEditorUIStore((s) => s.activeCompId);
  const freeOrbit = useEditorUIStore((s) => s.freeOrbit);
  const comp = doc.canvas.comps.find((c) => c.id === activeCompId) ?? doc.canvas.comps[0] ?? null;
  const activeShotId = usePlaybackStore((s) => (comp ? findActiveShot(comp, s.currentTime)?.id ?? null : null));
  const activeShot = comp?.shots.find((shot) => shot.id === activeShotId) ?? null;
  const focusableLayers = activeShot ? flattenFocusableLayers(activeShot.layers) : [];
  const snapTargetLayer =
    focusableLayers.find((l) => l.type === 'rectangle') ?? focusableLayers[0] ?? null;

  const focusOn = String(effect.params.focusOn ?? 'A point');
  const aperture = Number(effect.params.aperture ?? 0.7);
  const bokeh = String(effect.params.bokeh ?? 'Spherical');
  const positionX = Number(effect.params.positionX ?? 0);
  const positionY = Number(effect.params.positionY ?? 0);
  const depth = Number(effect.params.depth ?? 1.81);
  const sceneSizeCm = Number(effect.params.sceneSizeCm ?? 423.04);
  const highlightsBoost = Number(effect.params.highlightsBoost ?? 0);
  const highlightsAbove = Number(effect.params.highlightsAbove ?? 70);

  const handleSnapToTarget = () => {
    if (!comp || !activeShot || !snapTargetLayer) return;
    const cam = new THREE.PerspectiveCamera();
    const currentTime = usePlaybackStore.getState().currentTime;
    const localTimeSec = Math.max(0, currentTime - activeShot.startTime);
    const evalCam = evaluateCameraAtTime(activeShot.camera, localTimeSec);
    configureCompCamera(
      cam,
      comp.width,
      comp.height,
      comp.lensMm,
      { yawDeg: freeOrbit.yawDeg, pitchDeg: freeOrbit.pitchDeg },
      evalCam,
    );
    const snapped = computeSnapToLayerParams(snapTargetLayer, comp, cam, sceneSizeCm, localTimeSec);
    onPatchParams(snapped);
  };

  return (
    <div className="space-y-2.5 text-xs">
      {/* Focus on */}
      <div className="space-y-1">
        <label className="text-[11px] text-muted-foreground">Focus on</label>
        <Select
          ariaLabel="Focus on"
          value={focusOn}
          options={[
            { value: 'A point', label: 'A point' },
            ...focusableLayers.map((layer) => ({ value: layer.id, label: layer.name })),
          ]}
          onValueChange={(v) => onPatchParams({ focusOn: v })}
        />
      </div>

      {/* Aperture + Blur settings button */}
      <div className="space-y-1">
        <label className="text-[11px] text-muted-foreground">Aperture</label>
        <div className="flex items-center gap-1.5">
          <NumberField
            prefix="f/"
            value={aperture}
            min={0.1}
            max={22}
            step={0.1}
            showKeyframe
            onChange={(v) => onPatchParams({ aperture: v })}
            className="flex-1"
          />
          <Popover open={blurSettingsOpen} onOpenChange={setBlurSettingsOpen}>
            <PopoverTrigger asChild>
              <Button
                size="icon-sm"
                variant={blurSettingsOpen ? 'primary' : 'secondary'}
                aria-label="Blur settings"
                aria-pressed={blurSettingsOpen}
                title="Blur settings"
                className="h-7 w-7 shrink-0"
              >
                <Icon name="sliders" size={13} />
              </Button>
            </PopoverTrigger>
            <PopoverContent side="left" align="start" sideOffset={10} className="w-60 space-y-3 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Blur settings</span>
                <button
                  type="button"
                  aria-label="Close blur settings"
                  onClick={() => setBlurSettingsOpen(false)}
                  className="cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <Icon name="x" size={13} />
                </button>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">Scene size</span>
                <NumberField
                  prefix="H"
                  unit="cm"
                  value={sceneSizeCm}
                  min={10}
                  max={5000}
                  step={5}
                  onChange={(v) => onPatchParams({ sceneSizeCm: v })}
                />
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">Highlights</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="Boost"
                    unit="%"
                    value={highlightsBoost}
                    min={0}
                    max={200}
                    onChange={(v) => onPatchParams({ highlightsBoost: v })}
                  />
                  <NumberField
                    prefix="Above"
                    unit="%"
                    value={highlightsAbove}
                    min={0}
                    max={100}
                    onChange={(v) => onPatchParams({ highlightsAbove: v })}
                  />
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Bokeh */}
      <div className="space-y-1">
        <label className="text-[11px] text-muted-foreground">Bokeh</label>
        <Select
          ariaLabel="Bokeh"
          value={bokeh}
          options={BOKEH_OPTIONS}
          onValueChange={(v) => onPatchParams({ bokeh: v })}
        />
      </div>

      {/* Position (X, Y) & Depth (D) + Snap to Layer — only shown when Focus on = A point */}
      {focusOn === 'A point' ? (
        <>
          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">Position</span>
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="X"
                value={positionX}
                min={-10}
                max={10}
                step={0.05}
                showKeyframe
                onChange={(v) => onPatchParams({ positionX: v })}
              />
              <NumberField
                prefix="Y"
                value={positionY}
                min={-10}
                max={10}
                step={0.05}
                showKeyframe
                onChange={(v) => onPatchParams({ positionY: v })}
              />
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] text-muted-foreground">Depth</span>
            <div className="flex items-center gap-1.5">
              <NumberField
                prefix="D"
                value={depth}
                min={0.05}
                max={30}
                step={0.02}
                showKeyframe
                onChange={(v) => onPatchParams({ depth: v })}
                className="flex-1"
              />
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={!snapTargetLayer}
                aria-label={snapTargetLayer ? `Snap to ${snapTargetLayer.name}` : 'Snap to object'}
                title={snapTargetLayer ? `Snap to ${snapTargetLayer.name}` : 'Snap to object'}
                onClick={handleSnapToTarget}
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
              >
                <Icon name="orbit" size={14} />
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
