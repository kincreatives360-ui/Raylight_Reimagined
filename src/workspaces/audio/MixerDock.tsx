import { useEffect, useRef, useState } from 'react';
import { ResizeHandle } from '@/components/shell/ResizeHandle';
import { Slider } from '@/components/ui/Slider';
import { dawAudioEngine } from '@/engine/audio/DawAudioEngine';
import { useDawStore } from '@/stores/daw-store';
import { AudioEffectChain } from '@/workspaces/audio/AudioEffectChain';

/**
 * Resizable bottom DAW Mixer (`C` Current & `M · Master` 0.0 dB fader + peak meters + Effect Chain) (Stage S12 F-093).
 */
export function MixerDock() {
  const [height, setHeight] = useState(196);
  const peakBarRef = useRef<HTMLDivElement>(null);

  const masterVolumeDb = useDawStore((s) => s.masterVolumeDb);
  const setMasterVolumeDb = useDawStore((s) => s.setMasterVolumeDb);
  const tracks = useDawStore((s) => s.tracks);
  const selectedTrackId = useDawStore((s) => s.selectedTrackId);
  const selectTrack = useDawStore((s) => s.selectTrack);
  const setTrackVolumeDb = useDawStore((s) => s.setTrackVolumeDb);

  // Imperative peak meter update (0 React re-renders/sec + hard pause when tab hidden)
  useEffect(() => {
    let raf = 0;
    const poll = () => {
      raf = 0;
      if (document.hidden) return;
      if (peakBarRef.current) {
        const pct = Math.min(100, Math.round(dawAudioEngine.getPeakLevel() * 100));
        peakBarRef.current.style.height = `${pct}%`;
      }
      raf = requestAnimationFrame(poll);
    };
    const onVis = () => {
      if (document.hidden) {
        if (raf !== 0) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      } else if (raf === 0) {
        raf = requestAnimationFrame(poll);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    if (!document.hidden) raf = requestAnimationFrame(poll);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      if (raf !== 0) cancelAnimationFrame(raf);
    };
  }, []);

  const currentTrack = tracks.find((t) => t.id === selectedTrackId) ?? tracks[0];

  return (
    <section
      data-ui="audio.mixer"
      aria-label="Audio mixer"
      style={{ height }}
      className="relative flex min-w-0 shrink-0 border-t border-border bg-sidebar text-xs"
    >
      <ResizeHandle
        orientation="horizontal"
        ariaLabel="Resize mixer"
        onResizeDelta={(dy) => setHeight((h) => Math.max(130, Math.min(360, h - dy)))}
        className="absolute left-0 top-0 w-full -translate-y-1/2"
      />

      {/* Channel Strips: C (Current), M (Master), and Per-Track Faders */}
      <div className="flex min-w-0 flex-1 items-stretch gap-2 overflow-x-auto p-2.5">
        {/* C — Current Channel */}
        {currentTrack ? (
          <div className="flex w-20 shrink-0 flex-col items-center justify-between rounded-md border border-primary/50 bg-card p-2">
            <span className="font-semibold text-primary">C</span>
            <span className="truncate text-[10px] text-muted-foreground">{currentTrack.name}</span>
            <div className="w-full py-1">
              <Slider
                aria-label="Current channel volume"
                value={[currentTrack.volumeDb]}
                min={-60}
                max={6}
                step={0.5}
                onValueChange={([v]) => setTrackVolumeDb(currentTrack.id, v)}
              />
            </div>
            <span className="font-mono text-[10px] text-foreground">
              {currentTrack.volumeDb.toFixed(1)} dB
            </span>
          </div>
        ) : null}

        {/* M · Master Channel Strip */}
        <div
          data-ui="audio.mixer.master"
          className="flex w-24 shrink-0 flex-col items-center justify-between rounded-md border border-border bg-card p-2"
        >
          <span className="font-semibold text-foreground">M · Master</span>
          {/* Live Peak Meter */}
          <div className="flex h-12 w-3 items-end overflow-hidden rounded-xs bg-secondary p-0.5">
            <div
              ref={peakBarRef}
              className="w-full rounded-xs bg-primary transition-[height] duration-75"
              style={{ height: '0%' }}
            />
          </div>
          <div className="w-full py-1">
            <Slider
              data-ui="audio.mixer.master-volume"
              aria-label="Master volume"
              value={[masterVolumeDb]}
              min={-60}
              max={6}
              step={0.5}
              onValueChange={([v]) => setMasterVolumeDb(v)}
            />
          </div>
          <span className="font-mono text-[10px] text-foreground">
            {masterVolumeDb.toFixed(1)} dB
          </span>
        </div>

        {/* Track Strips */}
        {tracks.map((track) => (
          <div
            key={track.id}
            onClick={() => selectTrack(track.id)}
            className={`flex w-20 shrink-0 cursor-pointer flex-col items-center justify-between rounded-md border p-2 ${
              track.id === selectedTrackId
                ? 'border-primary bg-card'
                : 'border-border bg-card/60 hover:bg-card'
            }`}
          >
            <span className="w-full truncate text-center text-[11px] font-medium">{track.name}</span>
            <div className="w-full py-1">
              <Slider
                aria-label={`${track.name} volume`}
                value={[track.volumeDb]}
                min={-60}
                max={6}
                step={0.5}
                onValueChange={([v]) => setTrackVolumeDb(track.id, v)}
              />
            </div>
            <span className="font-mono text-[10px] text-muted-foreground">
              {track.volumeDb.toFixed(1)} dB
            </span>
          </div>
        ))}
      </div>

      <AudioEffectChain />
    </section>
  );
}
