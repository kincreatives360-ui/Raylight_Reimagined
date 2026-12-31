import { toast } from 'sonner';
import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useRouter } from '@/router';
import { useDashboardStore } from '@/stores/dashboard-store';

/**
 * `/videos` Exported Videos Library showing renders exported from Stage S10 with playback preview & copy-link (Stage S14 F-102).
 */
export function VideosRoute() {
  const { navigate } = useRouter();
  const exportedVideos = useDashboardStore((s) => s.exportedVideos);

  return (
    <div data-ui="route.videos" className="flex h-svh w-screen overflow-hidden bg-background text-foreground">
      <DashboardSidebar activeNav="videos" />
      <main className="flex flex-1 flex-col overflow-y-auto p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold">Videos</h1>
            <p className="text-xs text-muted-foreground">
              Exported MP4, WebM, and ProRes renders from your projects.
            </p>
          </div>
          <Badge variant="muted">{exportedVideos.length} exports</Badge>
        </div>

        {exportedVideos.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/40 p-10 text-center text-xs text-muted-foreground">
            <div className="font-medium text-foreground">No exported videos yet</div>
            <p className="mt-1 max-w-xs">
              Export a composition from the editor to see your rendered MP4 and WebM videos here.
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {exportedVideos.map((vid) => (
            <div
              key={vid.id}
              data-ui="videos.card"
              className="flex flex-col overflow-hidden rounded-lg border border-border bg-card"
            >
              <div className="relative flex aspect-video items-center justify-center bg-black">
                {vid.blobUrl ? (
                  vid.codec === 'GIF' ? (
                    <img src={vid.blobUrl} alt={vid.title} className="h-full w-full object-contain" />
                  ) : (
                    <video src={vid.blobUrl} controls className="h-full w-full object-contain" />
                  )
                ) : (
                  <div className="flex flex-col items-center gap-1 text-center text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{vid.title}</span>
                    <span className="font-mono text-[10px]">
                      {vid.resolution} · {vid.fps} fps · {vid.durationSec.toFixed(1)}s
                    </span>
                  </div>
                )}
                <div className="absolute left-2 top-2">
                  <Badge variant="primary">{vid.codec}</Badge>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 p-3 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-medium text-foreground">{vid.title}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {vid.resolution} · {vid.fps}fps
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      void navigator.clipboard?.writeText(vid.shareUrl);
                      toast.success('Copied video link');
                    }}
                  >
                    Copy link
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => navigate(`/editor/${vid.projectId}`)}
                  >
                    Open
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </main>
    </div>
  );
}
