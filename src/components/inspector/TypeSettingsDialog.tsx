import { Button } from '@/components/ui/Button';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import {
  getVariableFontDescriptor,
  resolveEffectiveFontWeight,
  resolveVariableAxis,
} from '@/engine/text/variable-fonts';
import type { TypographyConfig } from '@/model/project-document';

export interface TypeSettingsDialogProps {
  typography: TypographyConfig;
  onBeginTx?: (label: string) => void;
  onEndTx?: (commit: boolean) => void;
  onPatchTypography: (patch: Partial<TypographyConfig>) => void;
}

export function TypeSettingsDialog({
  typography,
  onBeginTx,
  onEndTx,
  onPatchTypography,
}: TypeSettingsDialogProps) {
  const varDesc = getVariableFontDescriptor(typography.fontFamily);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="xs" variant="secondary" aria-label="Type settings" className="h-5 px-1.5 text-[10px]">
          Type settings
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-68 space-y-3 p-3 text-xs">
        <Tabs defaultValue="basics">
          <TabsList className="w-full">
            <TabsTrigger value="basics" className="flex-1">
              Basics
            </TabsTrigger>
            <TabsTrigger value="details" className="flex-1">
              Details
            </TabsTrigger>
          </TabsList>

          <TabsContent value="basics" className="mt-3 space-y-2.5">
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Decoration</label>
              <div className="grid grid-cols-3 gap-1">
                {(['none', 'underline', 'strikethrough'] as const).map((dec) => (
                  <Button
                    key={dec}
                    size="xs"
                    variant={typography.decoration === dec ? 'primary' : 'secondary'}
                    onClick={() => onPatchTypography({ decoration: dec })}
                    className="capitalize"
                  >
                    {dec === 'none' ? 'None' : dec === 'underline' ? 'U' : 'S'}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Case</label>
              <Select
                ariaLabel="Case"
                value={typography.textCase}
                options={['As typed', 'Uppercase', 'Lowercase', 'Title case']}
                onValueChange={(val) => onPatchTypography({ textCase: val as TypographyConfig['textCase'] })}
                className="h-6"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Vertical trim</label>
              <Select
                ariaLabel="Vertical trim"
                value={typography.verticalTrim}
                options={['Standard', 'Cap height to baseline']}
                onValueChange={(val) => onPatchTypography({ verticalTrim: val as TypographyConfig['verticalTrim'] })}
                className="h-6"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">List style</label>
              <Select
                ariaLabel="List style"
                value={typography.listStyle}
                options={['None', 'Bulleted list', 'Numbered list']}
                onValueChange={(val) => onPatchTypography({ listStyle: val as TypographyConfig['listStyle'] })}
                className="h-6"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Paragraph spacing</span>
              <NumberField
                prefix="P"
                unit="px"
                value={typography.paragraphSpacing}
                min={0}
                max={200}
                onScrubStart={() => onBeginTx?.('Paragraph spacing')}
                onScrubEnd={onEndTx}
                onChange={(paragraphSpacing) => onPatchTypography({ paragraphSpacing })}
                className="w-24"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Truncate text</span>
              <Switch
                checked={typography.truncate}
                onCheckedChange={(truncate) => onPatchTypography({ truncate })}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Wrap style</label>
              <Select
                ariaLabel="Wrap style"
                value={typography.wrapStyle}
                options={['Auto', 'Pretty', 'Balance']}
                onValueChange={(val) => onPatchTypography({ wrapStyle: val as TypographyConfig['wrapStyle'] })}
                className="h-6"
              />
            </div>
          </TabsContent>

          <TabsContent value="details" className="mt-3 space-y-3">
            {varDesc ? (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-foreground">Variable axes</span>
                    {typography.variableAxes ? (
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => onPatchTypography({ variableAxes: undefined })}
                        className="h-5 px-1.5 text-[10px]"
                      >
                        Reset
                      </Button>
                    ) : null}
                  </div>
                  {varDesc.axes.map((axis) => {
                    const current =
                      axis.tag === 'wght'
                        ? resolveEffectiveFontWeight(typography)
                        : resolveVariableAxis(typography, axis.tag, axis.defaultValue);
                    const setAxis = (val: number) => {
                      const clamped = Math.min(axis.max, Math.max(axis.min, val));
                      onPatchTypography({
                        variableAxes: {
                          ...(typography.variableAxes ?? {}),
                          [axis.tag]: clamped,
                        },
                      });
                    };
                    return (
                      <div key={axis.tag} data-ui={`sidebar.text.axis.${axis.tag}`} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-muted-foreground">
                            {axis.label} <span className="font-mono text-[10px]">({axis.tag})</span>
                          </span>
                          <NumberField
                            value={current}
                            min={axis.min}
                            max={axis.max}
                            step={axis.step}
                            ariaLabel={`${axis.label} axis`}
                            onScrubStart={() => onBeginTx?.(`Variable axis ${axis.tag}`)}
                            onScrubEnd={onEndTx}
                            onChange={setAxis}
                            className="w-20"
                          />
                        </div>
                        <input
                          type="range"
                          aria-label={`${axis.label} slider`}
                          min={axis.min}
                          max={axis.max}
                          step={axis.step}
                          value={current}
                          onChange={(e) => setAxis(Number(e.target.value))}
                          className="h-1.5 w-full cursor-pointer accent-primary"
                        />
                      </div>
                    );
                  })}
                </div>

                {varDesc.features.length > 0 ? (
                  <div className="space-y-1.5 border-t border-border/70 pt-2">
                    <span className="text-[11px] font-medium text-foreground">OpenType features</span>
                    {varDesc.features.map((feat) => {
                      const checked = typography.openTypeFeatures?.[feat.tag] ?? feat.defaultEnabled;
                      return (
                        <div
                          key={feat.tag}
                          data-ui={`sidebar.text.feature.${feat.tag}`}
                          className="flex items-center justify-between"
                        >
                          <span className="text-[11px] text-muted-foreground">
                            {feat.label} <span className="font-mono text-[10px]">({feat.tag})</span>
                          </span>
                          <Switch
                            checked={checked}
                            onCheckedChange={(enabled) =>
                              onPatchTypography({
                                openTypeFeatures: {
                                  ...(typography.openTypeFeatures ?? {}),
                                  [feat.tag]: enabled,
                                },
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="py-4 text-center text-[11px] text-muted-foreground">
                This font has no variable axes or OpenType features to set.
              </div>
            )}
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}
