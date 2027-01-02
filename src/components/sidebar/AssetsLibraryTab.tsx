import { useRef, useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { DesignSystemPanel } from '@/components/sidebar/DesignSystemPanel';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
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

const EMPTY_FOLDERS: ReadonlyArray<{ id: string; name: string }> = [];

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
  const tileSize = useMediaLibraryViewStore((s) => s.tileSize);
  const setTileSize = useMediaLibraryViewStore((s) => s.setTileSize);
  const showFileInfo = useMediaLibraryViewStore((s) => s.showFileInfo);
  const setShowFileInfo = useMediaLibraryViewStore((s) => s.setShowFileInfo);
  const orderBy = useMediaLibraryViewStore((s) => s.orderBy);
  const setOrderBy = useMediaLibraryViewStore((s) => s.setOrderBy);

  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [libraryArea, setLibraryArea] = useState<'media' | 'system'>('media');
  const folders = document.assetFolders ?? EMPTY_FOLDERS;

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
          folderId: activeFolderId,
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

  const handleCreateFolder = () => {
    const name = `Folder ${folders.length + 1}`;
    const id = createId('folder');
    mutate('New asset folder', (draft) => {
      if (!draft.assetFolders) draft.assetFolders = [];
      draft.assetFolders.push({ id, name });
    });
    setActiveFolderId(id);
    toast.success(`Created "${name}"`);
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
      if (activeFolderId && asset.folderId !== activeFolderId) return false;
      if (searchQuery && !asset.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      if (usageFilter === 'used' && usage === 0) return false;
      if (usageFilter === 'unused' && usage > 0) return false;
      return true;
    })
    .sort((a, b) => {
      if (orderBy === 'name') return a.asset.name.localeCompare(b.asset.name);
      if (orderBy === 'oldest') return a.asset.createdAt.localeCompare(b.asset.createdAt);
      return b.asset.createdAt.localeCompare(a.asset.createdAt);
    });

  const gridColsClass =
    viewMode === 'list'
      ? 'space-y-1'
      : tileSize === 'sm'
        ? 'grid grid-cols-3 gap-1.5'
        : tileSize === 'lg'
          ? 'grid grid-cols-1 gap-1.5'
          : 'grid grid-cols-2 gap-1.5';

  const thumbHeightClass = tileSize === 'sm' ? 'h-12' : tileSize === 'lg' ? 'h-24' : 'h-16';

  return (
    <div className="flex h-full flex-col gap-2 p-2 text-xs">
      <div className="grid grid-cols-2 gap-1 rounded-md bg-secondary/70 p-0.5">
        <Button
          size="xs"
          variant={libraryArea === 'media' ? 'secondary' : 'ghost'}
          onClick={() => setLibraryArea('media')}
          className={libraryArea === 'media' ? 'h-5 bg-background text-foreground' : 'h-5 text-muted-foreground'}
        >
          Media
        </Button>
        <Button
          data-ui="assets.tab.system"
          size="xs"
          variant={libraryArea === 'system' ? 'secondary' : 'ghost'}
          onClick={() => setLibraryArea('system')}
          className={libraryArea === 'system' ? 'h-5 bg-background text-foreground' : 'h-5 text-muted-foreground'}
        >
          System
        </Button>
      </div>

      {libraryArea === 'system' ? (
        <DesignSystemPanel compId={compId} />
      ) : (
        <>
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
          <Popover>
            <PopoverTrigger asChild>
              <Button data-ui="media.display" size="icon-sm" variant="secondary" aria-label="Display options">
                <Icon name="sliders" size={12} />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-52 space-y-2.5 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">View</span>
                <div className="flex gap-1">
                  <Button
                    size="xs"
                    variant={viewMode === 'grid' ? 'primary' : 'secondary'}
                    onClick={() => setViewMode('grid')}
                  >
                    Grid
                  </Button>
                  <Button
                    size="xs"
                    variant={viewMode === 'list' ? 'primary' : 'secondary'}
                    onClick={() => setViewMode('list')}
                  >
                    List
                  </Button>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Tile size</span>
                <div className="flex gap-1">
                  {(['sm', 'md', 'lg'] as const).map((sz) => (
                    <Button
                      key={sz}
                      size="xs"
                      variant={tileSize === sz ? 'primary' : 'secondary'}
                      onClick={() => setTileSize(sz)}
                      className="uppercase"
                    >
                      {sz}
                    </Button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Show file info</span>
                <Switch checked={showFileInfo} onCheckedChange={setShowFileInfo} />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">Order by</span>
                <Select
                  ariaLabel="Order by"
                  value={orderBy}
                  options={[
                    { value: 'newest', label: 'Newest first' },
                    { value: 'oldest', label: 'Oldest first' },
                    { value: 'name', label: 'Name' },
                  ]}
                  onValueChange={(v) => setOrderBy(v as 'newest' | 'oldest' | 'name')}
                  className="h-6"
                />
              </div>
            </PopoverContent>
          </Popover>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-ui="media.add" size="xs" variant="primary" aria-label="Upload or new folder">
              <Icon name="plus" size={12} />
              <span>Add</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuItem onSelect={() => fileInputRef.current?.click()}>
              Upload files…
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={handleCreateFolder}>
              New folder
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.glb,.gltf,.obj"
          onChange={handleUpload}
          className="hidden"
        />
      </div>

      {folders.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          <Button
            size="xs"
            variant={activeFolderId === null ? 'primary' : 'ghost'}
            onClick={() => setActiveFolderId(null)}
            className="h-5 px-1.5 text-[10px]"
          >
            All
          </Button>
          {folders.map((f) => (
            <Button
              key={f.id}
              size="xs"
              variant={activeFolderId === f.id ? 'primary' : 'ghost'}
              onClick={() => setActiveFolderId(f.id)}
              className="h-5 px-1.5 text-[10px]"
            >
              {f.name}
            </Button>
          ))}
        </div>
      ) : null}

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
        <div role="listbox" aria-label="Assets" className={gridColsClass}>
          {filtered.map(({ asset, usage }) => (
            <ContextMenu key={asset.id}>
              <ContextMenuTrigger asChild>
                <button
                  type="button"
                  data-ui="media.item"
                  title={usage === 0 ? 'Not used anywhere yet' : `Used ${usage} time(s)`}
                  onClick={() => placeAsset(asset)}
                  className="group relative flex flex-col overflow-hidden rounded-md border border-border bg-card p-1.5 text-left hover:border-primary"
                >
                  {asset.kind === 'image' ? (
                    <img src={asset.url} alt={asset.name} className={`mb-1 w-full rounded-xs object-cover ${thumbHeightClass}`} />
                  ) : (
                    <div className="mb-1 flex h-12 w-full items-center justify-center rounded-xs bg-secondary text-[10px] uppercase text-muted-foreground">
                      {asset.kind}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[11px] text-foreground">{asset.name}</span>
                    {usage > 0 ? <Badge variant="primary">× {usage}</Badge> : null}
                  </div>
                  {showFileInfo ? (
                    <div className="mt-0.5 truncate text-[10px] text-muted-foreground">
                      {asset.kind.toUpperCase()}
                      {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ''}
                    </div>
                  ) : null}
                </button>
              </ContextMenuTrigger>
              <ContextMenuContent className="w-48">
                <ContextMenuItem onSelect={() => placeAsset(asset)}>
                  <span>Add at playhead</span>
                  <span className="font-mono text-[10px] text-muted-foreground">↵</span>
                </ContextMenuItem>
                <ContextMenuItem onSelect={() => toast.info(`${asset.name} (${asset.kind})`)}>
                  <span>Preview</span>
                  <span className="font-mono text-[10px] text-muted-foreground">Space</span>
                </ContextMenuItem>
                <ContextMenuItem
                  onSelect={() => {
                    const next = window.prompt('Rename asset', asset.name)?.trim();
                    if (!next) return;
                    mutate('Rename asset', (draft) => {
                      if (draft.assets[asset.id]) draft.assets[asset.id].name = next;
                    });
                  }}
                >
                  Rename
                </ContextMenuItem>
                {folders.length > 0 ? (
                  <ContextMenuSub>
                    <ContextMenuSubTrigger>Move to</ContextMenuSubTrigger>
                    <ContextMenuSubContent className="w-40">
                      <ContextMenuItem
                        onSelect={() =>
                          mutate('Move asset', (draft) => {
                            if (draft.assets[asset.id]) draft.assets[asset.id].folderId = null;
                          })
                        }
                      >
                        Root
                      </ContextMenuItem>
                      {folders.map((f) => (
                        <ContextMenuItem
                          key={f.id}
                          onSelect={() =>
                            mutate('Move asset', (draft) => {
                              if (draft.assets[asset.id]) draft.assets[asset.id].folderId = f.id;
                            })
                          }
                        >
                          {f.name}
                        </ContextMenuItem>
                      ))}
                    </ContextMenuSubContent>
                  </ContextMenuSub>
                ) : null}
                <ContextMenuSeparator />
                <ContextMenuItem
                  className="text-destructive"
                  onSelect={() => {
                    mutate('Delete asset', (draft) => {
                      delete draft.assets[asset.id];
                    });
                    toast.success(`Removed ${asset.name}`);
                  }}
                >
                  Delete from library…
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}
