import { toast } from 'sonner';
import { ProjectMenu } from '@/components/sidebar/ProjectMenu';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import { createLayer } from '@/model/factories';
import type { CompNode, WorkspaceId } from '@/model/project-document';
import { useCreateStudioStore, type GenerationItem } from '@/stores/create-studio-store';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { AudioGenerators } from '@/workspaces/create/AudioGenerators';
import { GenerationGallery } from '@/workspaces/create/GenerationGallery';
import { ImageGeneratorBar } from '@/workspaces/create/ImageGeneratorBar';
import { VideoGeneratorBar } from '@/workspaces/create/VideoGeneratorBar';
import { VoiceoverStudio } from '@/workspaces/create/VoiceoverStudio';

export interface CreateWorkspaceProps {
  activeComp: CompNode | null;
  onSwitchWorkspace: (ws: WorkspaceId) => void;
  onNavigateProjects: () => void;
  onNewProject: () => void;
  onDuplicateProject: () => void;
  onOpenSettings: () => void;
  onOpenAepImport: () => void;
}

/**
 * Full-screen non-destructive `Create (⌥2)` (`?view=generate`) AI Studio overlay (Stage S11 F-084).
 * Keeps the Canvas WebGL shell mounted underneath for zero-latency switching back to `Canvas (⌥1)`.
 */
