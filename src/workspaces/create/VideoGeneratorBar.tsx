import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  ALL_ASPECT_SHAPES,
  VIDEO_LENGTH_OPTIONS,
  useCreateStudioStore,
  type AspectShape,
  type GenerationItem,
} from '@/stores/create-studio-store';

export interface VideoGeneratorBarProps {
  onGenerated?: (item: GenerationItem) => void;
}

/**
 * Create Workspace Video Generator composer (Stage S11 F-086):
 * `Start frame`, `Shape (16:9)`, `Length (3s–15s)`, `Sound (Off/On)`, `140 credits`, `Generate video`.
 */
export function VideoGeneratorBar({ onGenerated }: VideoGeneratorBarProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [prompt, setPrompt] = useState('');
  const [startFrameName, setStartFrameName] = useState<string | null>(null);
  const [shape, setShape] = useState<AspectShape>('16:9');
  const [lengthSec, setLengthSec] = useState<number>(5);
  const [sound, setSound] = useState<boolean>(false);
  const createVideoGeneration = useCreateStudioStore((s) => s.createVideoGeneration);

  const handleGenerate = () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      toast.info('Describe your video first');
      return;
    }
    const item = createVideoGeneration({
      prompt: trimmed,
      shape,
      lengthSec,
      sound,
      hasStartFrame: Boolean(startFrameName),
    });
    setPrompt('');
    toast.success(`Generated ${lengthSec}s ${shape} video (140 credits)`);
    onGenerated?.(item);
  };

  return (
    <div
      data-ui="generate.video.bar"
      className="space-y-2.5 rounded-xl border border-border bg-card p-3 shadow-lg"
    >
      <div className="flex items-start gap-2">
        <Button
          data-ui="generate.video.start-frame"
          size="sm"
          variant="secondary"
          onClick={() => fileRef.current?.click()}
          className="shrink-0"
        >
          <Icon name="image" size={13} />
          <span>{startFrameName ? `Frame: ${startFrameName.slice(0, 14)}` : 'Start frame'}</span>
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setStartFrameName(f.name);
            e.target.value = '';
          }}
          className="hidden"
        />

        <textarea
          data-ui="generate.video.prompt"
          rows={2}
          placeholder="Describe your video motion and camera..."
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

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          <select
            data-ui="generate.video.shape"
            aria-label="Video shape"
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

          <select
            data-ui="generate.video.length"
            aria-label="Video length"
            value={lengthSec}
            onChange={(e) => setLengthSec(Number(e.target.value))}
            className="h-6 rounded-sm bg-secondary px-2 text-xs text-foreground outline-none"
          >
            {VIDEO_LENGTH_OPTIONS.map((sec) => (
              <option key={sec} value={sec}>
                {sec}s
              </option>
            ))}
          </select>

          <Button
            data-ui="generate.video.sound"
            size="xs"
            variant={sound ? 'primary' : 'secondary'}
            aria-pressed={sound}
            onClick={() => setSound((v) => !v)}
          >
            Sound: {sound ? 'On' : 'Off'}
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="h-6 font-mono text-[11px]">
            140 credits
          </Badge>
          <Button data-ui="generate.video.submit" size="sm" variant="primary" onClick={handleGenerate}>
            Generate video
          </Button>
        </div>
      </div>
    </div>
  );
}
