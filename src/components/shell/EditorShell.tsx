import { useEffect, useState, type ReactNode } from 'react';
import { ResizeHandle } from '@/components/shell/ResizeHandle';

export interface EditorShellProps {
  leftSidebar: ReactNode;
  leftBottomDock?: ReactNode;
  centerViewport: ReactNode;
  bottomDock?: ReactNode;
  centerCornerOverlay?: ReactNode;
  rightInspector: ReactNode;
  showLeftSidebar?: boolean;
  showRightSidebar?: boolean;
  showBottomDock?: boolean;
  showCanvas?: boolean;
}

const DEFAULT_LEFT = 224;
const DEFAULT_RIGHT = 256;
const DEFAULT_DOCK = 221;
const STORAGE_KEY = 'raylight.shell.layout';

const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));

function loadSavedLayout(): { left: number; right: number; dock: number } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { left: DEFAULT_LEFT, right: DEFAULT_RIGHT, dock: DEFAULT_DOCK };
    const parsed = JSON.parse(raw) as Partial<{ left: number; right: number; dock: number }>;
    return {
      left: typeof parsed.left === 'number' ? clamp(parsed.left, 180, 420) : DEFAULT_LEFT,
      right: typeof parsed.right === 'number' ? clamp(parsed.right, 220, 420) : DEFAULT_RIGHT,
      dock: typeof parsed.dock === 'number' ? clamp(parsed.dock, 140, 480) : DEFAULT_DOCK,
    };
  } catch {
    return { left: DEFAULT_LEFT, right: DEFAULT_RIGHT, dock: DEFAULT_DOCK };
  }
}

