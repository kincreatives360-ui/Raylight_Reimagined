import type { IconName } from '@/assets/icons/registry';
import { TypeSettingsDialog } from '@/components/inspector/TypeSettingsDialog';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import {
  getVariableFontDescriptor,
  resolveEffectiveFontWeight,
  resolveNamedFontWeight,
} from '@/engine/text/variable-fonts';
import { hasVectorPath } from '@/engine/vector/normalize-vector-geometry';
import type { LayerNode, TextPathBinding, TypographyConfig } from '@/model/project-document';

const ALIGN_H_ICONS: ReadonlyArray<{ id: 'left' | 'center' | 'right' | 'justify'; label: string; icon: IconName }> = [
  { id: 'left', label: 'Align text left', icon: 'align-left' },
  { id: 'center', label: 'Align text center', icon: 'align-center-h' },
  { id: 'right', label: 'Align text right', icon: 'align-right' },
  { id: 'justify', label: 'Justify text', icon: 'align-justify' },
];

const ALIGN_V_ICONS: ReadonlyArray<{ id: 'top' | 'middle' | 'bottom'; label: string; icon: IconName }> = [
  { id: 'top', label: 'Align text top', icon: 'align-top' },
  { id: 'middle', label: 'Align text middle', icon: 'align-center-v' },
  { id: 'bottom', label: 'Align text bottom', icon: 'align-bottom' },
];

