import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';
import { Badge } from '@/components/ui/Badge';
import { useDashboardStore } from '@/stores/dashboard-store';

/**
 * `/points` Creator Points & Rewards Ledger Route (Stage S14 F-102).
 */
export function PointsRoute() {
  const creatorPoints = useDashboardStore((s) => s.creatorPoints);
  const exportedVideos = useDashboardStore((s) => s.exportedVideos);
  const publishedTemplates = useDashboardStore((s) => s.publishedTemplates);

  return (
    <div data-ui="route.points" className="flex h-svh w-screen overflow-hidden bg-background text-foreground">
      <DashboardSidebar activeNav="points" />
      <main className="flex flex-1 flex-col overflow-y-auto p-6">
        <div className="max-w-2xl space-y-5">
          <div>
            <h1 className="text-base font-semibold">Points</h1>
            <p className="text-xs text-muted-foreground">
              Earn points by exporting motion videos, publishing remixable templates, and referring creators.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="text-[11px] text-muted-foreground">Total points</div>
              <div className="mt-1 text-2xl font-bold text-primary">{creatorPoints.toLocaleString()}</div>
            </div>
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="text-[11px] text-muted-foreground">Exported videos</div>
              <div className="mt-1 text-2xl font-bold text-foreground">{exportedVideos.length}</div>
            </div>
            <div className="rounded-lg border border-border bg-card p-4">
              <div className="text-[11px] text-muted-foreground">Published templates</div>
              <div className="mt-1 text-2xl font-bold text-foreground">{publishedTemplates.length}</div>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-border bg-card p-4 text-xs">
            <div className="font-semibold text-foreground">Point rewards</div>
            <div className="flex items-center justify-between border-t border-border pt-2">
              <span>Publish a template to My content</span>
              <Badge variant="primary">+50 pts</Badge>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-2">
              <span>Export a video render</span>
              <Badge variant="primary">+10 pts</Badge>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-2">
              <span>Refer a new creator</span>
              <Badge variant="primary">+200 pts</Badge>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
