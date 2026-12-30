import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { createId } from '@/model/factories';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { formatTimecode, usePlaybackStore } from '@/stores/playback-store';

type CommentSort = 'film-time' | 'newest' | 'last-activity' | 'unread-first';

export function CommentsPanel() {
  const document = useDocumentStore((s) => s.document);
  const mutate = useDocumentStore((s) => s.mutate);
  const activeCompId = useEditorUIStore((s) => s.activeCompId);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectLayer = useEditorUIStore((s) => s.selectLayer);
  const setRightPanelMode = useEditorUIStore((s) => s.setRightPanelMode);
  const currentTime = usePlaybackStore((s) => s.currentTime);
  const seek = usePlaybackStore((s) => s.seek);

  const [sortBy, setSortBy] = useState<CommentSort>('film-time');
  const [showResolved, setShowResolved] = useState(false);
  const [draft, setDraft] = useState('');

  const addComment = () => {
    const text = draft.trim();
    if (!text) return;
    const now = new Date().toISOString();
    mutate('Add comment', (d) => {
      d.comments.push({
        id: createId('cmt'),
        compId: activeCompId ?? d.canvas.comps[0]?.id ?? '',
        layerId: selectedLayerIds[0] ?? null,
        filmTime: currentTime,
        authorName: 'You',
        text,
        resolved: false,
        unread: false,
        createdAt: now,
        updatedAt: now,
      });
    });
    setDraft('');
  };

  const visible = document.comments
    .filter((c) => showResolved || !c.resolved)
    .sort((a, b) => {
      if (sortBy === 'film-time') return a.filmTime - b.filmTime;
      if (sortBy === 'unread-first') return Number(b.unread) - Number(a.unread);
      return b.updatedAt.localeCompare(a.updatedAt);
    });

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="text-xs font-semibold text-foreground">Comments</span>
        <div className="flex items-center gap-1">
          <Button
            size="xs"
            variant="ghost"
            onClick={() => setShowResolved((v) => !v)}
            className="text-[10px]"
          >
            {showResolved ? 'Hide resolved' : 'Resolved'}
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Close comments"
            onClick={() => setRightPanelMode('inspector')}
          >
            <Icon name="x" size={14} />
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-border px-3 py-1.5">
        <select
          aria-label="Sort comments"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as CommentSort)}
          className="h-6 w-full rounded-sm bg-secondary px-1.5 text-[11px] text-foreground outline-none"
        >
          <option value="film-time">Sort: Film time</option>
          <option value="newest">Sort: Newest</option>
          <option value="last-activity">Sort: Last activity</option>
          <option value="unread-first">Sort: Unread first</option>
        </select>
      </div>

      <ScrollArea className="flex-1 p-3">
        {visible.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            <p className="font-medium text-foreground/80">No comments yet.</p>
            <p className="mt-1 text-[11px]">
              Press C and click a layer to leave one at the current moment.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {visible.map((c) => (
              <div
                key={c.id}
                onClick={() => {
                  seek(c.filmTime);
                  if (c.layerId) selectLayer(c.layerId);
                }}
                className="cursor-pointer rounded-md border border-border bg-card p-2 text-xs hover:border-primary"
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium">{c.authorName}</span>
                  <Badge variant="primary">{formatTimecode(c.filmTime, 'seconds')}</Badge>
                </div>
                <p className="mt-1 text-foreground/90">{c.text}</p>
                <div className="mt-2 flex justify-end">
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={(e) => {
                      e.stopPropagation();
                      mutate('Toggle resolve comment', (d) => {
                        const target = d.comments.find((item) => item.id === c.id);
                        if (target) target.resolved = !target.resolved;
                      });
                    }}
                  >
                    {c.resolved ? 'Reopen' : 'Resolve'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>

      <div className="flex items-center gap-1.5 border-t border-border p-2.5">
        <Input
          placeholder="Add a comment…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addComment();
          }}
        />
        <Button size="xs" variant="primary" onClick={addComment}>
          Add
        </Button>
      </div>
    </div>
  );
}
