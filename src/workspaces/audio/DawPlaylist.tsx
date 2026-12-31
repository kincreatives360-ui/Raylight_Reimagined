import { useEffect, useRef, type DragEvent, type MouseEvent, type PointerEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { dawAudioEngine } from '@/engine/audio/DawAudioEngine';
import { SoundWaveform } from '@/engine/audio/SoundWaveform';
import { cn } from '@/lib/cn';
import type { CompNode } from '@/model/project-document';
import { useDawStore, type DawAudioClip } from '@/stores/daw-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface DawPlaylistProps {
  comp: CompNode | null;
}

const PIXELS_PER_BAR = 96;
const TOTAL_BARS = 14;

/**
 * Multi-Track DAW Playlist (`0..14` bar ruler, Video reference track, and droppable waveform lanes)
 * supporting all 5 tools: Select, Draw, Slice, Delete, Mute (Stage S12 F-091).
 */
export function DawPlaylist({ comp }: DawPlaylistProps) {
  const bpm = useDawStore((s) => s.bpm);
  const tool = useDawStore((s) => s.tool);
  const laneHeight = useDawStore((s) => s.laneHeight);
  const tracks = useDawStore((s) => s.tracks);
  const selectedTrackId = useDawStore((s) => s.selectedTrackId);
  const selectTrack = useDawStore((s) => s.selectTrack);
  const addTrack = useDawStore((s) => s.addTrack);
  const toggleTrackMute = useDawStore((s) => s.toggleTrackMute);
  const toggleTrackSolo = useDawStore((s) => s.toggleTrackSolo);
  const addClip = useDawStore((s) => s.addClip);
  const moveClip = useDawStore((s) => s.moveClip);
  const sliceClipAtTime = useDawStore((s) => s.sliceClipAtTime);
  const toggleClipMute = useDawStore((s) => s.toggleClipMute);
  const deleteClip = useDawStore((s) => s.deleteClip);

  const seek = usePlaybackStore((s) => s.seek);

  const secPerBar = (60 / Math.max(20, bpm)) * 4;
  const pxPerSec = PIXELS_PER_BAR / secPerBar;
  const totalWidth = TOTAL_BARS * PIXELS_PER_BAR;

  const dragRef = useRef<{ trackId: string; clipId: string; startX: number; initStartSec: number } | null>(null);
  const playheadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updatePlayhead = (timeSec: number) => {
      if (playheadRef.current) playheadRef.current.style.transform = `translateX(${timeSec * pxPerSec}px)`;
    };
    updatePlayhead(usePlaybackStore.getState().currentTime);
    return usePlaybackStore.getState().subscribeTime(updatePlayhead);
  }, [pxPerSec]);

  const handleRulerSeek = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    seek(x / pxPerSec);
  };

  const handleLaneDrop = (trackId: string) => (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('application/x-raylight-sfx');
    if (!raw) return;
    try {
      const sample = JSON.parse(raw) as { name: string; durationSec?: number; url?: string; assetId?: string };
      const rect = e.currentTarget.getBoundingClientRect();
      const startSec = Math.max(0, (e.clientX - rect.left) / pxPerSec);
      addClip(trackId, {
        name: sample.name,
        startSec,
        durationSec: sample.durationSec ?? 1.5,
        muted: false,
        color: '#3b82f6',
        url: sample.url,
        assetId: sample.assetId,
      });
      dawAudioEngine.auditionSfx(sample.name);
    } catch {
      // Ignore malformed drop payload
    }
  };

  const handleLaneClick = (trackId: string) => (e: MouseEvent<HTMLDivElement>) => {
    selectTrack(trackId);
    if (tool !== 'draw') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const startSec = Math.max(0, (e.clientX - rect.left) / pxPerSec);
    addClip(trackId, {
      name: 'Drawn Cue',
      startSec,
      durationSec: secPerBar / 2,
      muted: false,
      color: '#3b82f6',
    });
  };

  const handleClipPointerDown = (trackId: string, clip: DawAudioClip) => (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    selectTrack(trackId);

    if (tool === 'delete') {
      deleteClip(trackId, clip.id);
      return;
    }
    if (tool === 'mute') {
      toggleClipMute(trackId, clip.id);
      return;
    }
    if (tool === 'slice') {
      const rect = e.currentTarget.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const splitTime = clip.startSec + localX / pxPerSec;
      sliceClipAtTime(trackId, clip.id, splitTime);
      return;
    }
    if (tool === 'select') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { trackId, clipId: clip.id, startX: e.clientX, initStartSec: clip.startSec };
    }
  };

  const handleClipPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    moveClip(dragRef.current.trackId, dragRef.current.clipId, dragRef.current.initStartSec + dx / pxPerSec);
  };

  const handleClipPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  return (
    <div data-ui="audio.playlist" className="flex min-h-0 flex-1 overflow-hidden bg-background">
      {/* Left Track Headers */}
      <div className="w-40 shrink-0 overflow-y-auto border-r border-border bg-sidebar">
        <div className="flex h-6 items-center justify-between border-b border-border px-2 text-[10px] font-semibold text-muted-foreground">
          <span>Tracks</span>
          <Button size="icon-sm" variant="ghost" aria-label="Add audio track" onClick={() => addTrack()} className="size-4">
            <Icon name="plus" size={10} />
          </Button>
        </div>

        {/* Video Reference Header */}
        <div className="flex h-9 items-center gap-1.5 border-b border-border/60 bg-secondary/30 px-2 text-[11px] font-medium text-muted-foreground">
          <Icon name="shot" size={12} className="text-primary" />
          <span className="truncate">Video ({comp?.name ?? 'Comp 1'})</span>
        </div>

        {tracks.map((track) => (
          <div
            key={track.id}
            onClick={() => selectTrack(track.id)}
            style={{ height: laneHeight }}
            className={cn(
              'flex cursor-pointer flex-col justify-center gap-1 border-b border-border/50 px-2 text-xs',
              selectedTrackId === track.id ? 'bg-primary/15 text-foreground' : 'text-foreground/80',
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate font-medium">{track.name}</span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTrackMute(track.id);
                  }}
                  className={cn(
                    'h-4 w-4 rounded-xs text-[9px] font-bold cursor-pointer',
                    track.muted ? 'bg-destructive text-primary-contrast' : 'bg-secondary text-muted-foreground',
                  )}
                >
                  M
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleTrackSolo(track.id);
                  }}
                  className={cn(
                    'h-4 w-4 rounded-xs text-[9px] font-bold cursor-pointer',
                    track.solo ? 'bg-amber-500 text-black' : 'bg-secondary text-muted-foreground',
                  )}
                >
                  S
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Right Scrollable Multi-Track Grid */}
      <div className="relative flex-1 overflow-auto">
        <div style={{ width: totalWidth }} className="relative min-h-full">
          {/* 0..14 Musical Bar Ruler */}
          <div
            data-ui="audio.playlist.ruler"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              handleRulerSeek(e);
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1) handleRulerSeek(e);
            }}
            className="sticky top-0 z-20 flex h-6 cursor-ew-resize border-b border-border bg-sidebar select-none"
          >
            {Array.from({ length: TOTAL_BARS }, (_, bar) => (
              <div
                key={bar}
                style={{ width: PIXELS_PER_BAR }}
                className="shrink-0 border-l border-border/60 pl-1 pt-0.5 font-mono text-[10px] text-muted-foreground"
              >
                {bar}
              </div>
            ))}
          </div>

          {/* Synchronized DAW Playhead */}
          <div
            ref={playheadRef}
            className="pointer-events-none absolute bottom-0 left-0 top-0 z-30 w-px bg-primary"
          />

          {/* Video Reference Lane */}
          <div className="relative h-9 border-b border-border/60 bg-secondary/20">
            {(comp?.shots ?? []).map((shot) => (
              <div
                key={shot.id}
                style={{
                  left: shot.startTime * pxPerSec,
                  width: Math.max(24, shot.duration * pxPerSec - 2),
                }}
                className="absolute top-1 flex h-7 items-center rounded-sm border border-primary/50 bg-primary/15 px-2 text-[10px] font-medium text-foreground/90"
              >
                <span className="truncate">{shot.name}</span>
              </div>
            ))}
          </div>

          {/* Audio Clip Lanes */}
          {tracks.map((track) => (
            <div
              key={track.id}
              data-ui="audio.playlist.lane"
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleLaneDrop(track.id)}
              onClick={handleLaneClick(track.id)}
              style={{
                height: laneHeight,
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px)',
                backgroundSize: `${PIXELS_PER_BAR / 4}px 100%`,
              }}
              className="relative border-b border-border/40"
            >
              {track.clips.map((clip) => {
                const widthPx = Math.max(28, clip.durationSec * pxPerSec);
                return (
                  <div
                    key={clip.id}
                    data-ui="audio.playlist.clip"
                    onPointerDown={handleClipPointerDown(track.id, clip)}
                    onPointerMove={handleClipPointerMove}
                    onPointerUp={handleClipPointerUp}
                    onPointerCancel={handleClipPointerUp}
                    style={{
                      left: clip.startSec * pxPerSec,
                      width: widthPx,
                      height: laneHeight - 8,
                    }}
                    className={cn(
                      'absolute top-1 overflow-hidden rounded-md border border-primary/70 bg-card/90 shadow-sm select-none',
                      tool === 'slice' ? 'cursor-crosshair' : tool === 'delete' ? 'cursor-not-allowed' : 'cursor-grab',
                      (clip.muted || track.muted) && 'opacity-45',
                    )}
                  >
                    <div className="absolute left-1.5 top-0.5 z-10 truncate text-[10px] font-medium text-foreground drop-shadow">
                      {clip.name}{clip.muted ? ' (Muted)' : ''}
                    </div>
                    <SoundWaveform
                      seed={clip.id + clip.name}
                      width={widthPx}
                      height={laneHeight - 8}
                      muted={clip.muted || track.muted}
                      color={clip.color}
                    />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