export function EditorShell({
  leftSidebar,
  leftBottomDock,
  centerViewport,
  bottomDock,
  centerCornerOverlay,
  rightInspector,
  showLeftSidebar = true,
  showRightSidebar = true,
  showBottomDock = true,
  showCanvas = true,
}: EditorShellProps) {
  // Measured default geometry from live Raylight shell (1049x626): 224px left, 256px right, 221px bottom dock
  const [initial] = useState(loadSavedLayout);
  const [leftWidth, setLeftWidth] = useState(initial.left);
  const [rightWidth, setRightWidth] = useState(initial.right);
  const [dockHeight, setDockHeight] = useState(initial.dock);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );
  const [mobilePane, setMobilePane] = useState<'canvas' | 'layers' | 'inspector'>('canvas');

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ left: leftWidth, right: rightWidth, dock: dockHeight }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [leftWidth, rightWidth, dockHeight]);

  const isCompact = viewportWidth < 768;
  // On tablet/narrow desktop (768px..1100px), cap sidebar widths so center canvas keeps >= 280px and nothing overflows
  const minCenter = showCanvas ? 280 : 0;
  const availableForSidebars = Math.max(0, viewportWidth - minCenter);
  const rawLeft = showLeftSidebar ? leftWidth : 0;
  const rawRight = showRightSidebar ? rightWidth : 0;
  const sidebarSum = rawLeft + rawRight;
  const scale = sidebarSum > availableForSidebars && sidebarSum > 0 ? availableForSidebars / sidebarSum : 1;
  const effectiveLeftWidth = showLeftSidebar ? Math.max(160, Math.floor(rawLeft * scale)) : 0;
  const effectiveRightWidth = showRightSidebar ? Math.max(200, Math.floor(rawRight * scale)) : 0;

  if (isCompact) {
    return (
      <div className="relative flex h-svh w-screen flex-col overflow-hidden bg-background text-foreground">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {mobilePane === 'layers' && showLeftSidebar ? (
            <aside aria-label="Layers and assets sidebar" className="flex h-full w-full flex-col overflow-hidden bg-sidebar">
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{leftSidebar}</div>
            </aside>
          ) : mobilePane === 'inspector' && showRightSidebar ? (
            <aside aria-label="Inspector sidebar" className="flex h-full w-full flex-col overflow-hidden bg-sidebar">
              {rightInspector}
            </aside>
          ) : (
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
              {showCanvas ? (
                <main className="relative min-h-0 flex-1 overflow-hidden bg-canvas">
                  {centerViewport}
                </main>
              ) : null}
              {showBottomDock && bottomDock ? (
                <section
                  aria-label="Timeline and node graph dock"
                  style={showCanvas ? { height: Math.min(dockHeight, 220) } : undefined}
                  className={
                    showCanvas
                      ? 'relative isolate flex shrink-0 flex-col overflow-hidden border-t border-border bg-sidebar'
                      : 'relative isolate flex min-h-0 flex-1 flex-col overflow-hidden bg-sidebar'
                  }
                >
                  {bottomDock}
                </section>
              ) : null}
              {centerCornerOverlay}
            </div>
          )}
        </div>

        <nav
          aria-label="Mobile workspace switcher"
          className="flex h-10 shrink-0 items-center justify-around border-t border-border bg-sidebar px-2 text-xs"
        >
          {showLeftSidebar ? (
            <button
              type="button"
              onClick={() => setMobilePane('layers')}
              className={`rounded-md px-3 py-1 font-medium ${mobilePane === 'layers' ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`}
            >
              Layers
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setMobilePane('canvas')}
            className={`rounded-md px-3 py-1 font-medium ${mobilePane === 'canvas' ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`}
          >
            Canvas
          </button>
          {showRightSidebar ? (
            <button
              type="button"
              onClick={() => setMobilePane('inspector')}
              className={`rounded-md px-3 py-1 font-medium ${mobilePane === 'inspector' ? 'bg-secondary text-foreground' : 'text-muted-foreground'}`}
            >
              Inspector
            </button>
          ) : null}
        </nav>
      </div>
    );
  }

  return (
    <div className="relative flex h-svh w-screen overflow-hidden bg-background text-foreground">
      {showLeftSidebar ? (
        <aside
          aria-label="Layers and assets sidebar"
          style={{ width: effectiveLeftWidth }}
          className="relative flex h-full shrink-0 flex-col overflow-hidden border-r border-border bg-sidebar"
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{leftSidebar}</div>

          {/* Synchronized Shot-level Left Timeline Gutter aligned with Center Timeline tracks */}
          {showBottomDock && bottomDock && leftBottomDock ? (
            <div
              data-ui="timeline.left-gutter-dock"
              style={showCanvas ? { height: Math.max(80, dockHeight - 60) } : undefined}
              className="relative flex shrink-0 flex-col overflow-hidden border-t border-border bg-sidebar"
            >
              {showCanvas ? (
                <ResizeHandle
                  orientation="horizontal"
                  ariaLabel="Resize timeline"
                  dataUi="timeline.resize"
                  onResizeDelta={(dy) => setDockHeight((h) => clamp(h - dy, 140, 480))}
                  onDoubleClick={() => setDockHeight(DEFAULT_DOCK)}
                  className="absolute left-0 top-0 w-full -translate-y-1/2"
                />
              ) : null}
              {leftBottomDock}
            </div>
          ) : null}

          <ResizeHandle
            orientation="vertical"
            ariaLabel="Resize left sidebar"
            onResizeDelta={(dx) => setLeftWidth((w) => clamp(w + dx, 180, 420))}
            onDoubleClick={() => setLeftWidth(DEFAULT_LEFT)}
            className="absolute right-0 top-0 h-full"
          />
        </aside>
      ) : null}

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {showCanvas ? (
          <main className="relative min-h-0 flex-1 overflow-hidden bg-canvas">
            {centerViewport}
          </main>
        ) : null}

        {showBottomDock && bottomDock ? (
          <section
            aria-label="Timeline and node graph dock"
            style={showCanvas ? { height: dockHeight } : undefined}
            className={
              showCanvas
                ? 'relative isolate flex shrink-0 flex-col overflow-hidden border-t border-border bg-sidebar'
                : 'relative isolate flex min-h-0 flex-1 flex-col overflow-hidden bg-sidebar'
            }
          >
            {showCanvas ? (
              <ResizeHandle
                orientation="horizontal"
                ariaLabel="Resize timeline"
                dataUi="timeline.resize"
                onResizeDelta={(dy) => setDockHeight((h) => clamp(h - dy, 140, 480))}
                onDoubleClick={() => setDockHeight(DEFAULT_DOCK)}
                className="absolute left-0 top-0 w-full -translate-y-1/2"
              />
            ) : null}
            {bottomDock}
          </section>
        ) : null}

        {centerCornerOverlay}
      </div>

      {showRightSidebar ? (
        <aside
          aria-label="Inspector sidebar"
          style={{ width: effectiveRightWidth }}
          className="relative flex h-full shrink-0 flex-col overflow-hidden border-l border-border bg-sidebar"
        >
          <ResizeHandle
            orientation="vertical"
            ariaLabel="Resize sidebar"
            onResizeDelta={(dx) => setRightWidth((w) => clamp(w - dx, 220, 420))}
            onDoubleClick={() => setRightWidth(DEFAULT_RIGHT)}
            className="absolute left-0 top-0 h-full"
          />
          {rightInspector}
        </aside>
      ) : null}
    </div>
  );
}
