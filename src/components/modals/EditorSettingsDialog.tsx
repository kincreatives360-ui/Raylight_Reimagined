import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Select } from '@/components/ui/Select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { useEditorSettingsStore } from '@/stores/editor-settings-store';
import { useWebGLStore } from '@/stores/webgl-store';

export interface EditorSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Exact 4-tab Raylight Editor Settings dialog: Canvas, Timeline, Panels, Iris.
 */
export function EditorSettingsDialog({ open, onOpenChange }: EditorSettingsDialogProps) {
  const previewResolution = useWebGLStore((s) => s.previewResolution);
  const setPreviewResolution = useWebGLStore((s) => s.setPreviewResolution);
  const rendererEngine = useWebGLStore((s) => s.rendererEngine);
  const setRendererEngine = useWebGLStore((s) => s.setRendererEngine);
  const activeBackend = useWebGLStore((s) => s.activeBackend);
  const webglHardwareClass = useWebGLStore((s) => s.webglHardwareClass);
  const gpuTier = useWebGLStore((s) => s.gpuTier);
  const gpuDeviceClass = useWebGLStore((s) => s.gpuDeviceClass);
  const toolbarPosition = useWebGLStore((s) => s.toolbarPosition);
  const setToolbarPosition = useWebGLStore((s) => s.setToolbarPosition);
  const showRulers = useWebGLStore((s) => s.showRulers);
  const toggleFlag = useWebGLStore((s) => s.toggleFlag);

  const settings = useEditorSettingsStore();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md space-y-4 text-xs">
        <DialogHeader>
          <DialogTitle>Editor settings</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="canvas">
          <TabsList className="w-full">
            <TabsTrigger value="canvas" className="flex-1">Canvas</TabsTrigger>
            <TabsTrigger value="timeline" className="flex-1">Timeline</TabsTrigger>
            <TabsTrigger value="panels" className="flex-1">Panels</TabsTrigger>
            <TabsTrigger value="iris" className="flex-1">Iris</TabsTrigger>
          </TabsList>

          {/* Tab 1: Canvas */}
          <TabsContent value="canvas" className="mt-3 space-y-3">
            <div className="flex items-center justify-between">
              <span>Preview resolution</span>
              <div className="flex gap-1">
                {(['auto', 'full', 'half', 'quarter'] as const).map((r) => (
                  <Button key={r} size="xs" variant={previewResolution === r ? 'primary' : 'secondary'} onClick={() => setPreviewResolution(r)} className="capitalize">
                    {r}
                  </Button>
                ))}
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground">Auto adjusts preview resolution to the GPU tier. The tier also caps device pixel ratio for both renderers.</p>
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <span>Renderer</span>
                <span className="text-[10px] text-muted-foreground">
                  {activeBackend.toUpperCase()}
                  {webglHardwareClass ? ` · ${webglHardwareClass}` : ''}
                  {gpuTier ? ` · ${gpuTier} (${gpuDeviceClass ?? 'auto'})` : ''}
                </span>
              </div>
              <div className="flex gap-1">
                <Button size="xs" variant={rendererEngine === 'current' ? 'primary' : 'secondary'} onClick={() => setRendererEngine('current')}>Current</Button>
                  <Button size="xs" variant={rendererEngine === 'new-engine' ? 'primary' : 'secondary'} onClick={() => setRendererEngine('new-engine')}>WebGPU / TSL · Experimental</Button>
              </div>
            </div>
            {rendererEngine === 'new-engine' ? (
              <p className="text-[10px] text-muted-foreground">
                  Experimental TSL rendering includes the adjustment and grading stack. Visual parity is still being validated. WebGL is used if native rendering fails.
              </p>
            ) : null}
            <div className="flex items-center justify-between">
              <span>Toolbar position</span>
              <div className="flex gap-1">
                <Button size="xs" variant={toolbarPosition === 'bottom' ? 'primary' : 'secondary'} onClick={() => setToolbarPosition('bottom')}>Bottom</Button>
                <Button size="xs" variant={toolbarPosition === 'left' ? 'primary' : 'secondary'} onClick={() => setToolbarPosition('left')}>Left</Button>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span>Rulers</span>
              <Button size="xs" variant={showRulers ? 'primary' : 'secondary'} onClick={() => toggleFlag('showRulers')}>
                {showRulers ? 'Shown' : 'Hidden'}
              </Button>
            </div>
          </TabsContent>

          {/* Tab 2: Timeline */}
          <TabsContent value="timeline" className="mt-3 space-y-3">
            <div className="flex items-center justify-between">
              <span>Time</span>
              <div className="flex gap-1">
                <Button size="xs" variant={settings.timeFormat === 'seconds' ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('timeFormat', 'seconds')}>Seconds</Button>
                <Button size="xs" variant={settings.timeFormat === 'frames' ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('timeFormat', 'frames')}>Frames</Button>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span>Block labels</span>
              <div className="flex gap-1">
                <Button size="xs" variant={settings.blockLabels === 'hidden' ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('blockLabels', 'hidden')}>Hidden</Button>
                <Button size="xs" variant={settings.blockLabels === 'shown' ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('blockLabels', 'shown')}>Shown</Button>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span>Block curves</span>
              <div className="flex gap-1">
                {(['shown', 'hover', 'hidden'] as const).map((m) => (
                  <Button key={m} size="xs" variant={settings.blockCurves === m ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('blockCurves', m)} className="capitalize">
                    {m === 'hover' ? 'On hover' : m}
                  </Button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span>Follow playhead</span>
              <div className="flex gap-1">
                <Button size="xs" variant={settings.followPlayhead === 'follow' ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('followPlayhead', 'follow')}>Follow</Button>
                <Button size="xs" variant={settings.followPlayhead === 'stay-put' ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('followPlayhead', 'stay-put')}>Stay put</Button>
              </div>
            </div>
          </TabsContent>

          {/* Tab 3: Panels */}
          <TabsContent value="panels" className="mt-3 space-y-3">
            <div className="flex items-center justify-between">
              <span>Field labels</span>
              <div className="flex gap-1">
                <Button size="xs" variant={settings.fieldLabels === 'shown' ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('fieldLabels', 'shown')}>Shown</Button>
                <Button size="xs" variant={settings.fieldLabels === 'hidden' ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('fieldLabels', 'hidden')}>Hidden</Button>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span>Jump to layer on select</span>
              <Button size="xs" variant={settings.jumpToLayerOnSelect ? 'primary' : 'secondary'} onClick={() => settings.updateSetting('jumpToLayerOnSelect', !settings.jumpToLayerOnSelect)}>
                {settings.jumpToLayerOnSelect ? 'On' : 'Off'}
              </Button>
            </div>
          </TabsContent>

          {/* Tab 4: Iris */}
          <TabsContent value="iris" className="mt-3 space-y-3">
            <div className="rounded-md border border-border bg-secondary/50 p-2.5 text-[11px]">
              <div className="font-semibold text-foreground">{settings.irisStarterRemaining} of 50 starter Iris edits left</div>
              <p className="mt-1 text-muted-foreground">
                After your edits, Iris guesses your next one. Tab previews it, Tab again keeps it, Esc dismisses it.
              </p>
            </div>
            <div className="flex items-center justify-between">
              <span>How often</span>
              <Select
                ariaLabel="Iris frequency"
                value={settings.irisFrequency}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: 'rarely', label: 'Rarely' },
                  { value: 'sometimes', label: 'Sometimes' },
                  { value: 'often', label: 'Often' },
                ]}
                onValueChange={(val) =>
                  settings.updateSetting('irisFrequency', val as 'off' | 'rarely' | 'sometimes' | 'often')
                }
                align="end"
                className="h-6 w-28"
              />
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
