import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { parseCubeLut } from '@/engine/postfx/lut-parser';
import type {
  ColorGradeState,
  FilmFinishConfig,
  ToneMappingId,
} from '@/stores/video-grade-store';

export interface LutAndFinishSectionProps {
  grade: ColorGradeState;
  onPatch: (patch: Partial<ColorGradeState>) => void;
}

/**
 * Secondary Grade Mask (HSL Keyer), `.cube` 3D LUT Loader,
 * and Finish (`Tone mapping` + `Film` / `LUT`) (Stage S13 F-097).
 */
export function LutAndFinishSection({ grade, onPatch }: LutAndFinishSectionProps) {
  const lutInputRef = useRef<HTMLInputElement>(null);
  const [printTimingOpen, setPrintTimingOpen] = useState(false);

  const handleLutFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCubeLut(text, file.name);
      onPatch({
        lutEnabled: true,
        lutName: `${parsed.title} (${parsed.size}³)`,
        parsedLut: parsed,
      });
      toast.success(`Loaded 3D LUT "${parsed.title}" (${parsed.size}×${parsed.size}×${parsed.size})`);
    } catch {
      toast.error('Failed to parse .cube LUT file');
    }
  };

  const patchFilm = (patch: Partial<FilmFinishConfig>) => {
    onPatch({
      filmEnabled: true,
      filmConfig: { ...grade.filmConfig, ...patch },
    });
  };

  return (
    <div className="space-y-3">
      {/* Mask (HSL color key) */}
      <div className="space-y-2 border-b border-border pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Color mask</span>
          <Switch
            checked={grade.maskEnabled && grade.maskColorEnabled}
            onCheckedChange={(enabled) => onPatch({ maskEnabled: enabled, maskColorEnabled: enabled })}
          />
        </div>
        {grade.maskEnabled && grade.maskColorEnabled ? (
          <div className="grid grid-cols-2 gap-1.5 rounded-md border border-border bg-background/50 p-2">
            <NumberField prefix="Hue" unit="°" value={grade.maskHue} min={0} max={360} onChange={(maskHue) => onPatch({ maskHue })} />
            <NumberField prefix="Width" unit="°" value={grade.maskHueWidth} min={1} max={180} onChange={(maskHueWidth) => onPatch({ maskHueWidth })} />
            <NumberField prefix="Sat ≥" value={grade.maskSatFrom} min={0} max={100} onChange={(maskSatFrom) => onPatch({ maskSatFrom, maskSatEnabled: true })} />
            <NumberField prefix="Sat ≤" value={grade.maskSatTo} min={0} max={100} onChange={(maskSatTo) => onPatch({ maskSatTo })} />
            <NumberField prefix="Lum ≥" value={grade.maskLumaFrom} min={0} max={100} onChange={(maskLumaFrom) => onPatch({ maskLumaFrom, maskLumaEnabled: true })} />
            <NumberField prefix="Lum ≤" value={grade.maskLumaTo} min={0} max={100} onChange={(maskLumaTo) => onPatch({ maskLumaTo, maskLumaEnabled: true })} />
            <Button size="xs" variant={grade.maskLumaEnabled ? 'primary' : 'secondary'} className="col-span-2 h-6 text-[10px]" onClick={() => onPatch({ maskLumaEnabled: !grade.maskLumaEnabled })}>Luma range {grade.maskLumaEnabled ? 'on' : 'off'}</Button>
          </div>
        ) : null}
      </div>
      {/* .cube 3D LUT */}
      <div className="space-y-2 border-b border-border pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">LUT (.cube)</span>
          <Switch
            checked={grade.lutEnabled}
            onCheckedChange={(lutEnabled) => onPatch({ lutEnabled })}
          />
        </div>
        {grade.lutEnabled ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <span className="truncate text-[11px] text-muted-foreground">
                {grade.lutName ?? 'None'}
              </span>
              <Button
                data-ui="footage.grade.lut-upload"
                size="xs"
                variant="secondary"
                onClick={() => lutInputRef.current?.click()}
              >
                Upload .cube
              </Button>
              <input
                ref={lutInputRef}
                type="file"
                accept=".cube"
                onChange={(e) => {
                  void handleLutFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>
            <NumberField
              prefix="Mix"
              unit="%"
              value={grade.lutIntensity}
              min={0}
              max={100}
              onChange={(lutIntensity) => onPatch({ lutIntensity })}
            />
          </div>
        ) : null}
      </div>

      {/* Finish (Tone Mapping + Film + LUT) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Finish</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="xs" variant="ghost" aria-label="Add to the finish" className="h-5 px-1.5 text-[10px]">
                + Add
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-36">
              <DropdownMenuItem onSelect={() => onPatch({ filmEnabled: true })}>
                Film
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onPatch({ lutEnabled: true })}>
                LUT
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">Tone mapping</label>
          <Select
            dataUi="footage.grade.tone-mapping"
            ariaLabel="Tone mapping"
            value={grade.toneMapping}
            options={[
              'Auto',
              'Soft highlights (DRT)',
              'Film',
              'LUT',
              'Off (for checking)',
              'ACES',
              'Filmic',
              'AgX',
              'Linear',
            ]}
            onValueChange={(val) => onPatch({ toneMapping: val as ToneMappingId })}
            className="h-6"
          />
        </div>

        {grade.filmEnabled ? (
          <div className="flex items-center justify-between rounded-sm border border-border bg-background/60 px-2 py-1">
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className="cursor-pointer text-[11px] font-medium text-foreground hover:underline">
                  Film · {grade.filmConfig.stock}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 space-y-2.5 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Film</span>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => onPatch({ filmEnabled: false })}
                    className="h-5 px-1.5 text-[10px] text-destructive"
                  >
                    Remove
                  </Button>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">Stock</span>
                    <Select
                      ariaLabel="Film stock"
                      value={grade.filmConfig.stock}
                      options={['Daylight 250', 'Tungsten 500', 'Fine 50', 'Muted']}
                      onValueChange={(val) => patchFilm({ stock: val as FilmFinishConfig['stock'] })}
                      align="end"
                      className="h-6 w-32 text-[11px]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">Print</span>
                    <Select
                      ariaLabel="Film print"
                      value={grade.filmConfig.print}
                      options={['Standard print', 'Premier print', 'Soft print', 'Negative scan']}
                      onValueChange={(val) => patchFilm({ print: val as FilmFinishConfig['print'] })}
                      align="end"
                      className="h-6 w-32 text-[11px]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField
                      prefix="Amt"
                      unit="%"
                      value={grade.filmConfig.amount}
                      min={0}
                      max={100}
                      onChange={(amount) => patchFilm({ amount })}
                    />
                    <NumberField
                      prefix="Halo"
                      unit="%"
                      value={grade.filmConfig.halation}
                      min={0}
                      max={100}
                      onChange={(halation) => patchFilm({ halation })}
                    />
                  </div>
                </div>

                <div className="border-t border-border pt-2">
                  <button
                    type="button"
                    onClick={() => setPrintTimingOpen((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    <span>Print timing</span>
                    <Icon name={printTimingOpen ? 'chevron-down' : 'chevron-right'} size={12} />
                  </button>
                  {printTimingOpen ? (
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                      <NumberField prefix="R" value={grade.filmConfig.red} min={-50} max={50} onChange={(red) => patchFilm({ red })} />
                      <NumberField prefix="G" value={grade.filmConfig.green} min={-50} max={50} onChange={(green) => patchFilm({ green })} />
                      <NumberField prefix="B" value={grade.filmConfig.blue} min={-50} max={50} onChange={(blue) => patchFilm({ blue })} />
                      <NumberField prefix="Den" value={grade.filmConfig.density} min={-50} max={50} onChange={(density) => patchFilm({ density })} />
                      <NumberField prefix="Exp" value={grade.filmConfig.exposure} min={-5} max={5} step={0.1} onChange={(exposure) => patchFilm({ exposure })} />
                      <NumberField prefix="Bleach" unit="%" value={grade.filmConfig.bleach} min={0} max={100} onChange={(bleach) => patchFilm({ bleach })} />
                    </div>
                  ) : null}
                </div>
              </PopoverContent>
            </Popover>
            <button
              type="button"
              aria-label="Remove film"
              onClick={() => onPatch({ filmEnabled: false })}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              <Icon name="x" size={11} />
            </button>
          </div>
        ) : null}

        {grade.finishEffects.length > 0 ? (
          <div className="flex flex-wrap gap-1 pt-1">
            {grade.finishEffects.map((fx) => (
              <Badge key={fx} variant="primary" className="gap-1">
                <span>{fx}</span>
                <button
                  type="button"
                  onClick={() =>
                    onPatch({ finishEffects: grade.finishEffects.filter((item) => item !== fx) })
                  }
                  className="cursor-pointer"
                >
                  ×
                </button>
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
