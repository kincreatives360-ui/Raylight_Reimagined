import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type WorkspaceId = 'canvas' | 'agents' | 'generate' | 'audio' | 'footage';

export type AppRoute =
  | { kind: 'projects' }
  | { kind: 'editor'; projectId: string; initialView?: WorkspaceId }
  | { kind: 'videos' }
  | { kind: 'templates' }
  | { kind: 'sounds' }
  | { kind: 'referrals' }
  | { kind: 'points' };

interface RouterContextValue {
  route: AppRoute;
  pathname: string;
  search: string;
  navigate: (to: string, opts?: { replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function parseRoute(pathname: string, search: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const editorMatch = clean.match(/^\/editor\/([^/]+)$/);
  if (editorMatch) {
    const params = new URLSearchParams(search);
    const view = params.get('view');
    const initialView: WorkspaceId | undefined =
      view === 'agents' || view === 'generate' || view === 'audio' || view === 'footage'
        ? view
        : undefined;
    return { kind: 'editor', projectId: editorMatch[1], initialView };
  }
  if (clean === '/projects') return { kind: 'projects' };
  if (clean === '/videos') return { kind: 'videos' };
  if (clean === '/templates') return { kind: 'templates' };
  if (clean === '/sounds') return { kind: 'sounds' };
  if (clean === '/referrals') return { kind: 'referrals' };
  if (clean === '/points') return { kind: 'points' };
  // Default boot directly into editor for Stage S00 verification
  return { kind: 'editor', projectId: 'default-comp' };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));

  useEffect(() => {
    const onPopState = () => {
      setLoc({ pathname: window.location.pathname, search: window.location.search });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, opts?: { replace?: boolean }) => {
    if (opts?.replace) window.history.replaceState(null, '', to);
    else window.history.pushState(null, '', to);
    const url = new URL(to, window.location.origin);
    setLoc({ pathname: url.pathname, search: url.search });
  }, []);

  const route = parseRoute(loc.pathname, loc.search);

  return (
    <RouterContext.Provider value={{ route, pathname: loc.pathname, search: loc.search, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider');
  return ctx;
}
