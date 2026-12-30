import { Button } from '@/components/ui/Button';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Switch } from '@/components/ui/Switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import type { TypographyConfig } from '@/model/project-document';

export interface TypeSettingsDialogProps {
  typography: TypographyConfig;
  onPatchTypography: (patch: Partial<TypographyConfig>) => void;
}

export function TypeSettingsDialog({
  typography,
  onPatchTypography,
}: TypeSettingsDialogProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="xs" variant="secondary" aria-label="Type settings" className="h-5 px-1.5 text-[10px]">
          Type settings
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-3 p-3 text-xs">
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
              <select
                value={typography.textCase}
                onChange={(e) => onPatchTypography({ textCase: e.target.value as TypographyConfig['textCase'] })}
                className="h-6 w-full rounded-sm bg-secondary px-1.5 text-xs text-foreground outline-none"
              >
                <option value="As typed">As typed</option>
                <option value="Uppercase">Uppercase</option>
                <option value="Lowercase">Lowercase</option>
                <option value="Title case">Title case</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Vertical trim</label>
              <select
                value={typography.verticalTrim}
                onChange={(e) => onPatchTypography({ verticalTrim: e.target.value as TypographyConfig['verticalTrim'] })}
                className="h-6 w-full rounded-sm bg-secondary px-1.5 text-xs text-foreground outline-none"
              >
                <option value="Standard">Standard</option>
                <option value="Cap height to baseline">Cap height to baseline</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">List style</label>
              <select
                value={typography.listStyle}
                onChange={(e) => onPatchTypography({ listStyle: e.target.value as TypographyConfig['listStyle'] })}
                className="h-6 w-full rounded-sm bg-secondary px-1.5 text-xs text-foreground outline-none"
              >
                <option value="None">None</option>
                <option value="Bulleted list">Bulleted list</option>
                <option value="Numbered list">Numbered list</option>
              </select>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-muted-foreground">Paragraph spacing</span>
              <NumberField
                prefix="P"
                unit="px"
                value={typography.paragraphSpacing}
                min={0}
                max={200}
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
              <select
                value={typography.wrapStyle}
                onChange={(e) => onPatchTypography({ wrapStyle: e.target.value as TypographyConfig['wrapStyle'] })}
                className="h-6 w-full rounded-sm bg-secondary px-1.5 text-xs text-foreground outline-none"
              >
                <option value="Auto">Auto</option>
                <option value="Pretty">Pretty</option>
                <option value="Balance">Balance</option>
              </select>
            </div>
          </TabsContent>

          <TabsContent value="details" className="mt-3 py-4 text-center text-[11px] text-muted-foreground">
            This font has no OpenType features to set.
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}