export function CreateWorkspace({
  activeComp,
  onSwitchWorkspace,
  onNavigateProjects,
  onNewProject,
  onDuplicateProject,
  onOpenSettings,
  onOpenAepImport,
}: CreateWorkspaceProps) {
  const navSection = useCreateStudioStore((s) => s.navSection);
  const setNavSection = useCreateStudioStore((s) => s.setNavSection);
  const visualMode = useCreateStudioStore((s) => s.visualMode);
  const setVisualMode = useCreateStudioStore((s) => s.setVisualMode);
  const searchQuery = useCreateStudioStore((s) => s.searchQuery);
  const setSearchQuery = useCreateStudioStore((s) => s.setSearchQuery);
  const typeFilter = useCreateStudioStore((s) => s.typeFilter);
  const setTypeFilter = useCreateStudioStore((s) => s.setTypeFilter);
  const creditsRemaining = useCreateStudioStore((s) => s.creditsRemaining);

  const mutate = useDocumentStore((s) => s.mutate);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);

  const compDurationSec = activeComp
    ? activeComp.shots.reduce((sum, s) => sum + s.duration, 0)
    : 19;

  const registerAssetInProject = (item: GenerationItem): string => {
    const existing = useDocumentStore.getState().document.assets[item.id];
    if (existing) return existing.id;
    const assetKind = item.kind === 'image' ? 'image' : item.kind === 'video' ? 'video' : 'audio';
    const label = item.prompt.slice(0, 28) || `Generated ${item.kind}`;
    mutate(`Add generated ${item.kind} to assets`, (draft) => {
      draft.assets[item.id] = {
        id: item.id,
        name: label,
        kind: assetKind,
        url: item.previewUrl,
        duration: item.metadata.durationSec,
        createdAt: item.createdAt,
      };
    });
    return item.id;
  };

  const handleInsertIntoCanvas = (item: GenerationItem) => {
    const comp = activeComp ?? useDocumentStore.getState().document.canvas.comps[0];
    if (!comp || comp.shots.length === 0) {
      toast.info('Open a Comp to insert generated assets');
      return;
    }

    const assetId = registerAssetInProject(item);
    const assetKind = item.kind === 'image' ? 'image' : item.kind === 'video' ? 'video' : 'audio';
    const layerType = assetKind === 'audio' ? 'audio' : assetKind === 'video' ? 'video' : 'image';
    const label = item.prompt.slice(0, 28) || `Generated ${item.kind}`;
    const newLayer = createLayer(layerType, label);
    newLayer.assetId = assetId;

    mutate(`Insert generated ${item.kind}`, (draft) => {
      const targetComp = draft.canvas.comps.find((c) => c.id === comp.id);
      if (!targetComp || targetComp.shots.length === 0) return;
      const ui = useEditorUIStore.getState();
      const pinnedId = ui.activeShotId ?? ui.selectedShotId;
      const targetShot =
        (pinnedId ? targetComp.shots.find((s) => s.id === pinnedId) : null) ??
        findActiveShot(targetComp, usePlaybackStore.getState().currentTime) ??
        targetComp.shots[0];
      if (!targetShot) return;
      newLayer.clipDuration = targetShot.duration;
      targetShot.layers.unshift(newLayer);
    });

    selectLayer(newLayer.id);
    onSwitchWorkspace('canvas');
    toast.success(`Inserted "${label}" into ${comp.name}`);
  };

  return (
    <div
      data-ui="workspace.overlay.generate"
      className="fixed inset-0 z-40 flex h-svh w-screen overflow-hidden bg-background text-foreground"
    >
      {/* Left Navigation Sidebar (224px) */}
      <aside className="flex w-[224px] shrink-0 flex-col border-r border-border bg-sidebar">
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-2.5">
          <ProjectMenu
            workspace="generate"
            isVertical9x16={Boolean(activeComp && activeComp.height > activeComp.width)}
            onSwitchWorkspace={onSwitchWorkspace}
            onNavigateProjects={onNavigateProjects}
            onNewProject={onNewProject}
            onDuplicateProject={onDuplicateProject}
            onOpenSettings={onOpenSettings}
            onOpenAepImport={onOpenAepImport}
          />
          <Badge variant="outline" className="font-mono text-[10px]">
            {creditsRemaining} cr
          </Badge>
        </div>

        <nav className="flex-1 space-y-4 p-2.5 text-xs">
          <div className="space-y-1">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Visual
            </div>
            <Button
              data-ui="generate.nav.visual"
              variant={navSection === 'visual' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setNavSection('visual')}
              className="w-full justify-start"
            >
              <Icon name="image" size={14} />
              <span>Image &amp; Video</span>
            </Button>
          </div>

          <div className="space-y-1">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Audio
            </div>
            <Button
              data-ui="generate.nav.sfx"
              variant={navSection === 'sfx' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setNavSection('sfx')}
              className="w-full justify-start"
            >
              <Icon name="play" size={14} />
              <span>Sound effects</span>
            </Button>
            <Button
              data-ui="generate.nav.music"
              variant={navSection === 'music' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setNavSection('music')}
              className="w-full justify-start"
            >
              <Icon name="timeline" size={14} />
              <span>Music</span>
            </Button>
            <Button
              data-ui="generate.nav.voiceover"
              variant={navSection === 'voiceover' ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setNavSection('voiceover')}
              className="w-full justify-start"
            >
              <Icon name="text" size={14} />
              <span>Voiceover</span>
            </Button>
          </div>
        </nav>

        <div className="border-t border-border p-2.5">
          <Button
            data-ui="generate.return-canvas"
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

      {/* Main Create Studio Surface */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar: Search generations..., Type filter, Account */}
        <header className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar px-4">
          <div className="flex flex-1 items-center gap-2">
            <div className="relative w-full max-w-sm">
              <Input
                data-ui="generate.search"
                aria-label="Search generations"
                placeholder="Search generations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-7"
              />
            </div>

            {navSection === 'visual' ? (
              <div className="flex items-center gap-0.5 rounded-md bg-secondary/70 p-0.5">
                {(['all', 'image', 'video'] as const).map((t) => (
                  <Button
                    key={t}
                    data-ui={`generate.filter.${t}`}
                    size="xs"
                    variant={typeFilter === t ? 'primary' : 'ghost'}
                    onClick={() => setTypeFilter(t)}
                    className="h-5 capitalize text-[11px]"
                  >
                    {t}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>

          <Button
            size="xs"
            variant="secondary"
            aria-label="Account"
            className="size-6 rounded-full px-0"
            onClick={onOpenSettings}
          >
            d
          </Button>
        </header>

        {/* Active Sub-View */}
        {navSection === 'visual' ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <GenerationGallery onInsertIntoCanvas={handleInsertIntoCanvas} />

            {/* Bottom Image / Video Composer Dock */}
            <div className="shrink-0 border-t border-border bg-sidebar/80 p-3">
              <div className="mx-auto max-w-3xl space-y-2">
                <div className="flex items-center gap-1">
                  <Button
                    data-ui="generate.mode.image"
                    size="xs"
                    variant={visualMode === 'image' ? 'primary' : 'secondary'}
                    onClick={() => setVisualMode('image')}
                  >
                    Image
                  </Button>
                  <Button
                    data-ui="generate.mode.video"
                    size="xs"
                    variant={visualMode === 'video' ? 'primary' : 'secondary'}
                    onClick={() => setVisualMode('video')}
                  >
                    Video
                  </Button>
                </div>

                {visualMode === 'image' ? (
                  <ImageGeneratorBar onGenerated={registerAssetInProject} />
                ) : (
                  <VideoGeneratorBar onGenerated={registerAssetInProject} />
                )}
              </div>
            </div>
          </div>
        ) : navSection === 'sfx' ? (
          <AudioGenerators
            mode="sfx"
            compDurationSec={compDurationSec}
            onInsertIntoCanvas={handleInsertIntoCanvas}
          />
        ) : navSection === 'music' ? (
          <AudioGenerators
            mode="music"
            compDurationSec={compDurationSec}
            onInsertIntoCanvas={handleInsertIntoCanvas}
          />
        ) : (
          <VoiceoverStudio onInsertIntoCanvas={handleInsertIntoCanvas} />
        )}
      </div>
    </div>
  );
}
