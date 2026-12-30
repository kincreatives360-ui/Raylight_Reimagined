import { useEffect } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';

export interface EmptyOnboardingProps {
  onDrawComp: () => void;
  onQuickstart: () => void;
  onImportAep: () => void;
  onDrawScreen: () => void;
  onImportFigma: () => void;
  onSetupAgents: () => void;
}

/**
 * Empty Project Onboarding Canvas (`Video` & `Screens` Quickstarts + Right-Sidebar MCP Card)
 * rendered when `/editor/:uuid` has 0 Comps and 0 Screens (Stage S14 F-101).
 */
export function EmptyOnboarding({
  onDrawComp,
  onQuickstart,
  onImportAep,
  onDrawScreen,
  onImportFigma,
  onSetupAgents,
}: EmptyOnboardingProps) {
  // Keyboard shortcuts: F -> Draw a comp, Alt+F (⌥F) -> Draw a screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey) return;
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (e.altKey) onDrawScreen();
        else onDrawComp();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDrawComp, onDrawScreen]);

  return (
    <div
      data-ui="canvas.empty-onboarding"
      className="flex h-full w-full items-center justify-center bg-[#18181b] p-8 text-xs text-foreground"
    >
      <div className="grid w-full max-w-4xl grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
        {/* Center Onboarding Options */}
        <div className="space-y-6 rounded-xl border border-border bg-card/85 p-6 shadow-2xl">
          <div>
            <h2 className="text-base font-semibold text-foreground">Start creating</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Draw a 3D composition, launch a guided quickstart, or import existing assets.
            </p>
          </div>

          {/* Video Section */}
          <div className="space-y-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Video
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                data-ui="onboarding.draw-comp"
                onClick={onDrawComp}
                className="flex cursor-pointer flex-col items-start gap-2 rounded-lg border border-border bg-secondary/40 p-3.5 text-left transition-colors hover:border-primary hover:bg-primary/10"
              >
                <div className="flex w-full items-center justify-between">
                  <Icon name="shot" size={16} className="text-primary" />
                  <kbd className="rounded-xs bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    F
                  </kbd>
                </div>
                <div className="font-medium text-foreground">Draw a comp</div>
                <div className="text-[11px] text-muted-foreground">Blank 1920×1080 3D stage</div>
              </button>

              <button
                type="button"
                data-ui="onboarding.quickstart"
                onClick={onQuickstart}
                className="flex cursor-pointer flex-col items-start gap-2 rounded-lg border border-border bg-secondary/40 p-3.5 text-left transition-colors hover:border-primary hover:bg-primary/10"
              >
                <Icon name="animate" size={16} className="text-primary" />
                <div className="font-medium text-foreground">Quickstart</div>
                <div className="text-[11px] text-muted-foreground">Scaffold Comp 1 with motion</div>
              </button>

              <button
                type="button"
                data-ui="onboarding.import-aep"
                onClick={onImportAep}
                className="flex cursor-pointer flex-col items-start gap-2 rounded-lg border border-border bg-secondary/40 p-3.5 text-left transition-colors hover:border-primary hover:bg-primary/10"
              >
                <div className="flex w-full items-center justify-between">
                  <Icon name="share" size={16} className="text-primary" />
                  <Badge variant="muted">Beta</Badge>
                </div>
                <div className="font-medium text-foreground">Import from After Effects</div>
                <div className="text-[11px] text-muted-foreground">Load .aep project or zip</div>
              </button>
            </div>
          </div>

          {/* Screens Section */}
          <div className="space-y-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Screens
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                data-ui="onboarding.draw-screen"
                onClick={onDrawScreen}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-secondary/40 p-3.5 text-left transition-colors hover:border-primary hover:bg-primary/10"
              >
                <div>
                  <div className="font-medium text-foreground">Draw a screen</div>
                  <div className="text-[11px] text-muted-foreground">Interactive UI screen frame</div>
                </div>
                <kbd className="rounded-xs bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  ⌥F
                </kbd>
              </button>

              <button
                type="button"
                data-ui="onboarding.import-figma"
                onClick={() => {
                  onImportFigma();
                  toast.info('Imported starter Figma frame onto canvas');
                }}
                className="flex cursor-pointer items-center justify-between rounded-lg border border-border bg-secondary/40 p-3.5 text-left transition-colors hover:border-primary hover:bg-primary/10"
              >
                <div>
                  <div className="font-medium text-foreground">Import from Figma</div>
                  <div className="text-[11px] text-muted-foreground">Bring frames & layers in</div>
                </div>
                <Icon name="frame" size={14} className="text-muted-foreground" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Card: Bring agents to Raylight (/mcp) */}
        <aside
          data-ui="onboarding.mcp-card"
          className="flex flex-col justify-between rounded-xl border border-border bg-sidebar p-5"
        >
          <div className="space-y-3">
            <Badge variant="primary">MCP · Agents</Badge>
            <h3 className="text-sm font-semibold text-foreground">Bring agents to Raylight</h3>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Connect external AI agents via Model Context Protocol (`/mcp`) to create comps, animate 3D layers, and export reels directly from your IDE.
            </p>
          </div>
          <Button
            data-ui="onboarding.setup-agents"
            size="sm"
            variant="secondary"
            onClick={onSetupAgents}
            className="mt-4 w-full justify-between"
          >
            <span>Set up agents</span>
            <span className="font-mono text-[10px] text-muted-foreground">/mcp →</span>
          </Button>
        </aside>
      </div>
    </div>
  );
}
