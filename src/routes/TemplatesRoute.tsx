import { toast } from 'sonner';
import { DashboardSidebar } from '@/components/dashboard/DashboardSidebar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { createId, createProjectDocument } from '@/model/factories';
import { useRouter } from '@/router';
import { saveProjectToIDB } from '@/services/storage-idb';
import { useDashboardStore } from '@/stores/dashboard-store';

/**
 * `/templates` (`My content`) Published Templates Library (Stage S14 F-102).
 */
export function TemplatesRoute() {
  const { navigate } = useRouter();
  const templates = useDashboardStore((s) => s.publishedTemplates);

  const handleUseTemplate = async (title: string) => {
    const id = createId('proj');
    const doc = createProjectDocument(id, `${title} Remix`);
    await saveProjectToIDB(doc).catch(() => undefined);
    toast.success(`Created project from "${title}"`);
    navigate(`/editor/${id}`);
  };

  return (
    <div data-ui="route.templates" className="flex h-svh w-screen overflow-hidden bg-background text-foreground">
      <DashboardSidebar activeNav="templates" />
      <main className="flex flex-1 flex-col overflow-y-auto p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold">My content</h1>
            <p className="text-xs text-muted-foreground">
              Templates you have published for remixing and sharing.
            </p>
          </div>
          <Badge variant="muted">{templates.length} published</Badge>
        </div>

        {templates.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/40 p-10 text-center text-xs text-muted-foreground">
            <div className="font-medium text-foreground">No published templates yet</div>
            <p className="mt-1 max-w-xs">
              Publish a project as a template from the Share dialog or project menu to list it here.
            </p>
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-4 text-xs"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">{tpl.title}</span>
                  <Badge variant="primary">{tpl.category}</Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">{tpl.uses} remixes</div>
              </div>
              <div className="flex items-center gap-2">
                <Button size="xs" variant="primary" onClick={() => void handleUseTemplate(tpl.title)}>
                  Use template
                </Button>
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => navigate(`/editor/${tpl.sourceProjectId}`)}
                >
                  Edit source
                </Button>
              </div>
            </div>
          ))}
        </div>
        )}
      </main>
    </div>
  );
}
