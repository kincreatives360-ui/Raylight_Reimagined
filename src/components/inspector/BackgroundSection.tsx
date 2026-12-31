import { useRef, useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { Select } from '@/components/ui/Select';
import { ALL_BACKGROUND_SHADERS, getBackgroundShader } from '@/engine/shaders/backgrounds';
import {
  CURATED_BACKGROUND_IMAGES,
  getCuratedBackgroundUrl,
  resolveImageBackgroundUrl,
} from '@/engine/shaders/backgrounds/curated-images';
import { cn } from '@/lib/cn';
import { createId } from '@/model/factories';
import type { BackgroundShaderId, CompBackground } from '@/model/project-document';
import { registerHydratedAssetUrl, saveAssetBlobToIDB } from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';

export interface BackgroundSectionProps {
  mode: 'comp' | 'shot';
  background: CompBackground | undefined;
  fallbackHex?: string;
  showKeyframes: boolean;
  showShaderControls?: boolean;
  onChangeBackground: (label: string, next: CompBackground | undefined) => void;
  onBeginTx?: (label: string) => void;
  onEndTx?: (committed: boolean) => void;
}

/**
 * Shared Comp & Shot Background inspector (`Color | Image | Shader`) matching raylight.app:
 * - `Image` mode renders 18 curated presets + `Upload your own`, `Fit` (`Fill`/`Fit`), `Dim %`, `Blur %`, and `Backdrop` color.
 * - `Shot` mode supports enabling (`+`) or disabling (`-`) a per-shot background override.
 */
export function BackgroundSection({
  mode,
  background,
  fallbackHex = '000102',
  showKeyframes,
  showShaderControls = true,
  onChangeBackground,
  onBeginTx,
  onEndTx,
}: BackgroundSectionProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const assets = useDocumentStore((s) => s.document.assets);
  const mutate = useDocumentStore((s) => s.mutate);

  if (mode === 'shot' && !background) {
    return (
      <div className="flex items-center justify-between" data-ui="inspector.shot-background">
        <span className="text-[11px] font-medium text-muted-foreground">Background</span>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label="Enable Background"
          onClick={() =>
            onChangeBackground('Enable shot background', { type: 'color', hex: fallbackHex })
          }
        >
          <Icon name="plus" size={12} />
        </Button>
      </div>
    );
  }

  const effectiveBg: CompBackground = background ?? { type: 'color', hex: fallbackHex };
  const bgHex = effectiveBg.type === 'color' ? effectiveBg.hex : fallbackHex;
  const activeShaderDef =
    effectiveBg.type === 'shader' ? getBackgroundShader(effectiveBg.shaderId) : null;

  const updateImageBg = (
    label: string,
    patch: Partial<Extract<CompBackground, { type: 'image' }>>,
  ) => {
    const base: Extract<CompBackground, { type: 'image' }> =
      effectiveBg.type === 'image'
        ? effectiveBg
        : {
            type: 'image',
            assetId: '',
            presetId: 'bg-1',
            fit: 'cover',
            dim: 0,
            blur: 0,
            backdropHex: '000102',
          };
    onChangeBackground(label, { ...base, ...patch });
  };

  const handleUploadImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const id = createId('asset');
    const url = URL.createObjectURL(file);
    registerHydratedAssetUrl(id, url);

    mutate('Upload background image', (draft) => {
      draft.assets[id] = {
        id,
        name: file.name,
        kind: 'image',
        url,
        createdAt: new Date().toISOString(),
      };
    });
    void saveAssetBlobToIDB(id, file).catch(() => {});

    updateImageBg('Set background image', { assetId: id, presetId: undefined });
    setPickerOpen(false);
    toast.success(`Set background image "${file.name}"`);
  };

  return (
    <div className="space-y-2" data-ui={mode === 'shot' ? 'inspector.shot-background' : 'inspector.comp-background'}>
      {mode === 'shot' ? (
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-muted-foreground">Background</span>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label="Disable Background"
            onClick={() => onChangeBackground('Disable shot background', undefined)}
          >
            <Icon name="minus" size={12} />
          </Button>
        </div>
      ) : null}

      <div className="space-y-1">
        <label className="text-[11px] text-muted-foreground">
          {mode === 'shot' ? 'Type' : 'Background'}
        </label>
        <div className="grid grid-cols-3 gap-0.5 rounded-md bg-secondary/70 p-0.5">
          {(['color', 'image', 'shader'] as const).map((bgType) => (
            <Button
              key={bgType}
              variant="ghost"
              size="xs"
              aria-pressed={effectiveBg.type === bgType}
              onClick={() => {
                if (bgType === 'color') {
                  onChangeBackground('Background color', { type: 'color', hex: bgHex });
                } else if (bgType === 'image') {
                  if (effectiveBg.type !== 'image') {
                    onChangeBackground('Background image', {
                      type: 'image',
                      assetId: '',
                      presetId: 'bg-1',
                      fit: 'cover',
                      dim: 0,
                      blur: 0,
                      backdropHex: '000102',
                    });
                  }
                } else if (effectiveBg.type !== 'shader') {
                  onChangeBackground('Background shader', {
                    type: 'shader',
                    shaderId: 'Silk',
                    params: { speed: 1 },
                  });
                }
              }}
              className="h-5 capitalize text-[11px]"
            >
              {bgType}
            </Button>
          ))}
        </div>
      </div>

      {effectiveBg.type === 'color' ? (
        <ColorRow
          hex={bgHex}
          showKeyframe={showKeyframes}
          onChangeHex={(hex) => onChangeBackground('Background color', { type: 'color', hex })}
        />
      ) : effectiveBg.type === 'image' ? (
        <div className="space-y-2">
          {/* 1. Image Thumbnail Selector + 18-Preset Popover */}
          <div className="space-y-1">
            <label className="text-[11px] text-muted-foreground">Image</label>
            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Change background image"
                  className="group relative aspect-video w-full cursor-pointer overflow-hidden rounded-lg border border-border/60 bg-secondary/40"
                >
                  <img
                    src={resolveImageBackgroundUrl(effectiveBg, assets)}
                    alt=""
                    className="size-full object-cover"
                  />
                  <span
                    className={cn(
                      'pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 text-[11px] font-medium text-white transition-opacity',
                      pickerOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
                    )}
                  >
                    Change
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" side="left" className="w-[264px] p-0">
                <div className="border-b border-border px-3.5 py-2.5 text-[12px] font-medium text-foreground">
                  Background image
                </div>
                <ScrollArea className="max-h-64">
                  <div className="grid grid-cols-3 gap-1.5 p-3">
                    {CURATED_BACKGROUND_IMAGES.map((preset) => {
                      const isSelected =
                        !effectiveBg.assetId && (effectiveBg.presetId ?? 'bg-1') === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.name}
                          aria-label={preset.name}
                          aria-pressed={isSelected}
                          onClick={() => {
                            updateImageBg(`Background ${preset.name}`, {
                              assetId: '',
                              presetId: preset.id,
                            });
                            setPickerOpen(false);
                          }}
                          className={cn(
                            'aspect-video cursor-pointer overflow-hidden rounded-md border border-border/60 transition-shadow',
                            isSelected
                              ? 'ring-2 ring-primary'
                              : 'hover:ring-2 hover:ring-primary/50',
                          )}
                        >
                          <img
                            src={getCuratedBackgroundUrl(preset.id)}
                            alt={preset.name}
                            className="size-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
                <div className="border-t border-border p-2.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-6 w-full justify-center rounded-full text-[11px]"
                  >
                    Upload your own
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadImage}
                    className="hidden"
                  />
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* 2. Fit Combobox (Fill / Fit) */}
          <div className="space-y-1">
            <label className="text-[11px] text-muted-foreground">Fit</label>
            <Select
              ariaLabel="Background image fit"
              value={effectiveBg.fit === 'contain' ? 'Fit' : 'Fill'}
              options={['Fill', 'Fit']}
              onValueChange={(val) =>
                updateImageBg('Background fit', { fit: val === 'Fit' ? 'contain' : 'cover' })
              }
              className="h-6"
            />
          </div>

          {/* 3. Dim % and Blur % Scrub Fields */}
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField
              prefix="Dim"
              unit="%"
              ariaLabel="Background dim"
              value={effectiveBg.dim ?? 0}
              min={0}
              max={100}
              onScrubStart={() => onBeginTx?.('Background dim')}
              onScrubEnd={(committed) => onEndTx?.(committed)}
              onChange={(dim) => updateImageBg('Background dim', { dim })}
            />
            <NumberField
              prefix="Blur"
              unit="%"
              ariaLabel="Background blur"
              value={effectiveBg.blur ?? 0}
              min={0}
              max={100}
              onScrubStart={() => onBeginTx?.('Background blur')}
              onScrubEnd={(committed) => onEndTx?.(committed)}
              onChange={(blur) => updateImageBg('Background blur', { blur })}
            />
          </div>

          {/* 4. Backdrop Color Row */}
          <div className="space-y-1">
            <label className="text-[11px] text-muted-foreground">Backdrop</label>
            <ColorRow
              hex={effectiveBg.backdropHex ?? '000102'}
              onChangeHex={(backdropHex) => updateImageBg('Background backdrop', { backdropHex })}
            />
          </div>
        </div>
      ) : activeShaderDef ? (
        <div className="space-y-2">
          <Select
            ariaLabel="Background shader"
            value={effectiveBg.shaderId}
            options={ALL_BACKGROUND_SHADERS.map((s) => s.id)}
            onValueChange={(val) =>
              onChangeBackground('Change shader', {
                type: 'shader',
                shaderId: val as BackgroundShaderId,
                params: { speed: 1 },
              })
            }
            className="h-6"
          />

          {showShaderControls && activeShaderDef.defaultPalette && activeShaderDef.defaultPalette.length > 0 ? (
            <div className="space-y-1">
              <span className="text-[10px] text-muted-foreground">Palette</span>
              <div className="space-y-1">
                {(effectiveBg.palette?.length
                  ? effectiveBg.palette
                  : activeShaderDef.defaultPalette
                ).map((swatchHex, idx) => (
                  <ColorRow
                    key={idx}
                    hex={swatchHex}
                    onChangeHex={(nextHex) => {
                      const pal = effectiveBg.palette?.length
                        ? [...effectiveBg.palette]
                        : [...(activeShaderDef.defaultPalette ?? [])];
                      pal[idx] = nextHex;
                      onChangeBackground('Shader palette', { ...effectiveBg, palette: pal });
                    }}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {showShaderControls ? (
            <div className="grid grid-cols-2 gap-1">
              {activeShaderDef.params.map((p) => (
                <NumberField
                  key={p.key}
                  prefix={p.label}
                  unit={p.unit}
                  value={Number(effectiveBg.params[p.key] ?? p.defaultValue)}
                  min={p.min}
                  max={p.max}
                  step={p.step ?? 1}
                  onChange={(val) =>
                    onChangeBackground(`Shader ${p.label}`, {
                      ...effectiveBg,
                      params: { ...effectiveBg.params, [p.key]: val },
                    })
                  }
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
