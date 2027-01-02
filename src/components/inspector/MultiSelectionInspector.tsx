import { useState } from 'react';
import type { IconName } from '@/assets/icons/registry';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import {
  detectSmartSelection,
  filterEditableLayers,
  resolveMixedNumber,
  resolveMixedString,
  type AlignAxis,
  type AlignTargetMode,
} from '@/engine/tools/selection-geometry';
import {
  alignSelectedLayersInShot,
  applySmartSelectionGapInShot,
  distributeSelectedLayersInShot,
  flipSelectedLayersInShot,
  isAutoLayoutFlowChild,
  tidySmartSelectionInShot,
} from '@/engine/tools/selection-ops';
import {
  findOwningComponentInstance,
  recordInstanceEditsAsOverrides,
} from '@/engine/design-system/components';
import { ALL_BLEND_MODES } from '@/engine/webgl/BlendModes';
import {
  createSolidFillPaint,
  ensureLayerFills,
  setTopSolidFillColor,
  syncLegacyFill,
} from '@/engine/paint/paint-model';
import { clonePlain } from '@/lib/clone-plain';
import { findLayerById, findParentLayerById, isArrangeActive } from '@/lib/layer-tree-ops';
import type { BlendMode, CompNode, LayerNode, ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';

export interface MultiSelectionInspectorProps {
  comp: CompNode;
  shot: ShotNode;
  selectedLayers: LayerNode[];
}

const ALIGN_BUTTONS: ReadonlyArray<{ id: AlignAxis; label: string; icon: IconName }> = [
  { id: 'left', label: 'Align left', icon: 'align-left' },
  { id: 'center-h', label: 'Align horizontal centers', icon: 'align-center-h' },
  { id: 'right', label: 'Align right', icon: 'align-right' },
  { id: 'top', label: 'Align top', icon: 'align-top' },
  { id: 'center-v', label: 'Align vertical centers', icon: 'align-center-v' },
  { id: 'bottom', label: 'Align bottom', icon: 'align-bottom' },
];

export function MultiSelectionInspector({
  comp,
  shot,
  selectedLayers,
}: MultiSelectionInspectorProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);
  const [alignMode, setAlignMode] = useState<AlignTargetMode>('selection');
  const [keyLayerId, setKeyLayerId] = useState<string>('');

  const editable = filterEditableLayers(selectedLayers);
  const lockedCount = selectedLayers.filter((l) => l.locked).length;
  const editableIds = editable.map((l) => l.id);
  const effectiveKeyId = editable.some((l) => l.id === keyLayerId) ? keyLayerId : (editable[0]?.id ?? '');
  const smartEligible = (() => {
    if (editable.length < 2) return [];
    const firstParentId = findParentLayerById(shot.layers, editable[0].id)?.id ?? null;
    const sameParent = editable.every(
      (l) => (findParentLayerById(shot.layers, l.id)?.id ?? null) === firstParentId,
    );
    if (!sameParent) return [];
    if (editable.some((l) => isAutoLayoutFlowChild(shot, l))) return [];
    return editable;
  })();
  const smartRun = smartEligible.length >= 2 ? detectSmartSelection(smartEligible) : null;

  const onEndTx = (ok: boolean) => (ok ? commitTransaction() : abortTransaction());

  const mutateEditable = (label: string, fn: (layer: LayerNode) => void) => {
    if (editableIds.length === 0) return;
    mutate(label, (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      if (!targetShot) return;
      for (const id of editableIds) {
        const layer = findLayerById(targetShot.layers, id);
        if (layer && !layer.locked && layer.visible) {
          const trackOverride = Boolean(findOwningComponentInstance(targetShot.layers, layer.id));
          const before = trackOverride ? clonePlain(layer) : null;
          fn(layer);
          if (before) {
            recordInstanceEditsAsOverrides(targetShot.layers, layer.id, before, layer);
          }
        }
      }
    });
  };

  const runShotOp = (label: string, fn: (targetShot: ShotNode) => void) => {
    mutate(label, (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      if (targetShot) fn(targetShot);
    });
  };

  const meanOf = (vals: number[], fallback = 0) =>
    vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : fallback;

  const xs = editable.map((l) => l.transform.x);
  const ys = editable.map((l) => l.transform.y);
  const zs = editable.map((l) => l.transform.z);
  const rots = editable.map((l) => l.transform.rotation);
  const tiltXs = editable.map((l) => l.transform.tiltX);
  const tiltYs = editable.map((l) => l.transform.tiltY);
  const opacities = editable.map((l) => l.opacity);
  const widths = editable.map((l) => l.transform.width);
  const heights = editable.map((l) => l.transform.height);
  const radii = editable.map((l) => l.cornerRadius);

  const xVal = resolveMixedNumber(xs);
  const yVal = resolveMixedNumber(ys);
  const zVal = resolveMixedNumber(zs);
  const rotVal = resolveMixedNumber(rots);
  const tiltXVal = resolveMixedNumber(tiltXs);
  const tiltYVal = resolveMixedNumber(tiltYs);
  const opacityVal = resolveMixedNumber(opacities);

  const allSupportSize =
    editable.length > 0 && editable.every((l) => l.type !== 'group' && !isArrangeActive(l));
  const wVal = resolveMixedNumber(widths);
  const hVal = resolveMixedNumber(heights);

  const allSupportBlend = editable.length > 0 && editable.every((l) => l.type !== 'group');
  const blendVal = resolveMixedString(editable.map((l) => l.blendMode));

  const allSupportRadius =
    editable.length > 0 && editable.every((l) => l.type !== 'group' && l.type !== 'text');
  const radiusVal = resolveMixedNumber(radii);

  const allSupportFill =
    editable.length > 0 &&
    editable.every(
      (l) => l.type !== 'group' && l.type !== 'cloner' && l.type !== 'image' && l.type !== 'video',
    );
  const fillHexVal = resolveMixedString(editable.map((l) => l.fill.color.toUpperCase()));
  const fillOpVal = resolveMixedNumber(editable.map((l) => l.fill.opacity));

  return (
    <div data-ui="inspector.multi-selection" className="space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-foreground">{selectedLayers.length} layers selected</span>
        {lockedCount > 0 ? (
          <span className="text-[10px] text-muted-foreground">{lockedCount} locked</span>
        ) : null}
      </div>

      {/* Align & Distribute */}
      <div className="space-y-2 border-b border-border pb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-foreground">Align &amp; distribute</span>
          <Select
            ariaLabel="Align target mode"
            value={
              alignMode === 'key-object'
                ? 'Key object'
                : alignMode === 'canvas'
                  ? 'Canvas'
                  : 'Selection'
            }
            options={['Selection', 'Key object', 'Canvas']}
            onValueChange={(v) =>
              setAlignMode(v === 'Key object' ? 'key-object' : v === 'Canvas' ? 'canvas' : 'selection')
            }
            align="end"
            className="h-6 w-24 text-[10px]"
          />
        </div>

        {alignMode === 'key-object' && editable.length > 1 ? (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-muted-foreground">Key layer</span>
            <Select
              ariaLabel="Key object layer"
              value={effectiveKeyId}
              options={editable.map((l) => ({ value: l.id, label: l.name }))}
              onValueChange={setKeyLayerId}
              align="end"
              className="h-6 w-32 text-[10px]"
            />
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-0.5 rounded-md bg-secondary/50 p-1">
          {ALIGN_BUTTONS.map((btn) => (
            <Tooltip key={btn.id}>
              <TooltipTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={editable.length === 0}
                  aria-label={btn.label}
                  onClick={() =>
                    runShotOp(btn.label, (s) => {
                      alignSelectedLayersInShot(
                        s,
                        editableIds,
                        btn.id,
                        { width: comp.width, height: comp.height },
                        alignMode,
                        effectiveKeyId,
                      );
                    })
                  }
                  className="h-6 w-6 px-0 text-muted-foreground hover:text-foreground"
                >
                  <Icon name={btn.icon} size={13} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{btn.label}</TooltipContent>
            </Tooltip>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <Button
            size="xs"
            variant="secondary"
            disabled={editable.length < 3}
            onClick={() =>
              runShotOp('Distribute horizontally', (s) => {
                distributeSelectedLayersInShot(s, editableIds, 'horizontal');
              })
            }
          >
            Distribute H
          </Button>
          <Button
            size="xs"
            variant="secondary"
            disabled={editable.length < 3}
            onClick={() =>
              runShotOp('Distribute vertically', (s) => {
                distributeSelectedLayersInShot(s, editableIds, 'vertical');
              })
            }
          >
            Distribute V
          </Button>
        </div>
      </div>

      {/* Smart Selection Spacing & Tidy Up */}
      {smartRun ? (
        <div data-ui="inspector.smart-selection" className="space-y-2 border-b border-border pb-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-foreground">
              Smart selection ({smartRun.axis === 'horizontal' ? 'Row' : 'Column'})
            </span>
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                runShotOp('Tidy up selection', (s) => {
                  tidySmartSelectionInShot(s, editableIds);
                })
              }
              className="h-5 px-1.5 text-[10px] text-primary hover:text-primary"
            >
              Tidy up
            </Button>
          </div>
          <NumberField
            prefix={smartRun.axis === 'horizontal' ? '↔' : '↕'}
            ariaLabel="Smart selection spacing"
            value={Math.round(smartRun.averageGap)}
            mixed={!smartRun.isUniform}
            min={-500}
            max={2000}
            onScrubStart={() => beginTransaction('Adjust smart selection spacing')}
            onScrubEnd={onEndTx}
            onChange={(gap) =>
              runShotOp('Adjust smart selection spacing', (s) => {
                applySmartSelectionGapInShot(s, editableIds, gap);
              })
            }
          />
        </div>
      ) : null}

      {/* Position & Flip */}
      <div className="space-y-2 border-b border-border pb-3">
        <span className="text-[11px] font-semibold text-foreground">Position</span>
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField
            prefix="X"
            value={xVal.mixed ? meanOf(xs) : xVal.value}
            mixed={xVal.mixed}
            disabled={editable.length === 0}
            onScrubStart={() => beginTransaction('Move selection X')}
            onScrubEnd={onEndTx}
            onChange={(x) => mutateEditable('Move selection X', (l) => { l.transform.x = x; })}
          />
          <NumberField
            prefix="Y"
            value={yVal.mixed ? meanOf(ys) : yVal.value}
            mixed={yVal.mixed}
            disabled={editable.length === 0}
            onScrubStart={() => beginTransaction('Move selection Y')}
            onScrubEnd={onEndTx}
            onChange={(y) => mutateEditable('Move selection Y', (l) => { l.transform.y = y; })}
          />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField
            prefix="Z"
            value={zVal.mixed ? meanOf(zs) : zVal.value}
            mixed={zVal.mixed}
            disabled={editable.length === 0}
            onScrubStart={() => beginTransaction('Move selection Z')}
            onScrubEnd={onEndTx}
            onChange={(z) => mutateEditable('Move selection Z', (l) => { l.transform.z = z; })}
          />
          <NumberField
            unit="°"
            value={rotVal.mixed ? meanOf(rots) : rotVal.value}
            mixed={rotVal.mixed}
            disabled={editable.length === 0}
            onScrubStart={() => beginTransaction('Rotate selection')}
            onScrubEnd={onEndTx}
            onChange={(rotation) => mutateEditable('Rotate selection', (l) => { l.transform.rotation = rotation; })}
          />
        </div>
        <div className="flex items-center gap-1">
          <Button
            size="xs"
            variant="secondary"
            disabled={editable.length === 0}
            onClick={() =>
              mutateEditable('Rotate selection 90°', (l) => {
                l.transform.rotation = (l.transform.rotation + 90) % 360;
              })
            }
          >
            90°
          </Button>
          <Button
            size="xs"
            variant="secondary"
            disabled={editable.length === 0}
            aria-label="Flip selection horizontal"
            onClick={() =>
              runShotOp('Flip selection horizontal', (s) => {
                flipSelectedLayersInShot(s, editableIds, 'horizontal');
              })
            }
            className="gap-1"
          >
            <Icon name="flip-h" size={11} />
            Flip H
          </Button>
          <Button
            size="xs"
            variant="secondary"
            disabled={editable.length === 0}
            aria-label="Flip selection vertical"
            onClick={() =>
              runShotOp('Flip selection vertical', (s) => {
                flipSelectedLayersInShot(s, editableIds, 'vertical');
              })
            }
            className="gap-1"
          >
            <Icon name="flip-v" size={11} />
            Flip V
          </Button>
        </div>
      </div>

      {/* Tilt */}
      <div className="space-y-2 border-b border-border pb-3">
        <span className="text-[11px] font-semibold text-foreground">Tilt</span>
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField
            prefix="X"
            unit="°"
            value={tiltXVal.mixed ? meanOf(tiltXs) : tiltXVal.value}
            mixed={tiltXVal.mixed}
            min={-180}
            max={180}
            disabled={editable.length === 0}
            onScrubStart={() => beginTransaction('Tilt selection X')}
            onScrubEnd={onEndTx}
            onChange={(tiltX) => mutateEditable('Tilt selection X', (l) => { l.transform.tiltX = tiltX; })}
          />
          <NumberField
            prefix="Y"
            unit="°"
            value={tiltYVal.mixed ? meanOf(tiltYs) : tiltYVal.value}
            mixed={tiltYVal.mixed}
            min={-180}
            max={180}
            disabled={editable.length === 0}
            onScrubStart={() => beginTransaction('Tilt selection Y')}
            onScrubEnd={onEndTx}
            onChange={(tiltY) => mutateEditable('Tilt selection Y', (l) => { l.transform.tiltY = tiltY; })}
          />
        </div>
      </div>

      {/* Layout (only when all selected layers support W/H) */}
      {allSupportSize ? (
        <div className="space-y-2 border-b border-border pb-3">
          <span className="text-[11px] font-semibold text-foreground">Layout</span>
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField
              prefix="W"
              value={wVal.mixed ? meanOf(widths, 100) : wVal.value}
              mixed={wVal.mixed}
              min={4}
              max={8000}
              onScrubStart={() => beginTransaction('Resize selection W')}
              onScrubEnd={onEndTx}
              onChange={(width) => mutateEditable('Resize selection W', (l) => { l.transform.width = width; })}
            />
            <NumberField
              prefix="H"
              value={hVal.mixed ? meanOf(heights, 100) : hVal.value}
              mixed={hVal.mixed}
              min={4}
              max={8000}
              onScrubStart={() => beginTransaction('Resize selection H')}
              onScrubEnd={onEndTx}
              onChange={(height) => mutateEditable('Resize selection H', (l) => { l.transform.height = height; })}
            />
          </div>
        </div>
      ) : null}

      {/* Appearance */}
      <div className="space-y-2 border-b border-border pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Appearance</span>
          {allSupportBlend ? (
            <Select
              ariaLabel="Selection blend mode"
              value={blendVal.mixed ? 'Mixed' : blendVal.value}
              options={blendVal.mixed ? ['Mixed', ...ALL_BLEND_MODES] : ALL_BLEND_MODES}
              onValueChange={(val) => {
                if (val === 'Mixed') return;
                mutateEditable('Change selection blend mode', (l) => {
                  l.blendMode = val as BlendMode;
                });
              }}
              align="end"
              className="h-6 w-28 text-[11px]"
            />
          ) : null}
        </div>
        <div className={allSupportRadius ? 'grid grid-cols-2 gap-1.5' : ''}>
          <NumberField
            prefix="Op"
            unit="%"
            value={opacityVal.mixed ? meanOf(opacities, 100) : opacityVal.value}
            mixed={opacityVal.mixed}
            min={0}
            max={100}
            disabled={editable.length === 0}
            onScrubStart={() => beginTransaction('Change selection opacity')}
            onScrubEnd={onEndTx}
            onChange={(opacity) => mutateEditable('Change selection opacity', (l) => { l.opacity = opacity; })}
          />
          {allSupportRadius ? (
            <NumberField
              prefix="R"
              unit="%"
              value={radiusVal.mixed ? meanOf(radii, 0) : radiusVal.value}
              mixed={radiusVal.mixed}
              min={0}
              max={100}
              onScrubStart={() => beginTransaction('Change selection corner radius')}
              onScrubEnd={onEndTx}
              onChange={(r) =>
                mutateEditable('Change selection corner radius', (l) => {
                  l.cornerRadius = r;
                  l.cornerRadii = { tl: r, tr: r, br: r, bl: r };
                })
              }
            />
          ) : null}
        </div>
      </div>

      {/* Fill (when all selected layers support solid fill) */}
      {allSupportFill ? (
        <div className="space-y-2 border-b border-border pb-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-foreground">Fill</span>
            {fillHexVal.mixed ? (
              <span className="text-[10px] italic text-muted-foreground">Mixed</span>
            ) : null}
          </div>
          <ColorRow
            hex={fillHexVal.mixed ? '808080' : fillHexVal.value}
            opacity={fillOpVal.mixed ? 100 : Math.round(fillOpVal.value)}
            onChangeHex={(hex) =>
              mutateEditable('Change selection fill color', (l) => {
                setTopSolidFillColor(l, hex);
              })
            }
            onChangeOpacity={(opacity) =>
              mutateEditable('Change selection fill opacity', (l) => {
                const fills = ensureLayerFills(l);
                if (fills.length > 0) {
                  const top = fills[fills.length - 1];
                  top.enabled = true;
                  top.opacity = opacity;
                } else {
                  fills.push(createSolidFillPaint(l.fill.color, opacity, true));
                }
                syncLegacyFill(l);
              })
            }
          />
        </div>
      ) : null}
    </div>
  );
}
