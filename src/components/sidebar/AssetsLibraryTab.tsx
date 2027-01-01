import { useRef, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { resolveTargetShot } from '@/engine/webgl/SceneGraphBuilder';
import { countAssetUsage } from '@/lib/layer-tree-ops';
import { createId, createLayer } from '@/model/factories';
import type { MediaAsset } from '@/model/project-document';
import { registerHydratedAssetUrl, saveAssetBlobToIDB } from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useMediaLibraryViewStore } from '@/stores/media-library-view-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface AssetsLibraryTabProps {
  compId: string | null;
}

export function AssetsLibraryTab({ compId }: AssetsLibraryTabProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const document = useDocumentStore((s) => s.document);
  const mutate = useDocumentStore((s) => s.mutate);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);

  const searchQuery = useMediaLibraryViewStore((s) => s.searchQuery);
  const setSearchQuery = useMediaLibraryViewStore((s) => s.setSearchQuery);
  const usageFilter = useMediaLibraryViewStore((s) => s.usageFilter);
  const setUsageFilter = useMediaLibraryViewStore((s) => s.setUsageFilter);
  const viewMode = useMediaLibraryViewStore((s) => s.viewMode);
  const setViewMode = useMediaLibraryViewStore((s) => s.setViewMode);

  const activeComp = document.canvas.comps.find((c) => c.id === compId) ?? document.canvas.comps[0];
  const allAssets = Object.values(document.assets);

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const uploadedEntries: Array<{ id: string; file: File; url: string; kind: MediaAsset['kind'] }> =
      Array.from(files).map((file) => {
        const id = createId('asset');
        const kind: MediaAsset['kind'] = file.type.startsWith('video/')
          ? 'video'
          : file.type.startsWith('audio/')
            ? 'audio'
            : /\.(glb|gltf|obj)$/i.test(file.name)
              ? 'model'
              : 'image';
        const url = URL.createObjectURL(file);
        registerHydratedAssetUrl(id, url);
        return { id, file, url, kind };
      });

    mutate('Upload assets', (draft) => {
      for (const entry of uploadedEntries) {
        draft.assets[entry.id] = {
          id: entry.id,
          name: entry.file.name,
          kind: entry.kind,
          url: entry.url,
          createdAt: new Date().toISOString(),
        };
      }
    });
    for (const entry of uploadedEntries) {
      void saveAssetBlobToIDB(entry.id, entry.file).catch(() => {});
    }
    toast.success(`Uploaded ${files.length} file(s)`);
    e.target.value = '';
  };

  const placeAsset = (asset: MediaAsset) => {
    if (!activeComp || activeComp.shots.length === 0) return;
    const layer = createLayer(
      asset.kind === 'video' ? 'video' : asset.kind === 'model' ? 'model' : asset.kind === 'audio' ? 'audio' : 'image',
      asset.name,
    );
    layer.assetId = asset.id;
    let targetShotName = activeComp.shots[0].name;
    mutate(`Add ${asset.name}`, (draft) => {
      const comp = draft.canvas.comps.find((c) => c.id === activeComp.id);
      const ui = useEditorUIStore.getState();
      const targetShot = resolveTargetShot(comp, ui.activeShotId, ui.selectedShotId, usePlaybackStore.getState().currentTime);
      if (!targetShot) return;
      layer.clipDuration = targetShot.duration;
      targetShotName = targetShot.name;
      targetShot.layers.push(layer);
    });
    selectLayer(layer.id);
    toast.success(`Added ${asset.name} to ${targetShotName}`);
  };

  const filtered = allAssets
    .map((asset) => ({
      asset,
      usage: activeComp ? countAssetUsage(activeComp.shots, asset.id) : 0,
    }))
    .filter(({ asset, usage }) => {
      if (searchQuery && !asset.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (usageFilter === 'used' && usage === 0) return false;
      if (usageFilter === 'unused' && usage > 0) return false;
      return true;
    });

  return (
    <div className="flex h-full flex-col gap-2 p-2 text-xs">
      <Input
        aria-label="Search assets"
        placeholder="Search assets"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <Button
            data-ui="media.filter"
            size="xs"
            variant={usageFilter !== 'all' ? 'primary' : 'secondary'}
            onClick={() =>
              setUsageFilter(usageFilter === 'all' ? 'used' : usageFilter === 'used' ? 'unused' : 'all')
            }
          >
            {usageFilter === 'all' ? 'All' : usageFilter === 'used' ? 'Used' : 'Unused'}
          </Button>
          <Button
            data-ui="media.display"
            size="xs"
            variant="secondary"
            onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
          >
            {viewMode === 'grid' ? 'Grid' : 'List'}
          </Button>
        </div>

        <Button
          data-ui="media.add"
          size="xs"
          variant="primary"
          onClick={() => fileInputRef.current?.click()}
        >
          <Icon name="plus" size={12} />
          <span>Upload</span>
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.glb,.gltf,.obj"
          onChange={handleUpload}
          className="hidden"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-muted-foreground">
          {searchQuery.trim() ? (
            <p>Nothing matches &ldquo;{searchQuery.trim()}&rdquo;.</p>
          ) : (
            <>
              <p>No assets yet.</p>
              <Button size="xs" variant="secondary" onClick={() => fileInputRef.current?.click()}>
                Upload files…
              </Button>
            </>
          )}
        </div>
      ) : (
        <div
          role="listbox"
          aria-label="Assets"
          className={viewMode === 'grid' ? 'grid grid-cols-2 gap-1.5' : 'space-y-1'}
        >
          {filtered.map(({ asset, usage }) => (
            <button
              key={asset.id}
              type="button"
              data-ui="media.item"
              onClick={() => placeAsset(asset)}
              className="group relative flex flex-col overflow-hidden rounded-md border border-border bg-card p-1.5 text-left hover:border-primary"
            >
              {asset.kind === 'image' ? (
                <img src={asset.url} alt={asset.name} className="mb-1 h-16 w-full rounded-xs object-cover" />
              ) : (
                <div className="mb-1 flex h-12 w-full items-center justify-center rounded-xs bg-secondary text-[10px] uppercase text-muted-foreground">
                  {asset.kind}
                </div>
              )}
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] text-foreground">{asset.name}</span>
                {usage > 0 ? <Badge variant="primary">× {usage}</Badge> : null}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
