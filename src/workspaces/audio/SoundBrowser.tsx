import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { Select } from '@/components/ui/Select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { SFX_SOUND_PACKS, type SfxPackItem } from '@/data/sfx-packs';
import { dawAudioEngine } from '@/engine/audio/DawAudioEngine';
import { readAudioMetadata } from '@/engine/audio/id3-reader';
import { createId } from '@/model/factories';
import { registerHydratedAssetUrl, saveAssetBlobToIDB } from '@/services/storage-idb';
import { useCreateStudioStore } from '@/stores/create-studio-store';
import { useDawStore } from '@/stores/daw-store';
import { useDocumentStore } from '@/stores/document-store';

/**
 * Audio DAW Left Browser (`Library` with 27 SFX packs + Upload audio, and inline `Generate` tab) (Stage S12 F-090).
 */
export function SoundBrowser() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [expandedPackId, setExpandedPackId] = useState<string | null>('motion-2');
  const [genMode, setGenMode] = useState<'sfx' | 'music' | 'voiceover'>('sfx');
  const [genPrompt, setGenPrompt] = useState('');
  const [genSearch, setGenSearch] = useState('');
  const [genSort, setGenSort] = useState<'newest' | 'oldest'>('newest');

  const selectedTrackId = useDawStore((s) => s.selectedTrackId);
  const addClip = useDawStore((s) => s.addClip);
  const mutate = useDocumentStore((s) => s.mutate);
  const assets = useDocumentStore((s) => s.document.assets);
  const createAudioGeneration = useCreateStudioStore((s) => s.createAudioGeneration);
  const generations = useCreateStudioStore((s) => s.generations);

  const projectAudio = Object.values(assets).filter((a) => a.kind === 'audio');
  const q = search.trim().toLowerCase();
  const filteredPacks = SFX_SOUND_PACKS.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.samples.some((s) => s.name.toLowerCase().includes(q)),
  );

  const handleUploadAudio = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const meta = await readAudioMetadata(file);
      const id = createId('asset');
      const url = URL.createObjectURL(file);
      registerHydratedAssetUrl(id, url);
      void saveAssetBlobToIDB(id, file).catch(() => {});
      const decoded = await dawAudioEngine.decodeAudioFile(url, file);
      mutate(`Upload audio ${meta.title}`, (d) => {
        d.assets[id] = {
          id,
          name: meta.title,
          kind: 'audio',
          url,
          duration: decoded?.duration ?? meta.durationSec ?? 4,
          createdAt: new Date().toISOString(),
        };
      });
    }
    toast.success(`Uploaded ${files.length} audio file(s)`);
  };

  const dropSampleOntoSelectedTrack = (sample: SfxPackItem) => {
    dawAudioEngine.auditionSfx(sample.name);
    addClip(selectedTrackId, {
      name: sample.name,
      startSec: 0,
      durationSec: sample.durationSec,
      muted: false,
      color: '#3b82f6',
    });
    toast.success(`Added "${sample.name}" to playlist`);
  };

  const handleGenerateInline = () => {
    const trimmed = genPrompt.trim();
    if (!trimmed) {
      toast.info('Describe a sound first');
      return;
    }
    const item = createAudioGeneration({ kind: genMode, prompt: trimmed, durationSec: 3 });
    setGenPrompt('');
    addClip(selectedTrackId, {
      name: trimmed.slice(0, 24),
      startSec: 0,
      durationSec: item.metadata.durationSec ?? 3,
      muted: false,
      color: '#a855f7',
      url: item.previewUrl,
    });
    toast.success(`Generated ${genMode.toUpperCase()} & added to playlist`);
  };

  return (
    <div data-ui="audio.browser" className="flex min-h-0 flex-1 flex-col overflow-hidden text-xs">
      <Tabs defaultValue="library" className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="border-b border-border p-2">
          <TabsList className="w-full">
            <TabsTrigger value="library" className="flex-1">
              Library
            </TabsTrigger>
            <TabsTrigger value="generate" className="flex-1">
              Generate
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="library" className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="space-y-1.5 border-b border-border p-2">
            <Input
              data-ui="audio.browser.search"
              placeholder="Search sounds..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Button
              data-ui="audio.browser.upload"
              size="xs"
              variant="secondary"
              onClick={() => fileRef.current?.click()}
              className="w-full"
            >
              <Icon name="plus" size={12} />
              <span>Upload audio</span>
            </Button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="audio/*"
              onChange={(e) => {
                void handleUploadAudio(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>

          <ScrollArea className="flex-1 p-2">
            <div className="space-y-2">
              {projectAudio.length > 0 ? (
                <div className="space-y-1">
                  <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Project ({projectAudio.length})
                  </div>
                  {projectAudio.map((a) => (
                    <div
                      key={a.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-raylight-sfx',
                          JSON.stringify({ name: a.name, durationSec: a.duration ?? 3, url: a.url, assetId: a.id }),
                        );
                      }}
                      className="flex h-7 cursor-grab items-center justify-between rounded-sm bg-secondary/40 px-2 hover:bg-sidebar-accent"
                    >
                      <span className="truncate">{a.name}</span>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        onClick={() =>
                          addClip(selectedTrackId, {
                            name: a.name,
                            startSec: 0,
                            durationSec: a.duration ?? 3,
                            muted: false,
                            color: '#10b981',
                            url: a.url,
                            assetId: a.id,
                          })
                        }
                      >
                        <Icon name="plus" size={11} />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="space-y-0.5">
                <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  SFX Sound Packs ({filteredPacks.length})
                </div>
                {filteredPacks.map((pack) => {
                  const isOpen = expandedPackId === pack.id || Boolean(q);
                  return (
                    <div key={pack.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setExpandedPackId(isOpen && !q ? null : pack.id)}
                        className="flex h-7 w-full cursor-pointer items-center justify-between rounded-sm px-1.5 text-left hover:bg-sidebar-accent"
                      >
                        <span className="flex items-center gap-1 truncate">
                          <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={10} />
                          <span className="truncate font-medium">{pack.name}</span>
                        </span>
                        <Badge variant="muted">{pack.count}</Badge>
                      </button>

                      {isOpen ? (
                        <div className="space-y-0.5 pl-3">
                          {pack.samples.map((sample) => (
                            <div
                              key={sample.id}
                              draggable
                              data-ui="audio.browser.sample"
                              onDragStart={(e) => {
                                e.dataTransfer.setData(
                                  'application/x-raylight-sfx',
                                  JSON.stringify(sample),
                                );
                              }}
                              onClick={() => dawAudioEngine.auditionSfx(sample.name)}
                              onDoubleClick={() => dropSampleOntoSelectedTrack(sample)}
                              className="group flex h-6 cursor-grab items-center justify-between rounded-sm px-1.5 text-[11px] text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <Icon name="play" size={9} className="shrink-0 text-primary" />
                                <span className="truncate">{sample.name}</span>
                              </span>
                              <span className="font-mono text-[9px]">{sample.durationSec}s</span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="generate" className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden p-2.5">
          <div className="grid grid-cols-3 gap-1">
            {([['sfx', 'SFX'], ['music', 'Music'], ['voiceover', 'Voice']] as const).map(([id, label]) => (
              <Button
                key={id}
                size="xs"
                variant={genMode === id ? 'primary' : 'secondary'}
                onClick={() => setGenMode(id)}
              >
                {label}
              </Button>
            ))}
          </div>

          <textarea
            rows={3}
            placeholder="Describe a sound effect, musical cue, or voice line..."
            value={genPrompt}
            onChange={(e) => setGenPrompt(e.target.value)}
            className="w-full resize-none rounded-md border border-border bg-secondary/60 p-2 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
          />

          <div className="flex items-center justify-between">
            <Badge variant="outline" className="font-mono text-[10px]">
              {genMode === 'music' ? '100 credits' : '10 credits'}
            </Badge>
            <Button size="xs" variant="primary" onClick={handleGenerateInline}>
              Generate sound
            </Button>
          </div>

          <div className="flex items-center gap-1 border-t border-border pt-2">
            <Input
              placeholder="Search history..."
              value={genSearch}
              onChange={(e) => setGenSearch(e.target.value)}
              className="flex-1"
            />
            <Select
              ariaLabel="Sort generated audio"
              value={genSort}
              options={[
                { value: 'newest', label: 'Newest' },
                { value: 'oldest', label: 'Oldest' },
              ]}
              onValueChange={(val) => setGenSort(val as 'newest' | 'oldest')}
              align="end"
              className="h-6 w-24 text-[10px]"
            />
          </div>

          <ScrollArea className="flex-1">
            <div className="space-y-1">
              {generations
                .filter((g) => {
                  if (g.kind !== 'sfx' && g.kind !== 'music' && g.kind !== 'voiceover') return false;
                  const gq = genSearch.trim().toLowerCase();
                  return !gq || g.prompt.toLowerCase().includes(gq);
                })
                .sort((a, b) =>
                  genSort === 'newest'
                    ? b.createdAt.localeCompare(a.createdAt)
                    : a.createdAt.localeCompare(b.createdAt),
                )
                .map((g) => (
                  <div
                    key={g.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/x-raylight-sfx',
                        JSON.stringify({ name: g.prompt.slice(0, 24), durationSec: g.metadata.durationSec ?? 3, url: g.previewUrl }),
                      );
                    }}
                    onClick={() => dawAudioEngine.auditionSfx(g.prompt)}
                    className="flex cursor-grab items-center justify-between rounded-sm bg-secondary/40 px-2 py-1 text-[11px] hover:bg-sidebar-accent"
                  >
                    <span className="truncate">{g.prompt}</span>
                    <Badge variant="muted" className="uppercase">
                      {g.kind}
                    </Badge>
                  </div>
                ))}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
}
