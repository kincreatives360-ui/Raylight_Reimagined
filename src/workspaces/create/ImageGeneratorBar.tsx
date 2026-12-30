import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  ALL_ASPECT_SHAPES,
  useCreateStudioStore,
  type AspectShape,
  type GenerationItem,
} from '@/stores/create-studio-store';

export interface ImageGeneratorBarProps {
  onGenerated?: (item: GenerationItem) => void;
}

/**
 * Create Workspace Image Generator composer (Stage S11 F-085):
 * `Image refs`, `Describe your image...`, `Model: Standard | Pro`, 9 Aspect Ratios, `20 credits`, `Generate image`.
 */
export function ImageGeneratorBar({ onGenerated }: ImageGeneratorBarProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [prompt, setPrompt] = useState('');
  const [model, setModel] = useState<'Standard' | 'Pro'>('Standard');
  const [shape, setShape] = useState<AspectShape>('16:9');
  const [refFiles, setRefFiles] = useState<string[]>([]);
  const createImageGeneration = useCreateStudioStore((s) => s.createImageGeneration);

  const handleGenerate = () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      toast.info('Describe your image first');
      return;
    }
    const item = createImageGeneration({
      prompt: trimmed,
      model,
      shape,
      refsCount: refFiles.length,
    });
    setPrompt('');
    toast.success(`Generated ${model} ${shape} image (20 credits)`);
    onGenerated?.(item);
  };

  return (
    <div
      data-ui="generate.image.bar"
      className="space-y-2.5 rounded-xl border border-border bg-card p-3 shadow-lg"
    >
      <div className="flex items-start gap-2">
        <Button
          data-ui="generate.image.refs"
          size="sm"
          variant="secondary"
          onClick={() => fileRef.current?.click()}
          className="shrink-0"
        >
          <Icon name="image" size={13} />
          <span>Image refs{refFiles.length > 0 ? ` (${refFiles.length})` : ''}</span>
        </Button>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/*"
          onChange={(e) => {
            const names = Array.from(e.target.files ?? []).map((f) => f.name);
            if (names.length > 0) setRefFiles((prev) => [...prev, ...names].slice(0, 4));
            e.target.value = '';
          }}
          className="hidden"
        />

        <textarea
          data-ui="generate.image.prompt"
          rows={2}
          placeholder="Describe your image..."
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              handleGenerate();
            }
          }}
          className="min-w-0 flex-1 resize-none rounded-md border border-transparent bg-secondary/70 px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
        />
      </div>

      {refFiles.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1">
          {refFiles.map((name, i) => (
            <Badge key={`${name}-${i}`} variant="muted" className="gap-1">
              <span>{name}</span>
              <button
                type="button"
                onClick={() => setRefFiles((prev) => prev.filter((_, idx) => idx !== i))}
                className="cursor-pointer hover:text-foreground"
              >
                ×
              </button>
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md bg-secondary/70 p-0.5">
            {(['Standard', 'Pro'] as const).map((m) => (
              <Button
                key={m}
                data-ui={`generate.image.model.${m.toLowerCase()}`}
                size="xs"
                variant={model === m ? 'primary' : 'ghost'}
                onClick={() => setModel(m)}
              >
                {m}
              </Button>
            ))}
          </div>

          <select
            data-ui="generate.image.shape"
            aria-label="Image shape"
            value={shape}
            onChange={(e) => setShape(e.target.value as AspectShape)}
            className="h-6 rounded-sm bg-secondary px-2 text-xs text-foreground outline-none"
          >
            {ALL_ASPECT_SHAPES.map((s) => (
              <option key={s} value={s}>
                Shape: {s}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="h-6 font-mono text-[11px]">
            20 credits
          </Badge>
          <Button data-ui="generate.image.submit" size="sm" variant="primary" onClick={handleGenerate}>
            Generate image
          </Button>
        </div>
      </div>
    </div>
  );
}
