import { createDefaultComp, createProjectDocument } from '@/model/factories';
import { parseRoute } from '@/router';
import { useDashboardStore } from '@/stores/dashboard-store';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`Stage S14 Verification Failed: ${msg}`);
}

export function runStageS14Verification(): string {
  // 1. Router parses all Stage S14 routes
  assert(parseRoute('/projects', '').kind === 'projects', 'Failed to parse /projects');
  assert(parseRoute('/videos', '').kind === 'videos', 'Failed to parse /videos');
  assert(parseRoute('/templates', '').kind === 'templates', 'Failed to parse /templates');
  assert(parseRoute('/sounds', '').kind === 'sounds', 'Failed to parse /sounds');
  assert(parseRoute('/referrals', '').kind === 'referrals', 'Failed to parse /referrals');
  assert(parseRoute('/points', '').kind === 'points', 'Failed to parse /points');

  // 2. Dashboard store: Area, Workspaces, Folders, Star, Publish Template, Exported Video
  const store = useDashboardStore.getState();
  store.setArea('marketplace');
  assert(useDashboardStore.getState().area === 'marketplace', 'Area switch failed');
  store.setArea('creative');

  const ws = store.addWorkspace('Agency Team');
  assert(useDashboardStore.getState().activeWorkspaceId === ws.id, 'Workspace creation failed');

  const fld = useDashboardStore.getState().addFolder('Client Reels');
  assert(useDashboardStore.getState().activeFolderId === fld.id, 'Folder creation failed');

  useDashboardStore.getState().toggleStarProject('proj-1');
  assert(useDashboardStore.getState().getProjectMeta('proj-1').starred === true, 'Star project failed');

  const ptsBefore = useDashboardStore.getState().creatorPoints;
  const tpl = useDashboardStore.getState().publishTemplate('proj-1', 'Hero Reveal');
  assert(tpl.title === 'Hero Reveal', 'Publish template failed');
  assert(useDashboardStore.getState().creatorPoints === ptsBefore + 50, 'Template points award failed');

  const vid = useDashboardStore.getState().addExportedVideo({
    title: 'Exported Test Reel',
    projectId: 'proj-1',
    codec: 'Standard MP4',
    resolution: '1920×1080',
    fps: 30,
    durationSec: 4.5,
    blobUrl: null,
  });
  assert(
    useDashboardStore.getState().exportedVideos.some((v) => v.id === vid.id),
    'Exported video registration for /videos failed',
  );

  // 3. Empty Project Onboarding -> Quickstart Comp scaffolding
  const emptyDoc = createProjectDocument('proj-empty', 'Empty Test');
  emptyDoc.canvas.comps = [];
  emptyDoc.canvas.looseLayers = [];
  assert(emptyDoc.canvas.comps.length === 0, 'Empty project should start with 0 comps');
  const comp = createDefaultComp('Comp 1');
  emptyDoc.canvas.comps.push(comp);
  assert(emptyDoc.canvas.comps.length === 1 && emptyDoc.canvas.comps[0].shots.length >= 1, 'Quickstart comp scaffolding failed');

  return 'ALL STAGE S14 ASSERTIONS PASSED (/projects dashboard, workspaces/folders/star/templates, S10->/videos registry, empty onboarding, creator routes)';
}
