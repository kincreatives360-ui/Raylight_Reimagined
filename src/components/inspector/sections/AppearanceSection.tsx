import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import { ALL_BLEND_MODES } from '@/engine/webgl/BlendModes';
import type { AnimatableProperty, BlendMode, LayerNode } from '@/model/project-document';

export interface AppearanceSectionProps {
  layer: LayerNode;
  showKeyframes: boolean;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
  onAnimateProperty?: (prop: AnimatableProperty) => void;
}

export function AppearanceSection({
  layer,
  showKeyframes,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
  onAnimateProperty,
}: AppearanceSectionProps) {
  const isGroup = layer.type === 'group';
  const isPolygon = layer.type === 'polygon';
  const blendDisabled = Boolean(layer.deviceFrame?.enabled);
  const showRadius =
    !isGroup &&
    layer.type !== 'text' &&
    layer.type !== 'ellipse' &&
    layer.type !== 'line' &&
    layer.type !== 'arrow';
  const showIndividualCorners = showRadius && !isPolygon;
  const hasOpacityAnim = layer.animations.some((a) => a.property === 'opacity');
  const hasRadiusAnim = layer.animations.some((a) => a.property === 'appearance');
  const individual = Boolean(layer.individualCorners);
  const radii = layer.cornerRadii ?? {
    tl: layer.cornerRadius,
    tr: layer.cornerRadius,
    br: layer.cornerRadius,
    bl: layer.cornerRadius,
  };

  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">Appearance</span>
        {!isGroup ? (
          <Select
            dataUi="sidebar.blend-mode.layer"
            ariaLabel="Layer blend mode"
            disabled={blendDisabled}
            value={layer.blendMode}
            options={ALL_BLEND_MODES}
            onValueChange={(val) =>
              onUpdateLayer('Change blend mode', (l) => {
                l.blendMode = val as BlendMode;
              })
            }
            align="end"
            className="h-6 w-28 text-[11px]"
          />
        ) : null}
      </div>

      <div className={showRadius ? 'flex items-center gap-1.5' : ''}>
        <div className={showRadius ? 'grid flex-1 grid-cols-2 gap-1.5' : ''}>
          <NumberField
            prefix="Op"
            unit="%"
            value={layer.opacity}
            min={0}
            max={100}
            showKeyframe={showKeyframes}
            keyframed={hasOpacityAnim}
            onToggleKeyframe={() => onAnimateProperty?.('opacity')}
            onScrubStart={() => onBeginTx('Opacity')}
            onScrubEnd={onEndTx}
            onChange={(opacity) => onUpdateLayer('Change opacity', (l) => { l.opacity = opacity; })}
          />
          {showRadius ? (
            <NumberField
              prefix="R"
              unit="%"
              value={layer.cornerRadius}
              min={0}
              max={100}
              showKeyframe={showKeyframes}
              keyframed={hasRadiusAnim}
              onToggleKeyframe={() => onAnimateProperty?.('appearance')}
              onScrubStart={() => onBeginTx('Corner radius')}
              onScrubEnd={onEndTx}
              onChange={(r) =>
                onUpdateLayer('Corner radius', (l) => {
                  l.cornerRadius = r;
                  l.cornerRadii = { tl: r, tr: r, br: r, bl: r };
                })
              }
            />
          ) : null}
        </div>

        {showIndividualCorners ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon-sm"
                variant={individual ? 'primary' : 'ghost'}
                aria-label="Individual corners"
                aria-pressed={individual}
                onClick={() =>
                  onUpdateLayer('Toggle individual corners', (l) => {
                    l.individualCorners = !l.individualCorners;
                    if (l.individualCorners && !l.cornerRadii) {
                      l.cornerRadii = {
                        tl: l.cornerRadius,
                        tr: l.cornerRadius,
                        br: l.cornerRadius,
                        bl: l.cornerRadius,
                      };
                    }
                  })
                }
                className="h-7 w-7 shrink-0"
              >
                <Icon name="focus-group" size={12} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Individual corners</TooltipContent>
          </Tooltip>
        ) : null}
      </div>

      {showIndividualCorners && individual ? (
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { key: 'tl', label: 'TL' },
              { key: 'tr', label: 'TR' },
              { key: 'bl', label: 'BL' },
              { key: 'br', label: 'BR' },
            ] as const
          ).map((c) => (
            <NumberField
              key={c.key}
              prefix={c.label}
              unit="%"
              value={radii[c.key]}
              min={0}
              max={100}
              onScrubStart={() => onBeginTx(`Corner ${c.label}`)}
              onScrubEnd={onEndTx}
              onChange={(val) =>
                onUpdateLayer(`Corner ${c.label}`, (l) => {
                  const next = {
                    tl: l.cornerRadii?.tl ?? l.cornerRadius,
                    tr: l.cornerRadii?.tr ?? l.cornerRadius,
                    br: l.cornerRadii?.br ?? l.cornerRadius,
                    bl: l.cornerRadii?.bl ?? l.cornerRadius,
                    [c.key]: val,
                  };
                  l.cornerRadii = next;
                  l.cornerRadius = Math.round((next.tl + next.tr + next.br + next.bl) / 4);
                })
              }
            />
          ))}
        </div>
      ) : null}
      {isPolygon ? (
        <NumberField
          prefix="Count"
          value={layer.polygonSides ?? 3}
          min={3}
          max={64}
          step={1}
          onScrubStart={() => onBeginTx('Polygon sides')}
          onScrubEnd={onEndTx}
          onChange={(count) =>
            onUpdateLayer('Polygon sides', (l) => {
              l.polygonSides = Math.max(3, Math.min(64, Math.round(count)));
            })
          }
        />
      ) : null}
    </div>
  );
}
