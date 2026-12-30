import { toast } from 'sonner';
import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useDashboardStore } from '@/stores/dashboard-store';

/**
 * `/referrals` Creator Referral Links Route (Stage S14 F-102).
 */
export function ReferralsRoute() {
  const referralCode = useDashboardStore((s) => s.referralCode);
  const referralClicks = useDashboardStore((s) => s.referralClicks);
  const referralUrl = `https://www.raylight.app/?ref=${referralCode}`;

  return (
    <div data-ui="route.referrals" className="flex h-svh w-screen overflow-hidden bg-background text-foreground">
      <DashboardSidebar activeNav="referrals" />
      <main className="flex flex-1 flex-col overflow-y-auto p-6">
        <div className="max-w-xl space-y-5">
          <div>
            <h1 className="text-base font-semibold">Links</h1>
            <p className="text-xs text-muted-foreground">
              Share your creator referral link to earn bonus AI credits and creator points.
            </p>
          </div>

          <div className="space-y-3 rounded-lg border border-border bg-card p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-foreground">Your referral link</span>
              <Badge variant="primary">{referralClicks} visits</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Input readOnly value={referralUrl} className="font-mono text-xs" />
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  void navigator.clipboard?.writeText(referralUrl);
                  toast.success('Copied referral link');
                }}
              >
                Copy link
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