export interface TypographySectionProps {
  layer: LayerNode;
  shotLayers?: LayerNode[];
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

const FONT_FAMILIES = ['Poppins', 'Manrope Variable', 'Montserrat Variable', 'Inter', 'Space Grotesk'];
const WEIGHTS = ['Light', 'Regular', 'Medium', 'SemiBold', 'Bold', 'Black'];

function collectVectorLayers(layers: LayerNode[], excludeId: string): LayerNode[] {
  const out: LayerNode[] = [];
  const walk = (list: LayerNode[]) => {
    for (const l of list) {
      if (l.id !== excludeId && hasVectorPath(l)) out.push(l);
      if (l.children?.length) walk(l.children);
    }
  };
  walk(layers);
  return out;
}

export function TypographySection({
  layer,
  shotLayers = [],
  showKeyframes,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
}: TypographySectionProps) {
  const typo = layer.typography;
  if (!typo) return null;

  const varDesc = getVariableFontDescriptor(typo.fontFamily);
  const wghtAxis = varDesc?.axes.find((a) => a.tag === 'wght') ?? null;
  const effectiveWeight = resolveEffectiveFontWeight(typo);
  const vectorLayers = collectVectorLayers(shotLayers, layer.id);
  const textPath = typo.textPath ?? null;
  const pathTargetMissing = Boolean(textPath && !vectorLayers.some((v) => v.id === textPath.layerId));

  const patch = (next: Partial<TypographyConfig>) => {
    onUpdateLayer('Edit typography', (l) => {
      if (l.typography) Object.assign(l.typography, next);
    });
  };

  const patchTextPath = (next: Partial<TextPathBinding>) => {
    if (!textPath) return;
    patch({ textPath: { ...textPath, ...next } });
  };

  return (
    <div className="space-y-2.5 border-b border-border pb-3">
      {/* Content Textarea */}
      <div className="space-y-1">
        <span className="text-[11px] font-semibold text-foreground">Content</span>
        <textarea
          data-ui="sidebar.content-text"
          rows={2}
          placeholder="Type here…"
          value={typo.text}
          onChange={(e) => patch({ text: e.target.value })}
          className="w-full resize-none rounded-sm border border-transparent bg-secondary/80 p-1.5 text-xs text-foreground outline-none focus:border-ring"
        />
      </div>

      {/* Constraints */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-foreground">Constraints</span>
        <div className="grid grid-cols-2 gap-1.5">
          <Select
            ariaLabel="Horizontal constraint"
            value={layer.constraints?.horizontal ?? 'Left'}
            options={['Left', 'Right', 'Left & right', 'Center', 'Scale']}
            onValueChange={(horizontal) =>
              onUpdateLayer('Horizontal constraint', (l) => {
                l.constraints = {
                  horizontal: horizontal as NonNullable<LayerNode['constraints']>['horizontal'],
                  vertical: l.constraints?.vertical ?? 'Top',
                };
              })
            }
            className="h-6 text-[11px]"
          />
          <Select
            ariaLabel="Vertical constraint"
            value={layer.constraints?.vertical ?? 'Top'}
            options={['Top', 'Bottom', 'Top & bottom', 'Center', 'Scale']}
            onValueChange={(vertical) =>
              onUpdateLayer('Vertical constraint', (l) => {
                l.constraints = {
                  horizontal: l.constraints?.horizontal ?? 'Left',
                  vertical: vertical as NonNullable<LayerNode['constraints']>['vertical'],
                };
              })
            }
            className="h-6 text-[11px]"
          />
        </div>
      </div>

      {/* Typography Header + Type Settings */}
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Typography</span>
        <TypeSettingsDialog
          typography={typo}
          onBeginTx={onBeginTx}
          onEndTx={onEndTx}
          onPatchTypography={patch}
        />
      </div>

      <Select
        dataUi="sidebar.text.font"
        ariaLabel="Font family"
        value={typo.fontFamily}
        options={FONT_FAMILIES}
        onValueChange={(fontFamily) => patch({ fontFamily })}
        className="h-6"
      />

      <div className="grid grid-cols-2 gap-1.5">
        <Select
          ariaLabel="Font weight"
          value={typo.weight}
          options={WEIGHTS}
          onValueChange={(weight) => {
            const numeric = resolveNamedFontWeight(weight);
            patch({
              weight,
              ...(typo.variableAxes?.wght !== undefined
                ? { variableAxes: { ...typo.variableAxes, wght: numeric } }
                : {}),
            });
          }}
          className="h-6"
        />
        <NumberField
          value={typo.fontSize}
          min={6}
          max={400}
          step={1}
          unit="px"
          onScrubStart={() => onBeginTx('Font size')}
          onScrubEnd={onEndTx}
          onChange={(fontSize) => patch({ fontSize })}
        />
      </div>

      {/* Inline Variable Weight control when the active font supports a variable wght axis */}
      {wghtAxis ? (
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[10px] text-muted-foreground">Var weight</span>
          <NumberField
            prefix="W"
            value={effectiveWeight}
            min={wghtAxis.min}
            max={wghtAxis.max}
            step={1}
            ariaLabel="Variable font weight"
            onScrubStart={() => onBeginTx('Variable weight')}
            onScrubEnd={onEndTx}
            onChange={(wght) =>
              patch({
                variableAxes: {
                  ...(typo.variableAxes ?? {}),
                  wght: Math.round(Math.min(wghtAxis.max, Math.max(wghtAxis.min, wght))),
                },
              })
            }
            className="w-24"
          />
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-1.5">
        <NumberField
          prefix="LS"
          value={typo.letterSpacing}
          min={-20}
          max={100}
          step={0.5}
          showKeyframe={showKeyframes}
          onScrubStart={() => onBeginTx('Letter spacing')}
          onScrubEnd={onEndTx}
          onChange={(letterSpacing) => patch({ letterSpacing })}
        />
        <NumberField
          prefix="LH"
          value={typo.lineHeight}
          min={0.5}
          max={4}
          step={0.05}
          showKeyframe={showKeyframes}
          onScrubStart={() => onBeginTx('Line height')}
          onScrubEnd={onEndTx}
          onChange={(lineHeight) => patch({ lineHeight })}
        />
      </div>

      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <div className="grid grid-cols-4 gap-0.5 rounded-md bg-secondary/70 p-0.5">
            {ALIGN_H_ICONS.map((h) => (
              <Tooltip key={h.id}>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={h.label}
                    aria-pressed={typo.alignH === h.id}
                    onClick={() => patch({ alignH: h.id })}
                    className="h-5 w-5 px-0"
                  >
                    <Icon name={h.icon} size={12} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{h.label}</TooltipContent>
              </Tooltip>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-0.5 rounded-md bg-secondary/70 p-0.5">
            {ALIGN_V_ICONS.map((v) => (
              <Tooltip key={v.id}>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={v.label}
                    aria-pressed={typo.alignV === v.id}
                    onClick={() => patch({ alignV: v.id })}
                    className="h-5 w-5 px-0"
                  >
                    <Icon name={v.icon} size={12} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{v.label}</TooltipContent>
              </Tooltip>
            ))}
          </div>
        </div>
        <Select
          ariaLabel="Text resize"
          value={typo.resize}
          options={['Auto', 'Auto height', 'Fixed']}
          onValueChange={(val) => patch({ resize: val as TypographyConfig['resize'] })}
          align="end"
          className="h-6 w-22 text-[11px]"
        />
      </div>

      {/* Text on Path Binding */}
      {vectorLayers.length > 0 || textPath ? (
        <div data-ui="sidebar.text.path" className="space-y-1.5 border-t border-border/60 pt-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-muted-foreground">Text on path</span>
            {textPath ? (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => patch({ textPath: null })}
                className="h-5 px-1.5 text-[10px]"
              >
                Detach
              </Button>
            ) : null}
          </div>

          <Select
            ariaLabel="Text path layer"
            value={textPath?.layerId ?? '__none__'}
            options={[
              { value: '__none__', label: 'None' },
              ...vectorLayers.map((v) => ({ value: v.id, label: v.name })),
              ...(pathTargetMissing && textPath
                ? [{ value: textPath.layerId, label: 'Missing path (deleted)' }]
                : []),
            ]}
            onValueChange={(val) => {
              if (val === '__none__') {
                patch({ textPath: null });
              } else {
                patch({
                  textPath: {
                    layerId: val,
                    startOffset: textPath?.startOffset ?? 0,
                    side: textPath?.side ?? 'left-to-right',
                    align: textPath?.align ?? 'start',
                    baselineOffset: textPath?.baselineOffset ?? 0,
                  },
                });
              }
            }}
            className="h-6"
          />

          {pathTargetMissing ? (
            <div className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-300">
              Bound vector path was deleted. Pick another path or detach.
            </div>
          ) : textPath ? (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <NumberField
                  prefix="Off"
                  unit="%"
                  value={Math.round(textPath.startOffset * 100)}
                  min={-100}
                  max={100}
                  step={1}
                  ariaLabel="Path start offset"
                  onScrubStart={() => onBeginTx('Path start offset')}
                  onScrubEnd={onEndTx}
                  onChange={(pct) => patchTextPath({ startOffset: pct / 100 })}
                />
                <NumberField
                  prefix="Base"
                  unit="px"
                  value={Math.round(textPath.baselineOffset ?? 0)}
                  min={-200}
                  max={200}
                  step={1}
                  ariaLabel="Path baseline offset"
                  onScrubStart={() => onBeginTx('Path baseline offset')}
                  onScrubEnd={onEndTx}
                  onChange={(baselineOffset) => patchTextPath({ baselineOffset })}
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <Select
                  ariaLabel="Path text alignment"
                  value={textPath.align}
                  options={[
                    { value: 'start', label: 'Start' },
                    { value: 'center', label: 'Center' },
                    { value: 'end', label: 'End' },
                  ]}
                  onValueChange={(val) => patchTextPath({ align: val as TextPathBinding['align'] })}
                  className="h-6"
                />
                <Select
                  ariaLabel="Path text direction"
                  value={textPath.side}
                  options={[
                    { value: 'left-to-right', label: 'L → R' },
                    { value: 'right-to-left', label: 'R → L' },
                  ]}
                  onValueChange={(val) => patchTextPath({ side: val as TextPathBinding['side'] })}
                  className="h-6"
                />
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
