import { toast } from 'sonner';
import { InspectorRouter } from '@/components/inspector/InspectorRouter';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import type { CompNode } from '@/model/project-document';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { useWebGLStore } from '@/stores/webgl-store';

export interface InspectorShellProps {
  comp: CompNode | null;
  inComp: boolean;
  showFrameRate: boolean;
  showKeyframes: boolean;
  exportAriaLabel: 'Export image' | 'Export project';
  onOpenShare: () => void;
  onOpenExport: () => void;
  onOpenSettings?: () => void;
}

export function InspectorShell({
  comp,
  inComp,
  showFrameRate,
  showKeyframes,
  exportAriaLabel,
  onOpenShare,
  onOpenExport,
  onOpenSettings,
}: InspectorShellProps) {
  const canvasZoom = useEditorUIStore((s) => s.canvasZoom);
  const setCanvasZoom = useEditorUIStore((s) => s.setCanvasZoom);
  const selectedShotId = useEditorUIStore((s) => s.selectedShotId);
  const selectedLayerIds = useEditorUIStore((s) => s.selectedLayerIds);
  const selectedRoom = useEditorUIStore((s) => s.selectedRoom);
  const selectedLightId = useEditorUIStore((s) => s.selectedLightId);
  const selectedCameraMoveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const inspectorTab = useEditorUIStore((s) => s.inspectorTab);
  const setInspectorTab = useEditorUIStore((s) => s.setInspectorTab);
  const showPixelGrid = useWebGLStore((s) => s.showPixelGrid);
  const snapToPixelGrid = useWebGLStore((s) => s.snapToPixelGrid);
  const showLayoutGuides = useWebGLStore((s) => s.showLayoutGuides);
  const toggleFlag = useWebGLStore((s) => s.toggleFlag);

  const showModeTabs =
    inComp &&
    showKeyframes &&
    !selectedCameraMoveId &&
    (Boolean(selectedShotId) || selectedLayerIds.length > 0 || selectedRoom || Boolean(selectedLightId));

  return (
    <div className="flex h-full flex-col">
      {/* 40px Inspector Topbar: Account, Zoom (overview), Share, Export */}
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              data-ui="topbar.user-menu.open"
              variant="secondary"
              size="icon-sm"
              aria-label="Account"
              className="rounded-full"
            >
              d
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <div className="px-2 py-1 text-[10px] text-muted-foreground">Account (you)</div>
            <DropdownMenuSeparator />
            <DropdownMenuItem data-ui="topbar.user-menu.profile" onSelect={() => toast.info('My profile')}>
              My profile
            </DropdownMenuItem>
            <DropdownMenuItem
              data-ui="topbar.user-menu.settings"
              onSelect={() => (onOpenSettings ? onOpenSettings() : toast.info('Settings'))}
            >
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem data-ui="topbar.user-menu.billing" onSelect={() => toast.info('Billing')}>
              Billing
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem data-ui="topbar.user-menu.send-feedback" onSelect={() => toast.info('Send feedback')}>
              Send feedback
            </DropdownMenuItem>
            <DropdownMenuItem data-ui="topbar.user-menu.discord" onSelect={() => toast.info('Join the Discord')}>
              Join the Discord
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem data-ui="topbar.user-menu.sign-out" onSelect={() => toast.info('Sign out')}>
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="flex items-center gap-1.5">
          {!inComp ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  data-ui="sidebar.zoom.menu"
                  variant="outline"
                  size="xs"
                  aria-label="Canvas zoom"
                  className="h-6 px-1.5 font-mono text-[11px]"
                >
                  {Math.round(canvasZoom * 100)} %
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onSelect={() => setCanvasZoom(canvasZoom * 1.25)}>
                  <span>Zoom in</span>
                  <span className="font-mono text-[10px] text-muted-foreground">⌘+</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setCanvasZoom(canvasZoom / 1.25)}>
                  <span>Zoom out</span>
                  <span className="font-mono text-[10px] text-muted-foreground">⌘−</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setCanvasZoom(0.2)}>
                  <span>Overview (20%)</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setCanvasZoom(0.5)}>
                  <span>Zoom to 50%</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setCanvasZoom(1)}>
                  <span>Zoom to 100%</span>
                  <span className="font-mono text-[10px] text-muted-foreground">⌘0</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setCanvasZoom(2)}>
                  <span>Zoom to 200%</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  data-ui="sidebar.zoom.pixel-grid"
                  onSelect={() => toggleFlag('showPixelGrid')}
                >
                  <span>{showPixelGrid ? '✓ ' : ''}Pixel grid</span>
                  <span className="font-mono text-[10px] text-muted-foreground">⇧&apos;</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  data-ui="sidebar.zoom.snap-pixel-grid"
                  onSelect={() => toggleFlag('snapToPixelGrid')}
                >
                  <span>{snapToPixelGrid ? '✓ ' : ''}Snap to pixel grid</span>
                  <span className="font-mono text-[10px] text-muted-foreground">⇧⌘&apos;</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  data-ui="sidebar.zoom.layout-guides"
                  onSelect={() => toggleFlag('showLayoutGuides')}
                >
                  <span>{showLayoutGuides ? '✓ ' : ''}Layout guides</span>
                  <span className="font-mono text-[10px] text-muted-foreground">⇧G</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          <Button data-ui="share.open" variant="ghost" size="icon-sm" aria-label="Share project" onClick={onOpenShare}>
            <Icon name="share" size={14} />
          </Button>
          <Button data-ui="export.open" variant="primary" size="sm" aria-label={exportAriaLabel} onClick={onOpenExport}>
            Export
          </Button>
        </div>
      </div>

      {/* Design | Animate Tablist */}
      {showModeTabs ? (
        <div role="tablist" className="flex h-9 shrink-0 items-center gap-1 border-b border-border px-3">
          <Button
            role="tab"
            data-ui="sidebar.tab.design"
            variant={inspectorTab === 'design' ? 'secondary' : 'ghost'}
            size="xs"
            aria-selected={inspectorTab === 'design'}
            aria-pressed={inspectorTab === 'design'}
            onClick={() => setInspectorTab('design')}
            className="h-6 rounded-md px-2.5 text-[11px]"
          >
            Design
          </Button>
          <Button
            role="tab"
            data-ui="sidebar.tab.animate"
            variant={inspectorTab === 'animate' ? 'secondary' : 'ghost'}
            size="xs"
            aria-selected={inspectorTab === 'animate'}
            aria-pressed={inspectorTab === 'animate'}
            onClick={() => setInspectorTab('animate')}
            className="h-6 rounded-md px-2.5 text-[11px]"
          >
            Animate
          </Button>
        </div>
      ) : null}

      <ScrollArea className="min-h-0 min-w-0 flex-1 overflow-x-hidden">
        <div className="min-w-0 p-3">
          {comp ? (
            <InspectorRouter
              comp={comp}
              inComp={inComp}
              showFrameRate={showFrameRate}
              showKeyframes={showKeyframes}
              onOpenExport={onOpenExport}
            />
          ) : null}
        </div>
      </ScrollArea>
    </div>
  );
}
