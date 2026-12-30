import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { NumberField } from '@/components/ui/NumberField';
import { PopoverContent } from '@/components/ui/Popover';
import { hexToRgb, hsvToRgb, normalizeHex, rgbToHex, rgbToHsv } from '@/lib/color-utils';
import { useEyedropperStore } from '@/stores/eyedropper-store';

export interface ColorPickerPopoverProps {
  hex: string; // 6-char uppercase without '#'
  opacity?: number; // 0..100
  onChangeHex: (nextHex: string) => void;
  onChangeOpacity?: (nextOpacity: number) => void;
}

export function ColorPickerPopover({
  hex,
  opacity = 100,
  onChangeHex,
  onChangeOpacity,
}: ColorPickerPopoverProps) {
  const rgb = hexToRgb(hex);
  const hsv = rgbToHsv(rgb);
  const svRef = useRef<HTMLDivElement>(null);
  const [hexDraft, setHexDraft] = useState(hex);

  useEffect(() => {
    setHexDraft(hex);
  }, [hex]);

  const updateSvFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = svRef.current?.getBoundingClientRect();
    if (!rect) return;
    const s = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const v = Math.min(100, Math.max(0, (1 - (e.clientY - rect.top) / rect.height) * 100));
    onChangeHex(rgbToHex(hsvToRgb({ h: hsv.h, s, v })));
  };

  const handleEyedropper = async () => {
    const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } })
      .EyeDropper;
    if (!EyeDropperCtor) {
      useEyedropperStore.getState().startSampling(onChangeHex);
      return;
    }
    try {
      const result = await new EyeDropperCtor().open();
      const norm = normalizeHex(result.sRGBHex);
      if (norm) onChangeHex(norm);
    } catch {
      // User cancelled eyedropper
    }
  };

  const pureHueHex = `#${rgbToHex(hsvToRgb({ h: hsv.h, s: 100, v: 100 }))}`;

  return (
    <PopoverContent className="w-60 space-y-2.5 p-2.5">
      {/* 2D Saturation / Value Canvas */}
      <div
        ref={svRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateSvFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) updateSvFromPointer(e);
        }}
        className="relative h-36 w-full cursor-crosshair overflow-hidden rounded-md border border-border"
        style={{ backgroundColor: pureHueHex }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-white to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent" />
        <div
          className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md"
          style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%`, backgroundColor: `#${hex}` }}
        />
      </div>

      {/* Hue Slider + Eyedropper */}
      <div className="flex items-center gap-2">
        <Button
          size="icon-sm"
          variant="secondary"
          aria-label="Pick color with eyedropper"
          onClick={handleEyedropper}
        >
          <Icon name="eyedropper" size={13} />
        </Button>
        <input
          type="range"
          aria-label="Hue"
          min={0}
          max={360}
          value={Math.round(hsv.h)}
          onChange={(e) => onChangeHex(rgbToHex(hsvToRgb({ h: Number(e.target.value), s: hsv.s, v: hsv.v })))}
          className="h-2.5 w-full cursor-pointer appearance-none rounded-full"
          style={{
            background:
              'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
          }}
        />
      </div>

      {/* Alpha / Opacity Slider */}
      {onChangeOpacity ? (
        <div className="flex items-center gap-2">
          <span className="w-6 shrink-0 text-[10px] font-medium text-muted-foreground">A</span>
          <input
            type="range"
            aria-label="Opacity"
            min={0}
            max={100}
            value={Math.round(opacity)}
            onChange={(e) => onChangeOpacity(Number(e.target.value))}
            className="h-2.5 w-full cursor-pointer appearance-none rounded-full border border-border"
            style={{
              background: `linear-gradient(to right, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0), rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 1))`,
            }}
          />
        </div>
      ) : null}

      {/* Hex + Opacity Row */}
      <div className="grid grid-cols-2 gap-1.5">
        <Input
          aria-label="Hex color"
          value={hexDraft}
          onChange={(e) => {
            const raw = e.target.value.toUpperCase();
            setHexDraft(raw);
            const norm = normalizeHex(raw);
            if (norm) onChangeHex(norm);
          }}
          onBlur={() => {
            const norm = normalizeHex(hexDraft);
            if (norm) {
              onChangeHex(norm);
              setHexDraft(norm);
            } else {
              setHexDraft(hex);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const norm = normalizeHex(hexDraft);
              if (norm) onChangeHex(norm);
            } else if (e.key === 'Escape') {
              setHexDraft(hex);
            }
          }}
          className="font-mono uppercase"
        />
        {onChangeOpacity ? (
          <NumberField
            value={opacity}
            onChange={onChangeOpacity}
            min={0}
            max={100}
            unit="%"
            ariaLabel="Opacity percent"
          />
        ) : null}
      </div>

      {/* RGB Numeric Scrubbers */}
      <div className="grid grid-cols-3 gap-1">
        <NumberField
          prefix="R"
          value={rgb.r}
          min={0}
          max={255}
          onChange={(r) => onChangeHex(rgbToHex({ ...rgb, r }))}
        />
        <NumberField
          prefix="G"
          value={rgb.g}
          min={0}
          max={255}
          onChange={(g) => onChangeHex(rgbToHex({ ...rgb, g }))}
        />
        <NumberField
          prefix="B"
          value={rgb.b}
          min={0}
          max={255}
          onChange={(b) => onChangeHex(rgbToHex({ ...rgb, b }))}
        />
      </div>
    </PopoverContent>
  );
}
