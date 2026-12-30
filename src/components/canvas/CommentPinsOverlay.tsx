import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { formatTimecode, usePlaybackStore } from '@/stores/playback-store';

export function CommentPinsOverlay({ compId }: { compId: string }) {
  const comments = useDocumentStore((s) => s.document.comments);
  const showCommentsOnCanvas = useEditorUIStore((s) => s.showCommentsOnCanvas);
  const setRightPanelMode = useEditorUIStore((s) => s.setRightPanelMode);
  const seek = usePlaybackStore((s) => s.seek);

  if (!showCommentsOnCanvas) return null;

  const active = comments.filter((c) => c.compId === compId && !c.resolved);
  if (active.length === 0) return null;

  return (
    <div data-ui="canvas.comment-pins" className="pointer-events-none absolute inset-0 z-25">
      {active.map((c, idx) => (
        <button
          key={c.id}
          type="button"
          onClick={() => {
            seek(c.filmTime);
            setRightPanelMode('comments');
          }}
          style={{ left: `${24 + (idx % 5) * 14}%`, top: `${22 + Math.floor(idx / 5) * 16}%` }}
          className="pointer-events-auto absolute flex size-6 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-primary text-[10px] font-bold text-primary-contrast shadow-lg"
          title={`${c.authorName} (${formatTimecode(c.filmTime, 'seconds')}): ${c.text}`}
        >
          {idx + 1}
        </button>
      ))}
    </div>
  );
}
