import { useEffect, useRef } from 'react';
import { ProjectMenu } from '@/components/sidebar/ProjectMenu';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import {
  dawAudioEngine,
  dbToLinear,
  secondsToBarBeatTick,
  type SnapDivision,
} from '@/engine/audio/DawAudioEngine';
import type { CompNode, WorkspaceId } from '@/model/project-document';
import { useDawStore, type DawTool } from '@/stores/daw-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { DawPlaylist } from '@/workspaces/audio/DawPlaylist';
import { FloatingMonitor } from '@/workspaces/audio/FloatingMonitor';
import { MixerDock } from '@/workspaces/audio/MixerDock';
import { SoundBrowser } from '@/workspaces/audio/SoundBrowser';

export interface AudioWorkspaceProps {
  activeComp: CompNode | null;
  onSwitchWorkspace: (ws: WorkspaceId) => void;
  onNavigateProjects: () => void;
  onNewProject: () => void;
  onDuplicateProject: () => void;
  onOpenSettings: () => void;
  onOpenAepImport: () => void;
}

const DAW_TOOLS: ReadonlyArray<{ id: DawTool; label: string }> = [
  { id: 'select', label: 'Select' },
  { id: 'draw', label: 'Draw' },
  { id: 'slice', label: 'Slice' },
  { id: 'delete', label: 'Delete' },
  { id: 'mute', label: 'Mute' },
];

/**
 * Full-screen `Audio (⌥3)` Multi-Track DAW Workspace synchronized to the active Comp (Stage S12 F-091).
 */
