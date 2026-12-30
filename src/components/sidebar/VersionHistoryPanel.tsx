import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { saveSnapshotToIDB } from '@/services/storage-idb';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export function VersionHistoryPanel() {
  const versions = useDocumentStore((s) => s.versions);
  const previewVersionId = useDocumentStore((s) => s.previewVersionId);
  const createVersionSnapshot = useDocumentStore((s) => s.createVersionSnapshot);
  const setPreviewVersionId = useDocumentStore((s) => s.setPreviewVersionId);
  const restoreVersionSnapshot = useDocumentStore((s) => s.restoreVersionSnapshot);
  const setRightPanelMode = useEditorUIStore((s) => s.setRightPanelMode);

  const [showAutosaves, setShowAutosaves] = useState(true);

  const manualVersions = versions.filter((v) => !v.isAutosave);
  const autosaveVersions = versions.filter((v) => v.isAutosave);

  const handleClose = () => {
    setPreviewVersionId(null);
    setRightPanelMode('inspector');
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="text-xs font-semibold text-foreground">Version history</span>
        <div className="flex items-center gap-1">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Add to version history"
            onClick={() => {
              const snap = createVersionSnapshot(
                `Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
                false,
              );
              saveSnapshotToIDB(useDocumentStore.getState().document.id, snap).catch(() => {});
              toast.success('Added version snapshot');
            }}
          >
            <Icon name="plus" size={14} />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Close version history" onClick={handleClose}>
            <Icon name="x" size={14} />
          </Button>
        </div>
      </div>

      <ScrollArea className="flex-1 p-3">
        <div className="space-y-3 text-xs">
          <p className="text-[11px] text-muted-foreground">
            Press <kbd className="rounded-xs bg-secondary px-1 font-mono">⌘⌥S</kbd> to add to version history while editing.
          </p>

          <button
            type="button"
            onClick={() => setPreviewVersionId(null)}
            className={`flex w-full items-center justify-between rounded-md border p-2 text-left ${
              previewVersionId === null ? 'border-primary bg-primary/10' : 'border-border bg-card'
            }`}
          >
            <span className="font-medium">Current version</span>
            <Badge variant="primary">Live</Badge>
          </button>

          {manualVersions.map((v) => (
            <div
              key={v.id}
              onClick={() => setPreviewVersionId(v.id)}
              className={`cursor-pointer rounded-md border p-2 ${
                previewVersionId === v.id ? 'border-primary bg-primary/10' : 'border-border bg-card hover:bg-accent/40'
              }`}
            >
              <div className="font-medium text-foreground">{v.label}</div>
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                {new Date(v.createdAt).toLocaleString()} · {v.authorName}
              </div>
              {previewVersionId === v.id ? (
                <Button
                  size="xs"
                  variant="primary"
                  className="mt-2 w-full"
                  onClick={(e) => {
                    e.stopPropagation();
                    restoreVersionSnapshot(v.id);
                    toast.success(`Restored "${v.label}"`);
                  }}
                >
                  Restore this version
                </Button>
              ) : null}
            </div>
          ))}

          {autosaveVersions.length > 0 ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setShowAutosaves((s) => !s)}
                className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                <Icon name={showAutosaves ? 'chevron-down' : 'chevron-right'} size={11} />
                <span>{autosaveVersions.length} autosave versions</span>
              </button>
              {showAutosaves
                ? autosaveVersions.map((v) => (
                    <div
                      key={v.id}
                      onClick={() => setPreviewVersionId(v.id)}
                      className={`cursor-pointer rounded-md border p-2 ${
                        previewVersionId === v.id ? 'border-primary bg-primary/10' : 'border-border bg-card/60'
                      }`}
                    >
                      <div className="text-[11px] font-medium">{new Date(v.createdAt).toLocaleString()}</div>
                      <div className="text-[10px] text-muted-foreground">{v.authorName}</div>
                      {previewVersionId === v.id ? (
                        <Button
                          size="xs"
                          variant="primary"
                          className="mt-2 w-full"
                          onClick={(e) => {
                            e.stopPropagation();
                            restoreVersionSnapshot(v.id);
                            toast.success('Restored autosave version');
                          }}
                        >
                          Restore this version
                        </Button>
                      ) : null}
                    </div>
                  ))
                : null}
            </div>
          ) : null}
        </div>
      </ScrollArea>
    </div>
  );
}
