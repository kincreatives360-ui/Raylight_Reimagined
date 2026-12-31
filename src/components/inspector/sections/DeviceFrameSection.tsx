import { ALL_STAGING_PRESETS } from '@/engine/actors/StagingActor';
import { ALL_DEVICE_FRAME_MODELS } from '@/engine/assets/devices/device-specs';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import type { DeviceFrameModel, LayerNode, StagingPreset } from '@/model/project-document';

export interface DeviceFrameSectionProps {
  layer: LayerNode;
  onBeginTx: (label: string) => void;
  onEndTx: (commit: boolean) => void;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

export function DeviceFrameSection({ layer, onBeginTx, onEndTx, onUpdateLayer }: DeviceFrameSectionProps) {
  const frame = layer.deviceFrame;
  if (!frame) return null;

  return (
    <div className="space-y-3 border-b border-border pb-3">
      {/* Frame Header */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-foreground">Frame</span>
          <Button
            data-ui="sidebar.frame.add-device"
            size="xs"
            variant="ghost"
            onClick={() =>
              onUpdateLayer('Toggle device frame', (l) => {
                if (l.deviceFrame) l.deviceFrame.enabled = !l.deviceFrame.enabled;
              })
            }
            className="h-5 px-1.5 text-[10px]"
          >
            {frame.enabled ? 'Disable Frame' : 'Add device frame'}
          </Button>
        </div>

        {frame.enabled ? (
          <div className="space-y-2">
            {/* All 8 Device Models */}
            <Select
              ariaLabel="Device frame model"
              value={frame.model}
              options={ALL_DEVICE_FRAME_MODELS}
              onValueChange={(val) =>
                onUpdateLayer('Change device frame', (l) => {
                  if (l.deviceFrame) l.deviceFrame.model = val as DeviceFrameModel;
                })
              }
              className="h-6"
            />

            <ColorRow
              hex={frame.color ?? '232428'}
              onChangeHex={(hex) =>
                onUpdateLayer('Frame color', (l) => {
                  if (l.deviceFrame) l.deviceFrame.color = hex;
                })
              }
            />

            {/* Screen Settings Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <Button size="xs" variant="secondary" className="w-full justify-between">
                  <span>Screen settings</span>
                  <span className="capitalize text-muted-foreground">{frame.screenFit}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 space-y-2.5 p-2.5 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] text-muted-foreground">Fit</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['stretch', 'fill', 'wallpaper'] as const).map((fit) => (
                      <Button
                        key={fit}
                        size="xs"
                        variant={frame.screenFit === fit ? 'primary' : 'secondary'}
                        onClick={() =>
                          onUpdateLayer('Screen fit', (l) => {
                            if (l.deviceFrame) l.deviceFrame.screenFit = fit;
                          })
                        }
                        className="capitalize"
                      >
                        {fit}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span>Status bar</span>
                  <Switch
                    checked={frame.statusBar}
                    onCheckedChange={(v) =>
                      onUpdateLayer('Toggle status bar', (l) => {
                        if (l.deviceFrame) l.deviceFrame.statusBar = v;
                      })
                    }
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Home bar</span>
                  <Switch
                    checked={frame.homeBar}
                    onCheckedChange={(v) =>
                      onUpdateLayer('Toggle home bar', (l) => {
                        if (l.deviceFrame) l.deviceFrame.homeBar = v;
                      })
                    }
                  />
                </div>
              </PopoverContent>
            </Popover>

            {/* Gloss & Reflection */}
            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Gloss &amp; reflection</label>
              <div className="grid grid-cols-2 gap-1.5">
                <NumberField
                  prefix="G"
                  unit="%"
                  value={frame.gloss}
                  min={0}
                  max={100}
                  onScrubStart={() => onBeginTx('Frame gloss')}
                  onScrubEnd={onEndTx}
                  onChange={(gloss) =>
                    onUpdateLayer('Frame gloss', (l) => {
                      if (l.deviceFrame) l.deviceFrame.gloss = gloss;
                    })
                  }
                />
                <NumberField
                  prefix="R"
                  unit="%"
                  value={frame.reflection}
                  min={0}
                  max={100}
                  onScrubStart={() => onBeginTx('Frame reflection')}
                  onScrubEnd={onEndTx}
                  onChange={(reflection) =>
                    onUpdateLayer('Frame reflection', (l) => {
                      if (l.deviceFrame) l.deviceFrame.reflection = reflection;
                    })
                  }
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Staging (Desk / Studio / Hand) */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-foreground">Staging</span>
        <div className="grid grid-cols-4 gap-1">
          <Button
            size="xs"
            variant={!layer.staging ? 'primary' : 'secondary'}
            onClick={() => onUpdateLayer('Remove staging', (l) => { l.staging = null; })}
          >
            None
          </Button>
          {ALL_STAGING_PRESETS.map((preset: StagingPreset) => (
            <Button
              key={preset}
              data-ui="sidebar.staging.add"
              size="xs"
              variant={layer.staging === preset ? 'primary' : 'secondary'}
              onClick={() => onUpdateLayer(`Stage ${preset}`, (l) => { l.staging = preset; })}
            >
              {preset}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
