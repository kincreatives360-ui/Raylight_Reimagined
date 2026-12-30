import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { useCreateStudioStore, type GenerationItem } from '@/stores/create-studio-store';

export interface AudioGeneratorsProps {
  mode: 'sfx' | 'music';
  compDurationSec: number;
  onInsertIntoCanvas: (item: GenerationItem) => void;
}

function formatMinSec(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

/**
 * Create Workspace Sound Effects (`10 credits`) & Video-Synced Music (`100 credits`)
 * generators with inline waveform preview and history sorting (Stage S11 F-087).
 */
export function AudioGenerators({
  mode,
  compDurationSec,
  onInsertIntoCanvas,
}: AudioGeneratorsProps) {
  const [prompt, setPrompt] = useState('');
  const [videoSync, setVideoSync] = useState(true);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const generations = useCreateStudioStore((s) => s.generations);
  const searchQuery = useCreateStudioStore((s) => s.searchQuery);
  const audioSort = useCreateStudioStore((s) => s.audioSort);
  const setAudioSort = useCreateStudioStore((s) => s.setAudioSort);
  const createAudioGeneration = useCreateStudioStore((s) => s.createAudioGeneration);

  const isMusic = mode === 'music';
  const cost = isMusic ? 100 : 10;
  const targetDuration = isMusic && videoSync ? Math.max(1, Math.round(compDurationSec)) : 4;
  const q = searchQuery.trim().toLowerCase();

  const history = generations
    .filter((g) => g.kind === mode && (!q || g.prompt.toLowerCase().includes(q)))
    .sort((a, b) =>
      audioSort === 'newest'
        ? b.createdAt.localeCompare(a.createdAt)
        : a.createdAt.localeCompare(b.createdAt),
    );

  const handleGenerate = () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      toast.info(isMusic ? 'Describe your music track first' : 'Describe your sound effect first');
      return;
    }
    createAudioGeneration({
      kind: mode,
      prompt: trimmed,
      durationSec: targetDuration,
      videoSynced: isMusic ? videoSync : false,
    });
    setPrompt('');
    toast.success(
      isMusic
        ? `Generated ${formatMinSec(targetDuration)} music track (${cost} credits)`
        : `Generated sound effect (${cost} credits)`,
    );
  };

  const playPreview = (item: GenerationItem) => {
    const audio = new Audio(item.previewUrl);
    setPlayingId(item.id);
    audio.onended = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
  };

  return (
    <div data-ui={`generate.audio.${mode}`} className="flex flex-1 flex-col overflow-hidden p-4">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 overflow-hidden">
        {/* Composer Card */}
        <div className="space-y-3 rounded-xl border border-border bg-card p-3.5 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-foreground">
              {isMusic ? 'Music' : 'Sound effects'}
            </span>
            <Badge variant="outline" className="font-mono text-[11px]">
              {cost} credits
            </Badge>
          </div>

          <textarea
            data-ui={`generate.${mode}.prompt`}
            rows={2}
            placeholder={
              isMusic
                ? 'Describe mood, tempo, instruments, or cinematic energy...'
                : 'Describe a whoosh, UI click, impact, or ambient texture...'
            }
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full resize-none rounded-md border border-transparent bg-secondary/70 px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            {isMusic ? (
              <div className="flex items-center gap-2 text-xs">
                <Switch
                  data-ui="generate.music.video-sync"
                  checked={videoSync}
                  onCheckedChange={setVideoSync}
                />
                <span className="font-medium text-foreground">Video</span>
                <span className="text-[11px] text-muted-foreground">
                  Composes to this project&apos;s video ({formatMinSec(compDurationSec)})
                </span>
              </div>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                Generates studio-ready stereo SFX synced to your project library.
              </span>
            )}

            <Button
              data-ui={`generate.${mode}.submit`}
              size="sm"
              variant="primary"
              onClick={handleGenerate}
            >
              {isMusic ? 'Generate music' : 'Generate sound'}
            </Button>
          </div>
        </div>

        {/* History Header + Sort */}
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-foreground">
            History ({history.length})
          </span>
          <Select
            ariaLabel="Sort audio history"
            value={audioSort}
            options={[
              { value: 'newest', label: 'Newest first' },
              { value: 'oldest', label: 'Oldest first' },
            ]}
            onValueChange={(val) => setAudioSort(val as 'newest' | 'oldest')}
            align="end"
            className="h-6 w-28"
          />
        </div>

        {/* Audio History List with Inline Waveform */}
        <ScrollArea className="flex-1">
          {history.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border py-12 text-center text-xs text-muted-foreground">
              No {isMusic ? 'music tracks' : 'sound effects'} generated yet.
            </div>
          ) : (
            <div className="space-y-2 pr-2">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-lg border border-border bg-card p-2.5 text-xs"
                >
                  <Button
                    size="icon-sm"
                    variant="secondary"
                    aria-label="Play audio preview"
                    onClick={() => playPreview(item)}
                  >
                    <Icon name={playingId === item.id ? 'pause' : 'play'} size={12} />
                  </Button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-foreground">{item.prompt}</span>
                      {item.metadata.videoSynced ? (
                        <Badge variant="primary">Synced {formatMinSec(item.metadata.durationSec ?? 0)}</Badge>
                      ) : null}
                    </div>
                    {/* Procedural SVG Waveform */}
                    <svg viewBox="0 0 240 20" className="h-4 w-full text-primary/70">
                      {Array.from({ length: 48 }, (_, i) => {
                        const h = 4 + ((Math.sin(i * 0.9 + item.id.length) * 0.5 + 0.5) * 14);
                        return (
                          <rect
                            key={i}
                            x={i * 5}
                            y={(20 - h) / 2}
                            width={3}
                            height={h}
                            rx={1}
                            fill="currentColor"
                          />
                        );
                      })}
                    </svg>
                  </div>

                  <Button size="xs" variant="primary" onClick={() => onInsertIntoCanvas(item)}>
                    Insert
                  </Button>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  );
}
