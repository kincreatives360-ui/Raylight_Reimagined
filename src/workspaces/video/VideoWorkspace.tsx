import { useEffect, useRef, useState } from 'react';
import { ProjectMenu } from '@/components/sidebar/ProjectMenu';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { WebGLCanvas } from '@/engine/webgl/WebGLCanvas';
import { findLayerById, updateLayerById } from '@/lib/layer-tree-ops';
import { createId } from '@/model/factories';
import type { CompNode, WorkspaceId } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { useVideoGradeStore } from '@/stores/video-grade-store';
import { ColorScopes } from '@/workspaces/video/ColorScopes';
import { GradeInspector } from '@/workspaces/video/GradeInspector';
import { GradeTimeline } from '@/workspaces/video/GradeTimeline';

export interface VideoWorkspaceProps {
  activeComp: CompNode | null;
  onSwitchWorkspace: (ws: WorkspaceId) => void;
  onNavigateProjects: () => void;
  onNewProject: () => void;
  onDuplicateProject: () => void;
  onOpenSettings: () => void;
  onOpenAepImport: () => void;
}

/**
 * Full-screen `Video (⌥4)` (`topbar.workspace.footage`) Color Grading & Live Scopes Workspace (Stage S13 F-094).
 */
export function VideoWorkspace({
  activeComp,
  onSwitchWorkspace,
  onNavigateProjects,
  onNewProject,
  onDuplicateProject,
  onOpenSettings,
  onOpenAepImport,
}: VideoWorkspaceProps) {
  const [showSearch, setShowSearch] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedShotId, setSelectedShotId] = useState<string | null>(
    () => activeComp?.shots[0]?.id ?? null,
  );
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [collapsedShots, setCollapsedShots] = useState<Record<string, boolean>>({});
  const viewportHostRef = useRef<HTMLDivElement>(null);
  const preHoldBypassRef = useRef<boolean | null>(null);

  const mutate = useDocumentStore((s) => s.mutate);
  const togglePlay = usePlaybackStore((s) => s.togglePlay);
  const targetScope = useVideoGradeStore((s) => s.targetScope);
  const setTargetScope = useVideoGradeStore((s) => s.setTargetScope);
  const bypassGrade = useVideoGradeStore((s) => s.bypassGrade);
  const setBypassGrade = useVideoGradeStore((s) => s.setBypassGrade);
  const showScopes = useVideoGradeStore((s) => s.showScopes);

  const activeShot =
    activeComp?.shots.find((s) => s.id === selectedShotId) ?? activeComp?.shots[0] ?? null;

  const shotGradeKey = `shot:${activeShot?.id ?? 'default'}`;
  const gradeKey =
    targetScope === 'layer' && selectedLayerId
      ? `layer:${selectedLayerId}`
      : shotGradeKey;

  const shotGrade =
    useVideoGradeStore((s) => s.gradesByKey[shotGradeKey]) ??
    useVideoGradeStore.getState().getGrade(shotGradeKey);

  const grade =
    useVideoGradeStore((s) => s.gradesByKey[gradeKey]) ??
    useVideoGradeStore.getState().getGrade(gradeKey);

  // Momentary hold `\` to bypass color grade instantaneously (restoring prior state on keyup) + Spacebar playback
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (e.repeat || target?.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '\\') {
        e.preventDefault();
        preHoldBypassRef.current = useVideoGradeStore.getState().bypassGrade;
        setBypassGrade(true);
      } else if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === '\\' && preHoldBypassRef.current !== null) {
        setBypassGrade(preHoldBypassRef.current);
        preHoldBypassRef.current = null;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [setBypassGrade, togglePlay]);

  const markShotGraded = (graded: boolean) => {
    if (!activeComp || !activeShot) return;
    if (targetScope === 'layer' && selectedLayerId) {
      const layerGrade = useVideoGradeStore.getState().getGrade(`layer:${selectedLayerId}`);
      mutate(graded ? 'Grade layer' : 'Reset layer grade', (draft) => {
        const shot = draft.canvas.comps
          .find((c) => c.id === activeComp.id)
          ?.shots.find((s) => s.id === activeShot.id);
        if (!shot) return;
        updateLayerById(shot.layers, selectedLayerId, (layer) => {
          const existingIdx = layer.layerEffects.findIndex((fx) => fx.effectId === 'Color grade');
          if (!graded) {
            if (existingIdx !== -1) layer.layerEffects.splice(existingIdx, 1);
            return;
          }
          const params = {
            exposure: layerGrade.exposure,
            contrast: layerGrade.contrast,
            saturation: layerGrade.saturation,
            temp: layerGrade.temp,
            tint: layerGrade.tint,
            look: layerGrade.look,
          };
          if (existingIdx !== -1) {
            layer.layerEffects[existingIdx].visible = true;
            layer.layerEffects[existingIdx].params = params;
          } else {
            layer.layerEffects.push({
              id: createId('lfx'),
              effectId: 'Color grade',
              visible: true,
              params,
            });
          }
        });
      });
      return;
    }

    const latestGrade = useVideoGradeStore.getState().getGrade(`shot:${activeShot.id}`);
    mutate(graded ? 'Mark shot graded' : 'Reset shot grade', (draft) => {
      const shot = draft.canvas.comps
        .find((c) => c.id === activeComp.id)
        ?.shots.find((s) => s.id === activeShot.id);
      if (!shot) return;
      shot.graded = graded;
      // Sync primary exposure/saturation/look back to the Shot's Effects layer Color grade node
      const fxLayer = shot.layers.find((l) => l.type === 'effects');
      const colorGradeFx = fxLayer?.adjustmentEffects?.find((fx) => fx.effectId === 'Color grade');
      if (colorGradeFx) {
        colorGradeFx.params.exposure = latestGrade.exposure;
        colorGradeFx.params.saturation = latestGrade.saturation;
        colorGradeFx.params.look = latestGrade.look;
      }
    });
  };

  const toggleLayerProp = (shotId: string, layerId: string, prop: 'visible' | 'locked') => {
    if (!activeComp) return;
    mutate(prop === 'visible' ? 'Toggle layer visibility' : 'Toggle layer lock', (draft) => {
      const shot = draft.canvas.comps
        .find((c) => c.id === activeComp.id)
        ?.shots.find((s) => s.id === shotId);
      if (!shot) return;
      updateLayerById(shot.layers, layerId, (layer) => {
        layer[prop] = !layer[prop];
      });
    });
  };

  const q = query.trim().toLowerCase();

  return (
    <div
      data-ui="workspace.overlay.footage"
      className="fixed inset-0 z-40 flex h-svh w-screen overflow-hidden bg-background text-foreground"
    >
      {/* Left Sidebar: Layers Tree with Collapse, Lock, Hide/Show & Graded Badges */}
      <aside className="flex w-[224px] shrink-0 flex-col border-r border-border bg-sidebar">
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-2.5">
          <ProjectMenu
            workspace="footage"
            isVertical9x16={Boolean(activeComp && activeComp.height > activeComp.width)}
            onSwitchWorkspace={onSwitchWorkspace}
            onNavigateProjects={onNavigateProjects}
            onNewProject={onNewProject}
            onDuplicateProject={onDuplicateProject}
            onOpenSettings={onOpenSettings}
            onOpenAepImport={onOpenAepImport}
          />
          <Button
            data-ui="footage.browser.search-toggle"
            size="icon-sm"
            variant="ghost"
            aria-label="Search shots and layers"
            onClick={() => setShowSearch((v) => !v)}
          >
            <Icon name="search" size={13} />
          </Button>
        </div>

        {showSearch ? (
          <div className="border-b border-border p-2">
            <Input
              autoFocus
              placeholder="Search shots & layers..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        ) : null}

        <ScrollArea className="flex-1 p-2 text-xs">
          <div className="space-y-1">
            {(activeComp?.shots ?? [])
              .filter(
                (s) =>
                  !q ||
                  s.name.toLowerCase().includes(q) ||
                  s.layers.some((l) => l.name.toLowerCase().includes(q)),
              )
              .map((shot) => {
                const isSelected = shot.id === activeShot?.id;
                const isCollapsed = collapsedShots[shot.id] ?? false;
                return (
                  <div key={shot.id} className="space-y-0.5">
                    <div
                      className={`flex h-7 w-full items-center justify-between rounded-sm px-1.5 text-left ${
                        isSelected
                          ? 'bg-primary/20 text-foreground'
                          : 'text-foreground/85 hover:bg-sidebar-accent'
                      }`}
                    >
                      <button
                        type="button"
                        aria-label={isCollapsed ? `Expand ${shot.name}` : `Collapse ${shot.name}`}
                        onClick={() =>
                          setCollapsedShots((prev) => ({ ...prev, [shot.id]: !isCollapsed }))
                        }
                        className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted-foreground hover:text-foreground"
                      >
                        <Icon
                          name={isCollapsed ? 'chevron-right' : 'chevron-down'}
                          size={11}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedShotId(shot.id);
                          setSelectedLayerId(null);
                          setTargetScope('shot');
                          const pb = usePlaybackStore.getState();
                          if (pb.currentTime < shot.startTime || pb.currentTime >= shot.startTime + shot.duration) {
                            pb.seek(shot.startTime);
                          }
                        }}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 truncate text-left"
                      >
                        <Icon name="shot" size={12} className="shrink-0 text-primary" />
                        <span className="truncate font-medium">{shot.name}</span>
                      </button>
                      {shot.graded ? <Badge variant="primary">Graded</Badge> : null}
                    </div>

                    {!isCollapsed ? (
                      <div className="space-y-0.5 pl-4">
                        {shot.layers
                          .filter(
                            (l) =>
                              l.type !== 'effects' &&
                              (!q || l.name.toLowerCase().includes(q) || shot.name.toLowerCase().includes(q)),
                          )
                          .map((layer) => (
                            <div
                              key={layer.id}
                              className={`group flex h-6 w-full items-center justify-between rounded-sm px-1.5 text-[11px] ${
                                selectedLayerId === layer.id
                                  ? 'bg-accent text-foreground'
                                  : 'text-muted-foreground hover:bg-sidebar-accent'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedShotId(shot.id);
                                  setSelectedLayerId(layer.id);
                                  setTargetScope('layer');
                                  const pb = usePlaybackStore.getState();
                                  if (pb.currentTime < shot.startTime || pb.currentTime >= shot.startTime + shot.duration) {
                                    pb.seek(shot.startTime);
                                  }
                                }}
                                className={`min-w-0 flex-1 cursor-pointer truncate text-left ${
                                  !layer.visible ? 'opacity-45 line-through' : ''
                                }`}
                              >
                                {layer.name}
                              </button>
                              <div className="flex shrink-0 items-center gap-0.5 opacity-70 group-hover:opacity-100">
                                <button
                                  type="button"
                                  aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                                  onClick={() => toggleLayerProp(shot.id, layer.id, 'locked')}
                                  className={`flex size-4 cursor-pointer items-center justify-center rounded-xs hover:bg-background/60 ${
                                    layer.locked ? 'text-primary opacity-100' : ''
                                  }`}
                                >
                                  <Icon name={layer.locked ? 'lock' : 'unlock'} size={10} />
                                </button>
                                <button
                                  type="button"
                                  aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                                  onClick={() => toggleLayerProp(shot.id, layer.id, 'visible')}
                                  className={`flex size-4 cursor-pointer items-center justify-center rounded-xs hover:bg-background/60 ${
                                    !layer.visible ? 'text-primary opacity-100' : ''
                                  }`}
                                >
                                  <Icon name={layer.visible ? 'eye' : 'eye-off'} size={10} />
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
          </div>
        </ScrollArea>

        <div className="border-t border-border p-2.5">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onSwitchWorkspace('canvas')}
            className="w-full justify-between"
          >
            <span>Return to Canvas</span>
            <kbd className="rounded-xs bg-background px-1 font-mono text-[10px] text-muted-foreground">
              ⌥1
            </kbd>
          </Button>
        </div>
      </aside>

      {/* Center: Graded Video Viewport + Shot Timeline + Live Scopes */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <main className="relative flex min-h-0 flex-1 items-center justify-center bg-[#0d0d10] p-4">
          {activeComp ? (
            <div
              ref={viewportHostRef}
              className="relative aspect-video w-full max-w-[780px] overflow-hidden rounded-xs border border-border shadow-2xl"
            >
              <WebGLCanvas
                comp={activeComp}
                interactive={false}
                preserveDrawingBuffer
                gradeOverride={bypassGrade ? null : shotGrade}
                className="h-full w-full"
              />

              {/* Mask preview guide */}
              {!bypassGrade && grade.maskEnabled ? (
                <div className="pointer-events-none absolute inset-8 rounded-full border border-dashed border-primary/70" />
              ) : null}

              <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5">
                <Badge variant={bypassGrade ? 'muted' : 'primary'}>
                  {bypassGrade
                    ? 'Grade Bypassed (\\)'
                    : `Graded · ${grade.toneMapping}${grade.lutEnabled && grade.lutName ? ` · ${grade.lutName}` : ''}`}
                </Badge>
              </div>
            </div>
          ) : null}
        </main>

        <GradeTimeline
          comp={activeComp}
          selectedShotId={activeShot?.id ?? null}
          onSelectShot={(id) => {
            setSelectedShotId(id);
            setSelectedLayerId(null);
            setTargetScope('shot');
          }}
        />

        {showScopes ? (
          <ColorScopes grade={grade} bypass={bypassGrade} viewportHostRef={viewportHostRef} />
        ) : null}
      </div>

      {/* Right: Grade Inspector */}
      <GradeInspector
        gradeKey={gradeKey}
        targetLabel={
          targetScope === 'layer' && selectedLayerId && activeShot
            ? findLayerById(activeShot.layers, selectedLayerId)?.name ?? 'Layer'
            : activeShot?.name ?? 'Shot 1'
        }
        onMarkGraded={markShotGraded}
      />
    </div>
  );
}
