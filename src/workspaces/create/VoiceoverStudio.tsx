import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { Slider } from '@/components/ui/Slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import {
  VOICEOVER_DEFAULTS,
  VOICEOVER_VOICES,
  useCreateStudioStore,
  type GenerationItem,
} from '@/stores/create-studio-store';

export const MAX_VOICEOVER_CHARS = 5000;

export interface VoiceoverStudioProps {
  onInsertIntoCanvas: (item: GenerationItem) => void;
}

/**
 * Create Workspace -> Audio -> Voiceover Studio (Stage S11 F-088):
 * `0 / 5,000 characters`, `Generate speech`, `Settings | History`,
 * `Voice`, `Model: Eleven v4`, `Stability`, `Similarity`, `MP3 44.1 kHz (128kbps)`, `Reset values`.
 */
export function VoiceoverStudio({ onInsertIntoCanvas }: VoiceoverStudioProps) {
  const [text, setText] = useState('');
  const [voice, setVoice] = useState<string>(VOICEOVER_DEFAULTS.voice);
  const [stability, setStability] = useState<number>(VOICEOVER_DEFAULTS.stability);
  const [similarity, setSimilarity] = useState<number>(VOICEOVER_DEFAULTS.similarity);
  const [outputFormat, setOutputFormat] = useState<string>(VOICEOVER_DEFAULTS.outputFormat);

  const generations = useCreateStudioStore((s) => s.generations);
  const searchQuery = useCreateStudioStore((s) => s.searchQuery);
  const createAudioGeneration = useCreateStudioStore((s) => s.createAudioGeneration);

  const q = searchQuery.trim().toLowerCase();
  const history = generations.filter(
    (g) => g.kind === 'voiceover' && (!q || g.prompt.toLowerCase().includes(q)),
  );

  const resetValues = () => {
    setVoice(VOICEOVER_DEFAULTS.voice);
    setStability(VOICEOVER_DEFAULTS.stability);
    setSimilarity(VOICEOVER_DEFAULTS.similarity);
    setOutputFormat(VOICEOVER_DEFAULTS.outputFormat);
    toast.success('Voiceover settings reset to defaults');
  };

  const handleGenerate = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      toast.info('Enter script text for voiceover');
      return;
    }
    createAudioGeneration({
      kind: 'voiceover',
      prompt: trimmed,
      durationSec: Math.max(2, Math.round(trimmed.length / 16)),
      voice,
      outputFormat,
    });
    toast.success(`Generated Eleven v4 speech (${voice.split('—')[0].trim()})`);
  };

  return (
    <div data-ui="generate.voiceover" className="grid flex-1 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-3">
      {/* Left 2 Columns: Script Editor */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 lg:col-span-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-foreground">Voiceover</span>
          <Badge variant="primary">{VOICEOVER_DEFAULTS.model}</Badge>
        </div>

        <textarea
          data-ui="generate.voiceover.script"
          placeholder="Write your script here… Supports audio tags like [whispers] or [laughs]."
          value={text}
          maxLength={MAX_VOICEOVER_CHARS}
          onChange={(e) => setText(e.target.value.slice(0, MAX_VOICEOVER_CHARS))}
          className="min-h-[220px] flex-1 resize-none rounded-md border border-border bg-background p-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
        />

        <div className="flex items-center justify-between">
          <span
            data-ui="generate.voiceover.char-count"
            className="font-mono text-[11px] text-muted-foreground"
          >
            {text.length.toLocaleString()} / {MAX_VOICEOVER_CHARS.toLocaleString()} characters
          </span>
          <Button
            data-ui="generate.voiceover.submit"
            size="sm"
            variant="primary"
            onClick={handleGenerate}
          >
            Generate speech
          </Button>
        </div>
      </div>

      {/* Right Column: Settings / History Tabs */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card p-3.5 text-xs">
        <Tabs defaultValue="settings" className="flex flex-1 flex-col overflow-hidden">
          <TabsList className="w-full shrink-0">
            <TabsTrigger value="settings" className="flex-1">
              Settings
            </TabsTrigger>
            <TabsTrigger value="history" className="flex-1">
              History ({history.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="settings" className="mt-3 flex flex-1 flex-col justify-between space-y-4">
            <div className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">Voice</label>
                <select
                  aria-label="Voice"
                  value={voice}
                  onChange={(e) => setVoice(e.target.value)}
                  className="h-7 w-full rounded-sm bg-secondary px-2 text-xs text-foreground outline-none"
                >
                  {VOICEOVER_VOICES.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-md border border-border bg-secondary/40 p-2.5">
                <div className="font-semibold text-foreground">{VOICEOVER_DEFAULTS.model}</div>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Most expressive. Reads audio tags like [whispers].
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">Stability</span>
                  <span className="font-mono text-[11px]">{stability}%</span>
                </div>
                <Slider
                  aria-label="Stability"
                  value={[stability]}
                  min={0}
                  max={100}
                  onValueChange={([v]) => setStability(v)}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">Similarity</span>
                  <span className="font-mono text-[11px]">{similarity}%</span>
                </div>
                <Slider
                  aria-label="Similarity"
                  value={[similarity]}
                  min={0}
                  max={100}
                  onValueChange={([v]) => setSimilarity(v)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-muted-foreground">Output Format</label>
                <select
                  aria-label="Output Format"
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value)}
                  className="h-7 w-full rounded-sm bg-secondary px-2 text-xs text-foreground outline-none"
                >
                  <option value="MP3 44.1 kHz (128kbps)">MP3 44.1 kHz (128kbps)</option>
                  <option value="MP3 44.1 kHz (192kbps)">MP3 44.1 kHz (192kbps)</option>
                  <option value="WAV 48 kHz (PCM)">WAV 48 kHz (PCM)</option>
                </select>
              </div>
            </div>

            <Button
              data-ui="generate.voiceover.reset"
              size="xs"
              variant="secondary"
              onClick={resetValues}
              className="w-full"
            >
              Reset values
            </Button>
          </TabsContent>

          <TabsContent value="history" className="mt-3 flex-1 overflow-hidden">
            <ScrollArea className="h-full">
              {history.length === 0 ? (
                <div className="py-10 text-center text-[11px] text-muted-foreground">
                  No voiceovers generated yet.
                </div>
              ) : (
                <div className="space-y-2 pr-2">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="space-y-1.5 rounded-md border border-border bg-secondary/40 p-2"
                    >
                      <p className="line-clamp-2 text-[11px] text-foreground">{item.prompt}</p>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-muted-foreground">
                          {item.metadata.voice?.split('—')[0]}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => new Audio(item.previewUrl).play().catch(() => {})}
                          >
                            <Icon name="play" size={11} />
                          </Button>
                          <Button size="xs" variant="primary" onClick={() => onInsertIntoCanvas(item)}>
                            Insert
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
