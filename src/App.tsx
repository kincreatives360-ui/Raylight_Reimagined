import { Suspense, lazy } from 'react';
import { Toaster } from '@/components/ui/Toaster';
import { TooltipProvider } from '@/components/ui/Tooltip';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { RouterProvider, useRouter } from '@/router';
import { EditorRoute } from '@/routes/EditorRoute';

const ProjectsDashboard = lazy(() =>
  import('@/routes/ProjectsDashboard').then((m) => ({ default: m.ProjectsDashboard })),
);
const VideosRoute = lazy(() =>
  import('@/routes/VideosRoute').then((m) => ({ default: m.VideosRoute })),
);
const TemplatesRoute = lazy(() =>
  import('@/routes/TemplatesRoute').then((m) => ({ default: m.TemplatesRoute })),
);
const SoundsRoute = lazy(() =>
  import('@/routes/SoundsRoute').then((m) => ({ default: m.SoundsRoute })),
);
const ReferralsRoute = lazy(() =>
  import('@/routes/ReferralsRoute').then((m) => ({ default: m.ReferralsRoute })),
);
const PointsRoute = lazy(() =>
  import('@/routes/PointsRoute').then((m) => ({ default: m.PointsRoute })),
);

function RouteFallback() {
  return (
    <div className="flex h-svh w-screen items-center justify-center bg-background text-xs text-muted-foreground">
      Loading Raylight...
    </div>
  );
}

function RouteSwitch() {
  const { route } = useRouter();
  if (route.kind === 'editor') {
    return <EditorRoute projectId={route.projectId} initialView={route.initialView} />;
  }
  return (
    <Suspense fallback={<RouteFallback />}>
      {route.kind === 'projects' ? (
        <ProjectsDashboard />
      ) : route.kind === 'videos' ? (
        <VideosRoute />
      ) : route.kind === 'templates' ? (
        <TemplatesRoute />
      ) : route.kind === 'sounds' ? (
        <SoundsRoute />
      ) : route.kind === 'referrals' ? (
        <ReferralsRoute />
      ) : (
        <PointsRoute />
      )}
    </Suspense>
  );
}

export function App() {
  return (
    <ThemeProvider defaultTheme="dark">
      <TooltipProvider delayDuration={300}>
        <RouterProvider>
          <RouteSwitch />
          <Toaster />
        </RouterProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}
