import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { SFX_SOUND_PACKS } from '@/data/sfx-packs';
import { DawAudioEngine } from '@/engine/audio/DawAudioEngine';

/**
 * `/sounds` Creator Sounds & SFX Library Route (Stage S14 F-102).
 */
export function SoundsRoute() {
  const [query, setQuery] = useState('');
  const engineRef = useRef<DawAudioEngine | null>(null);
  const q = query.trim().toLowerCase();
  const filtered = SFX_SOUND_PACKS.filter((p) => !q || p.name.toLowerCase().includes(q));

  const handlePreview = (packId: string, packName: string) => {
    if (!engineRef.current) engineRef.current = new DawAudioEngine();
    engineRef.current.auditionSfx(packId, 0.8);
    toast.info(`Previewing ${packName}`);
  };

  return (
    <div data-ui="route.sounds" className="flex h-svh w-screen overflow-hidden bg-background text-foreground">
      <DashboardSidebar activeNav="sounds" />
      <main className="flex flex-1 flex-col overflow-y-auto p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold">Sounds</h1>
            <p className="text-xs text-muted-foreground">
              Browse all {SFX_SOUND_PACKS.length} curated motion sound packs ready for Audio DAW (`⌥3`).
            </p>
          </div>
          <Input
            placeholder="Search sound packs..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-7 w-52 text-xs"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((pack) => (
            <div
              key={pack.id}
              className="flex items-center justify-between rounded-lg border border-border bg-card p-3.5 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-foreground">{pack.name}</div>
                <div className="text-[11px] text-muted-foreground">
                  {pack.count} clips · {pack.samples[0]?.name ?? 'SFX Pack'}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Badge variant="muted">{pack.count}</Badge>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => handlePreview(pack.id, pack.name)}
                >
                  Preview
                </Button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
