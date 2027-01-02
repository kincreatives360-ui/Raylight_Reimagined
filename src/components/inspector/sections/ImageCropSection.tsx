import { useRef, type ChangeEvent, type PointerEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import {
  adaptCropForReplacedImage,
  computeAspectCropRect,
  DEFAULT_IMAGE_CROP,
  normalizeImageCrop,
} from '@/engine/media/image-crop';
import { updateLayerById } from '@/lib/layer-tree-ops';
import { createId } from '@/model/factories';
import type { ImageCropConfig, ImageFitMode, LayerNode, MediaAsset } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';

export interface ImageCropSectionProps {
  layer: LayerNode;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

const FIT_OPTIONS: Array<{ value: ImageFitMode; label: string }> = [
  { value: 'cover', label: 'Cover (Fill)' },
  { value: 'contain', label: 'Contain (Fit)' },
  { value: 'stretch', label: 'Stretch' },
  { value: 'native', label: 'Native (1:1)' },
];

const ASPECT_PRESETS: ReadonlyArray<{ label: string; ratio: number | null }> = [
  { label: 'Free', ratio: null },
  { label: '1:1', ratio: 1 },
  { label: '16:9', ratio: 16 / 9 },
  { label: '4:3', ratio: 4 / 3 },
  { label: '9:16', ratio: 9 / 16 },
];

export function ImageCropSection({
  layer,
  onBeginTx,
  onEndTx,
  onUpdateLayer,
}: ImageCropSectionProps) {
  const assets = useDocumentStore((s) => s.document.assets);
  const mutateDoc = useDocumentStore((s) => s.mutate);
  const previewRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const crop = normalizeImageCrop(layer.imageCrop);
  const currentAsset = layer.assetId ? assets[layer.assetId] : undefined;
  const srcW = currentAsset?.width || layer.transform.width || 1920;
  const srcH = currentAsset?.height || layer.transform.height || 1080;

  const isModified =
    crop.enabled ||
    crop.fit !== 'cover' ||
    Math.abs(crop.focalX - 0.5) > 0.005 ||
    Math.abs(crop.focalY - 0.5) > 0.005;

  const patchCrop = (label: string, next: Partial<ImageCropConfig>) => {
    onUpdateLayer(label, (l) => {
      l.imageCrop = normalizeImageCrop({ ...(l.imageCrop ?? DEFAULT_IMAGE_CROP), ...next });
    });
  };

  const updateFocalFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = previewRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const fx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const fy = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    patchCrop('Move image focal point', {
      focalX: Math.round(fx * 1000) / 1000,
      focalY: Math.round(fy * 1000) / 1000,
    });
  };

  const replaceWithAsset = (nextAsset: MediaAsset) => {
    const adapted = adaptCropForReplacedImage(
      layer.imageCrop,
      srcW,
      srcH,
      nextAsset.width || srcW,
      nextAsset.height || srcH,
    );
    onUpdateLayer('Replace image', (l) => {
      l.assetId = nextAsset.id;
      l.imageCrop = adapted;
    });
    toast.success(`Replaced media with "${nextAsset.name}"`);
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const kind = file.type.startsWith('video/') ? 'video' : 'image';

    const commitNewAsset = (nextW: number, nextH: number) => {
      const assetId = createId('asset');
      const nextAsset: MediaAsset = {
        id: assetId,
        kind,
        name: file.name,
        url,
        width: nextW,
        height: nextH,
        createdAt: new Date().toISOString(),
      };
      const adapted = adaptCropForReplacedImage(layer.imageCrop, srcW, srcH, nextW, nextH);
      mutateDoc('Replace media file', (draft) => {
        draft.assets[assetId] = nextAsset;
        for (const comp of draft.canvas.comps) {
          for (const shot of comp.shots) {
            if (
              updateLayerById(shot.layers, layer.id, (l) => {
                l.assetId = assetId;
                l.imageCrop = adapted;
              })
            ) {
              return;
            }
          }
        }
      });
      toast.success(`Replaced media with "${file.name}"`);
    };

    if (kind === 'image') {
      const img = new Image();
      img.onload = () => commitNewAsset(img.naturalWidth || srcW, img.naturalHeight || srcH);
      img.onerror = () => commitNewAsset(srcW, srcH);
      img.src = url;
    } else {
      commitNewAsset(srcW, srcH);
    }
  };

  const matchingAssets = Object.values(assets).filter(
    (a) => a.kind === (layer.type === 'video' ? 'video' : 'image'),
  );

  return (
    <div data-ui="inspector.image-crop" className="space-y-2 border-b border-border pb-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold text-foreground">
          {layer.type === 'video' ? 'Video fit & crop' : 'Image fit & crop'}
        </span>
        <div className="flex items-center gap-1">
          {isModified ? (
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                onUpdateLayer('Reset image crop', (l) => {
                  l.imageCrop = { ...DEFAULT_IMAGE_CROP };
                })
              }
              className="h-5 px-1.5 text-[10px]"
            >
              Reset
            </Button>
          ) : null}
          <Button
            data-ui="sidebar.image.crop-toggle"
            size="xs"
            variant={crop.enabled ? 'primary' : 'ghost'}
            onClick={() => patchCrop('Toggle image crop', { enabled: !crop.enabled })}
            className="h-5 px-1.5 text-[10px]"
          >
            {crop.enabled ? 'Cropping' : 'Crop'}
          </Button>
        </div>
      </div>

      {/* Fit Mode */}
      <Select
        dataUi="sidebar.image.fit"
        ariaLabel="Image fit mode"
        value={crop.fit}
        options={FIT_OPTIONS}
        onValueChange={(val) => patchCrop('Image fit mode', { fit: val as ImageFitMode })}
        className="h-6"
      />

      {/* Interactive Focal Point & Crop Preview */}
      <div
        ref={previewRef}
        data-ui="sidebar.image.focal-pad"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          onBeginTx('Move image focal point');
          updateFocalFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) updateFocalFromPointer(e);
        }}
        onPointerUp={() => onEndTx(true)}
        onPointerCancel={() => onEndTx(false)}
        className="relative h-20 w-full cursor-crosshair overflow-hidden rounded-sm border border-border bg-secondary/70 select-none"
      >
        {currentAsset?.url && layer.type === 'image' ? (
          <img
            src={currentAsset.url}
            alt=""
            draggable={false}
            className="pointer-events-none h-full w-full object-cover opacity-55"
          />
        ) : null}

        {/* Active Crop Region Overlay */}
        {crop.enabled ? (
          <div
            className="pointer-events-none absolute border border-primary bg-primary/15 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
            style={{
              left: `${crop.x * 100}%`,
              top: `${crop.y * 100}%`,
              width: `${crop.width * 100}%`,
              height: `${crop.height * 100}%`,
            }}
          />
        ) : null}

        {/* Focal Point Marker */}
        <div
          className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary shadow-md"
          style={{ left: `${crop.focalX * 100}%`, top: `${crop.focalY * 100}%` }}
        />
      </div>

      {/* Focal X / Y Numeric Fields */}
      <div className="grid grid-cols-2 gap-1.5">
        <NumberField
          prefix="FX"
          unit="%"
          value={Math.round(crop.focalX * 100)}
          min={0}
          max={100}
          step={1}
          ariaLabel="Focal point X"
          onScrubStart={() => onBeginTx('Focal point X')}
          onScrubEnd={onEndTx}
          onChange={(pct) => patchCrop('Focal point X', { focalX: pct / 100 })}
        />
        <NumberField
          prefix="FY"
          unit="%"
          value={Math.round(crop.focalY * 100)}
          min={0}
          max={100}
          step={1}
          ariaLabel="Focal point Y"
          onScrubStart={() => onBeginTx('Focal point Y')}
          onScrubEnd={onEndTx}
          onChange={(pct) => patchCrop('Focal point Y', { focalY: pct / 100 })}
        />
      </div>

      {/* Non-Destructive Crop Rect Controls */}
      {crop.enabled ? (
        <div className="space-y-1.5 pt-0.5">
          <div className="grid grid-cols-5 gap-1">
            {ASPECT_PRESETS.map((preset) => (
              <Button
                key={preset.label}
                size="xs"
                variant="secondary"
                onClick={() => {
                  if (preset.ratio === null) {
                    patchCrop('Reset crop aspect', { enabled: true, x: 0, y: 0, width: 1, height: 1 });
                  } else {
                    const rect = computeAspectCropRect(srcW, srcH, preset.ratio);
                    patchCrop(`Crop ${preset.label}`, { enabled: true, ...rect });
                  }
                }}
                className="h-5 px-1 text-[10px]"
              >
                {preset.label}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <NumberField
              prefix="X"
              unit="%"
              value={Math.round(crop.x * 100)}
              min={0}
              max={95}
              step={1}
              ariaLabel="Crop X"
              onScrubStart={() => onBeginTx('Crop X')}
              onScrubEnd={onEndTx}
              onChange={(pct) => {
                const nextX = pct / 100;
                patchCrop('Crop X', {
                  enabled: true,
                  x: nextX,
                  width: Math.min(crop.width, 1 - nextX),
                });
              }}
            />
            <NumberField
              prefix="Y"
              unit="%"
              value={Math.round(crop.y * 100)}
              min={0}
              max={95}
              step={1}
              ariaLabel="Crop Y"
              onScrubStart={() => onBeginTx('Crop Y')}
              onScrubEnd={onEndTx}
              onChange={(pct) => {
                const nextY = pct / 100;
                patchCrop('Crop Y', {
                  enabled: true,
                  y: nextY,
                  height: Math.min(crop.height, 1 - nextY),
                });
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <NumberField
              prefix="W"
              unit="%"
              value={Math.round(crop.width * 100)}
              min={5}
              max={100}
              step={1}
              ariaLabel="Crop width"
              onScrubStart={() => onBeginTx('Crop width')}
              onScrubEnd={onEndTx}
              onChange={(pct) => {
                const nextW = pct / 100;
                patchCrop('Crop width', {
                  enabled: true,
                  x: Math.min(crop.x, 1 - nextW),
                  width: nextW,
                });
              }}
            />
            <NumberField
              prefix="H"
              unit="%"
              value={Math.round(crop.height * 100)}
              min={5}
              max={100}
              step={1}
              ariaLabel="Crop height"
              onScrubStart={() => onBeginTx('Crop height')}
              onScrubEnd={onEndTx}
              onChange={(pct) => {
                const nextH = pct / 100;
                patchCrop('Crop height', {
                  enabled: true,
                  y: Math.min(crop.y, 1 - nextH),
                  height: nextH,
                });
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Replace Media Preserving Non-Destructive Crop */}
      <div className="flex items-center gap-1.5 pt-0.5">
        {matchingAssets.length > 1 ? (
          <Select
            ariaLabel="Replace media from project"
            value={layer.assetId ?? ''}
            options={matchingAssets.map((a) => ({ value: a.id, label: a.name }))}
            onValueChange={(id) => {
              const target = assets[id];
              if (target && target.id !== layer.assetId) replaceWithAsset(target);
            }}
            className="h-6 min-w-0 flex-1"
          />
        ) : null}
        <input
          ref={fileInputRef}
          type="file"
          accept={layer.type === 'video' ? 'video/*' : 'image/*'}
          onChange={handleFileUpload}
          className="hidden"
        />
        <Button
          data-ui="sidebar.image.replace"
          size="xs"
          variant="secondary"
          onClick={() => fileInputRef.current?.click()}
          className={matchingAssets.length > 1 ? 'shrink-0' : 'w-full'}
        >
          Replace…
        </Button>
      </div>
    </div>
  );
}
