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
import { Switch } from '@/components/ui/Switch';
import { parseCubeLut } from '@/engine/postfx/lut-parser';
import { createId } from '@/model/factories';
import type {
  ColorGradeState,
  FilmFinishConfig,
  MaskShapeNode,
  ToneMappingId,
} from '@/stores/video-grade-store';

export interface LutAndFinishSectionProps {
  grade: ColorGradeState;
  onPatch: (patch: Partial<ColorGradeState>) => void;
}

const SHAPE_TYPES: ReadonlyArray<MaskShapeNode['type']> = ['Circle', 'Rectangle', 'Gradient', 'Polygon'];

/**
 * Secondary Grade Mask (Mask edges + By color HSL Keyer + Shapes), `.cube` 3D LUT Loader,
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

  const addShape = (type: MaskShapeNode['type']) => {
    const count = grade.maskShapes.filter((s) => s.type === type).length + 1;
    const nextShape: MaskShapeNode = {
      id: createId('mask'),
      type,
      name: `${type} ${count}`,
      enabled: true,
      invert: false,
      feather: 15,
    };
    onPatch({
      maskEnabled: true,
      maskShapes: [...grade.maskShapes, nextShape],
    });
  };

  const patchFilm = (patch: Partial<FilmFinishConfig>) => {
    onPatch({
      filmEnabled: true,
      filmConfig: { ...grade.filmConfig, ...patch },
    });
  };

  return (
    <div className="space-y-3">
      {/* Mask (HSL Keyer + Mask edges + Shapes) */}
      <div className="space-y-2 border-b border-border pb-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Mask</span>
          <div className="flex items-center gap-1">
            {grade.maskEnabled ? (
              <>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button size="xs" variant="ghost" aria-label="Mask edges" className="h-5 px-1.5 text-[10px]">
                      Edges
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-60 space-y-2 p-3 text-xs">
                    <div className="font-semibold text-foreground">Mask edges</div>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-muted-foreground">Invert</span>
                      <Switch
                        checked={grade.maskInvert}
                        onCheckedChange={(maskInvert) => onPatch({ maskInvert })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <NumberField
                        prefix="From"
                        value={grade.maskClipFrom}
                        min={0}
                        max={100}
                        onChange={(maskClipFrom) => onPatch({ maskClipFrom })}
                      />
                      <NumberField
                        prefix="To"
                        value={grade.maskClipTo}
                        min={0}
                        max={100}
                        onChange={(maskClipTo) => onPatch({ maskClipTo })}
                      />
                      <NumberField
                        prefix="Denoise"
                        value={grade.maskDenoise}
                        min={0}
                        max={100}
                        onChange={(maskDenoise) => onPatch({ maskDenoise })}
                      />
                      <NumberField
                        prefix="Blur"
                        unit="%"
                        value={grade.maskBlur}
                        min={0}
                        max={100}
                        onChange={(maskBlur) => onPatch({ maskBlur })}
                      />
                      <NumberField
                        prefix="Specks"
                        unit="%"
                        value={grade.maskSpecks}
                        min={0}
                        max={100}
                        onChange={(maskSpecks) => onPatch({ maskSpecks })}
                      />
                      <NumberField
                        prefix="Holes"
                        unit="%"
                        value={grade.maskHoles}
                        min={0}
                        max={100}
                        onChange={(maskHoles) => onPatch({ maskHoles })}
                      />
                    </div>
                    <NumberField
                      prefix="Shrink / grow"
                      unit="%"
                      value={grade.maskShrinkGrow}
                      min={-100}
                      max={100}
                      onChange={(maskShrinkGrow) => onPatch({ maskShrinkGrow })}
                    />
                  </PopoverContent>
                </Popover>
              </>
            ) : null}
            <Switch
              checked={grade.maskEnabled}
              onCheckedChange={(maskEnabled) => onPatch({ maskEnabled })}
            />
          </div>
        </div>

        {grade.maskEnabled ? (
          <div className="space-y-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              <Button
                size="xs"
                variant={grade.maskColorEnabled ? 'primary' : 'secondary'}
                onClick={() => onPatch({ maskColorEnabled: !grade.maskColorEnabled })}
                className="h-6 flex-1 text-[11px]"
              >
                Color key
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="xs" variant="secondary" className="h-6 flex-1 text-[11px]">
                    + Shape
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-36">
                  {SHAPE_TYPES.map((st) => (
                    <DropdownMenuItem key={st} onSelect={() => addShape(st)}>
                      {st}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            {grade.maskColorEnabled ? (
              <div className="space-y-1.5 rounded-md border border-border bg-background/50 p-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    By color
                  </span>
                  <button
                    type="button"
                    aria-label="Remove the color selection"
                    onClick={() => onPatch({ maskColorEnabled: false })}
                    className="cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <Icon name="x" size={11} />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <NumberField
                    prefix="Hue"
                    unit="°"
                    value={grade.maskHue}
                    min={0}
                    max={360}
                    onChange={(maskHue) => onPatch({ maskHue })}
                  />
                  <NumberField
                    prefix="Width"
                    unit="°"
                    value={grade.maskHueWidth}
                    min={1}
                    max={180}
                    onChange={(maskHueWidth) => onPatch({ maskHueWidth })}
                  />
                  <NumberField
                    prefix="Sat ≥"
                    value={grade.maskSatFrom}
                    min={0}
                    max={100}
                    onChange={(maskSatFrom) => onPatch({ maskSatFrom })}
                  />
                  <NumberField
                    prefix="Sat ≤"
                    value={grade.maskSatTo}
                    min={0}
                    max={100}
                    onChange={(maskSatTo) => onPatch({ maskSatTo })}
                  />
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <span className="text-[10px] text-muted-foreground">Luma range</span>
                  <Switch
                    checked={grade.maskLumaEnabled}
                    onCheckedChange={(maskLumaEnabled) => onPatch({ maskLumaEnabled })}
                  />
                </div>
                {grade.maskLumaEnabled ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <NumberField
                      prefix="Lum ≥"
                      value={grade.maskLumaFrom}
                      min={0}
                      max={100}
                      onChange={(maskLumaFrom) => onPatch({ maskLumaFrom })}
                    />
                    <NumberField
                      prefix="Lum ≤"
                      value={grade.maskLumaTo}
                      min={0}
                      max={100}
                      onChange={(maskLumaTo) => onPatch({ maskLumaTo })}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            {grade.maskShapes.length > 0 ? (
              <div className="space-y-1">
                {grade.maskShapes.map((shape) => (
                  <div
                    key={shape.id}
                    className="flex h-6 items-center justify-between rounded-sm border border-border bg-background/60 px-2"
                  >
                    <span className={shape.enabled ? 'text-[11px]' : 'text-[11px] opacity-45'}>
                      {shape.name}
                    </span>
                    <div className="flex items-center gap-1">
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button size="xs" variant="ghost" className="h-4 px-1 text-[10px]">
                            Edit
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-52 space-y-2 p-2.5 text-xs">
                          <div className="font-semibold text-foreground">{shape.name}</div>
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-muted-foreground">Invert</span>
                            <Switch
                              checked={shape.invert}
                              onCheckedChange={(invert) =>
                                onPatch({
                                  maskShapes: grade.maskShapes.map((s) =>
                                    s.id === shape.id ? { ...s, invert } : s,
                                  ),
                                })
                              }
                            />
                          </div>
                          <NumberField
                            prefix="Feather"
                            unit="%"
                            value={shape.feather}
                            min={0}
                            max={100}
                            onChange={(feather) =>
                              onPatch({
                                maskShapes: grade.maskShapes.map((s) =>
                                  s.id === shape.id ? { ...s, feather } : s,
                                ),
                              })
                            }
                          />
                        </PopoverContent>
                      </Popover>
                      <button
                        type="button"
                        aria-label={`Toggle ${shape.name}`}
                        onClick={() =>
                          onPatch({
                            maskShapes: grade.maskShapes.map((s) =>
                              s.id === shape.id ? { ...s, enabled: !s.enabled } : s,
                            ),
                          })
                        }
                        className="cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        <Icon name={shape.enabled ? 'eye' : 'eye-off'} size={11} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${shape.name}`}
                        onClick={() =>
                          onPatch({
                            maskShapes: grade.maskShapes.filter((s) => s.id !== shape.id),
                          })
                        }
                        className="cursor-pointer text-muted-foreground hover:text-foreground"
                      >
                        <Icon name="x" size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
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
          <select
            data-ui="footage.grade.tone-mapping"
            aria-label="Tone mapping"
            value={grade.toneMapping}
            onChange={(e) => onPatch({ toneMapping: e.target.value as ToneMappingId })}
            className="h-6 w-full rounded-sm bg-secondary px-1.5 text-xs text-foreground outline-none"
          >
            <option value="Auto">Auto</option>
            <option value="Soft highlights (DRT)">Soft highlights (DRT)</option>
            <option value="Film">Film</option>
            <option value="LUT">LUT</option>
            <option value="Off (for checking)">Off (for checking)</option>
            <option value="ACES">ACES</option>
            <option value="Filmic">Filmic</option>
            <option value="AgX">AgX</option>
            <option value="Linear">Linear</option>
          </select>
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
                    <select
                      value={grade.filmConfig.stock}
                      onChange={(e) => patchFilm({ stock: e.target.value as FilmFinishConfig['stock'] })}
                      className="h-6 w-32 rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none"
                    >
                      <option value="Daylight 250">Daylight 250</option>
                      <option value="Tungsten 500">Tungsten 500</option>
                      <option value="Fine 50">Fine 50</option>
                      <option value="Muted">Muted</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">Print</span>
                    <select
                      value={grade.filmConfig.print}
                      onChange={(e) => patchFilm({ print: e.target.value as FilmFinishConfig['print'] })}
                      className="h-6 w-32 rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none"
                    >
                      <option value="Standard print">Standard print</option>
                      <option value="Premier print">Premier print</option>
                      <option value="Soft print">Soft print</option>
                      <option value="Negative scan">Negative scan</option>
                    </select>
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