export function AudioWorkspace({
  activeComp,
  onSwitchWorkspace,
  onNavigateProjects,
  onNewProject,
  onDuplicateProject,
  onOpenSettings,
  onOpenAepImport,
}: AudioWorkspaceProps) {
  const tool = useDawStore((s) => s.tool);
  const setTool = useDawStore((s) => s.setTool);
  const bpm = useDawStore((s) => s.bpm);
  const setBpm = useDawStore((s) => s.setBpm);
  const snapEnabled = useDawStore((s) => s.snapEnabled);
  const toggleSnap = useDawStore((s) => s.toggleSnap);
  const snapDivision = useDawStore((s) => s.snapDivision);
  const setSnapDivision = useDawStore((s) => s.setSnapDivision);
  const metronomeEnabled = useDawStore((s) => s.metronomeEnabled);
  const toggleMetronome = useDawStore((s) => s.toggleMetronome);
  const adjustLaneHeight = useDawStore((s) => s.adjustLaneHeight);
  const showMonitor = useDawStore((s) => s.showMonitor);
  const setShowMonitor = useDawStore((s) => s.setShowMonitor);

  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const loop = usePlaybackStore((s) => s.loop);
  const togglePlay = usePlaybackStore((s) => s.togglePlay);
  const setLoop = usePlaybackStore((s) => s.setLoop);
  const clockRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const updateClock = (timeSec: number) => {
      if (clockRef.current) clockRef.current.textContent = secondsToBarBeatTick(timeSec, bpm);
    };
    updateClock(usePlaybackStore.getState().currentTime);
    return usePlaybackStore.getState().subscribeTime(updateClock);
  }, [bpm]);

  // Beat-synced metronome + multi-track clip trigger scheduler during DAW playback
  const lastBeatRef = useRef(-1);
  const lastTimeRef = useRef<number | null>(null);
  useEffect(() => {
    if (!isPlaying) {
      dawAudioEngine.stopAllClips();
      lastBeatRef.current = -1;
      lastTimeRef.current = null;
      return;
    }
    const triggerClip = (clip: { url?: string; name: string; durationSec: number; offsetSec?: number }, trackGain: number) => {
      if (clip.url) {
        const offsetSec = clip.offsetSec ?? 0;
        const played = dawAudioEngine.playBuffer(clip.url, trackGain, offsetSec, clip.durationSec);
        if (!played) {
          void dawAudioEngine.decodeAudioUrl(clip.url).then((buf) => {
            if (buf) dawAudioEngine.playBuffer(clip.url!, trackGain, offsetSec, clip.durationSec);
            else dawAudioEngine.auditionSfx(clip.name, trackGain);
          });
        }
      } else {
        dawAudioEngine.auditionSfx(clip.name, trackGain);
      }
    };
    const initialTime = usePlaybackStore.getState().currentTime;
    lastTimeRef.current = initialTime;
    const initialState = useDawStore.getState();
    const hasSoloAtStart = initialState.tracks.some((track) => track.solo);
    for (const track of initialState.tracks) {
      if (track.muted || (hasSoloAtStart && !track.solo)) continue;
      const trackGain = dbToLinear(track.volumeDb);
      if (trackGain <= 0) continue;
      for (const clip of track.clips) {
        if (!clip.muted && Math.abs(clip.startSec - initialTime) < 0.001) triggerClip(clip, trackGain);
      }
    }
    return usePlaybackStore.getState().subscribeTime((t) => {
      if (metronomeEnabled) {
        const beatIndex = Math.floor((t * bpm) / 60);
        if (beatIndex !== lastBeatRef.current) {
          lastBeatRef.current = beatIndex;
          dawAudioEngine.playMetronomeTick(beatIndex % 4 === 0);
        }
      }

      const prevT = lastTimeRef.current;
      lastTimeRef.current = t;
      const playback = usePlaybackStore.getState();
      const wrapped = prevT !== null && playback.loop && prevT > playback.duration - 0.1 && t < Math.min(0.1, playback.duration * 0.1);
      if (prevT === null) return;

      const { tracks } = useDawStore.getState();
      const anySolo = tracks.some((tr) => tr.solo);
      for (const tr of tracks) {
        if (tr.muted || (anySolo && !tr.solo)) continue;
        const trackGain = dbToLinear(tr.volumeDb);
        if (trackGain <= 0) continue;
        for (const clip of tr.clips) {
          if (clip.muted) continue;
          if ((wrapped && clip.startSec <= t) || (!wrapped && clip.startSec > prevT && clip.startSec <= t)) triggerClip(clip, trackGain);
        }
      }
    });
  }, [metronomeEnabled, isPlaying, bpm]);

  // DAW keyboard shortcuts (Space play/pause, Esc back to select tool)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (e.repeat || target?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'Escape') {
        setTool('select');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, setTool]);

  return (
    <div
      data-ui="workspace.overlay.audio"
      className="fixed inset-0 z-40 flex h-svh w-screen overflow-hidden bg-background text-foreground"
    >
      {/* Left Sound Browser Sidebar (248px) */}
      <aside className="flex w-[248px] shrink-0 flex-col border-r border-border bg-sidebar">
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-2.5">
          <ProjectMenu
            workspace="audio"
            isVertical9x16={Boolean(activeComp && activeComp.height > activeComp.width)}
            onSwitchWorkspace={onSwitchWorkspace}
            onNavigateProjects={onNavigateProjects}
            onNewProject={onNewProject}
            onDuplicateProject={onDuplicateProject}
            onOpenSettings={onOpenSettings}
            onOpenAepImport={onOpenAepImport}
          />
          <Button
            size="xs"
            variant="ghost"
            onClick={() => onSwitchWorkspace('canvas')}
            className="text-[10px] text-muted-foreground"
          >
            ⌥1
          </Button>
        </div>
        <SoundBrowser />
      </aside>

      {/* Center DAW Workspace: Top Toolbar + Playlist + Floating Monitor + Bottom Mixer */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top DAW Toolbar & Transport */}
        <header
          data-ui="audio.toolbar"
          className="flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border bg-sidebar px-3 text-xs"
        >
          {/* 5 DAW Tools */}
          <div className="flex items-center gap-0.5 rounded-md bg-secondary/70 p-0.5">
            {DAW_TOOLS.map((t) => (
              <Button
                key={t.id}
                data-ui={`audio.tool.${t.id}`}
                size="xs"
                variant={tool === t.id ? 'primary' : 'ghost'}
                onClick={() => setTool(t.id)}
                className="h-6 px-2 text-[11px]"
              >
                {t.label}
              </Button>
            ))}
          </div>

          {/* Transport: Play, bar:beat:tick, Loop, BPM, Snap, Metronome */}
          <div className="flex items-center gap-2">
            <Button
              data-ui="audio.transport.play"
              size="icon-sm"
              variant={isPlaying ? 'primary' : 'secondary'}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              onClick={togglePlay}
            >
              <Icon name={isPlaying ? 'pause' : 'play'} size={13} />
            </Button>

            <span
              ref={clockRef}
              data-ui="audio.transport.timecode"
              className="w-14 text-center font-mono text-xs font-semibold text-primary"
            >
              {secondsToBarBeatTick(usePlaybackStore.getState().currentTime, bpm)}
            </span>

            <Button
              size="xs"
              variant={loop ? 'primary' : 'secondary'}
              onClick={() => setLoop(!loop)}
            >
              Loop
            </Button>

            <NumberField
              unit="bpm"
              value={bpm}
              min={40}
              max={240}
              onChange={setBpm}
              ariaLabel="Project BPM"
              className="w-20"
            />

            <Button
              data-ui="audio.snap.toggle"
              size="xs"
              variant={snapEnabled ? 'primary' : 'secondary'}
              onClick={toggleSnap}
            >
              Snap
            </Button>

            <Select
              dataUi="audio.snap.division"
              ariaLabel="Snap grid division"
              value={snapDivision}
              options={['Bar', '1/1', '1/2', '1/4']}
              onValueChange={(val) => setSnapDivision(val as SnapDivision)}
              className="h-6 w-20 text-[11px]"
            />

            <Button
              data-ui="audio.metronome"
              size="xs"
              variant={metronomeEnabled ? 'primary' : 'secondary'}
              onClick={toggleMetronome}
            >
              Metronome
            </Button>
          </div>

          {/* Lane Height & Monitor Toggle */}
          <div className="flex items-center gap-1">
            <Button
              size="xs"
              variant="ghost"
              aria-label="Shorter lanes"
              onClick={() => adjustLaneHeight(-8)}
            >
              −
            </Button>
            <Button
              size="xs"
              variant="ghost"
              aria-label="Taller lanes"
              onClick={() => adjustLaneHeight(8)}
            >
              +
            </Button>
            <Button
              size="xs"
              variant={showMonitor ? 'primary' : 'secondary'}
              onClick={() => setShowMonitor(!showMonitor)}
            >
              Monitor
            </Button>
          </div>
        </header>

        {/* Playlist + Floating Monitor */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <DawPlaylist comp={activeComp} />
          <FloatingMonitor comp={activeComp} />
        </div>

        {/* Bottom Mixer + Audio Effect Chain */}
        <MixerDock />
      </div>
    </div>
  );
}
