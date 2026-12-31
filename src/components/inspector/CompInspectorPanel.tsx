import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { NumberField } from '@/components/ui/NumberField';
import { Select } from '@/components/ui/Select';
import { ALL_BACKGROUND_SHADERS, getBackgroundShader } from '@/engine/shaders/backgrounds';
import type { BackgroundShaderId, CompNode, CompPresetId, FrameRate } from '@/model/project-document';
import { useRouter } from '@/router';
import { useDocumentStore } from '@/stores/document-store';
import { useWebGLStore } from '@/stores/webgl-store';

export const COMP_PRESETS: ReadonlyArray<{ id: CompPresetId; w: number; h: number }> = [
  { id: 'Square (1:1)', w: 1080, h: 1080 },
  { id: 'Landscape', w: 1920, h: 1080 },
  { id: 'Portrait', w: 1080, h: 1920 },
  { id: 'HD', w: 1280, h: 720 },
  { id: '4K', w: 3840, h: 2160 },
  { id: 'Social card', w: 1200, h: 630 },
  { id: 'Instagram post', w: 1080, h: 1080 },
  { id: 'Instagram portrait', w: 1080, h: 1350 },
  { id: 'Story', w: 1080, h: 1920 },
  { id: 'X post', w: 1600, h: 900 },
  { id: 'X header', w: 1500, h: 500 },
  { id: 'YouTube thumbnail', w: 1280, h: 720 },
  { id: 'Product Hunt gallery', w: 1270, h: 760 },
  { id: 'App Store screenshot', w: 1290, h: 2796 },
] as const;

export const FRAME_RATES: readonly { fps: FrameRate; label: string }[] = [
  { fps: 24, label: '24 fps (film)' },
  { fps: 25, label: '25 fps' },
  { fps: 30, label: '30 fps' },
  { fps: 50, label: '50 fps' },
  { fps: 60, label: '60 fps (smooth)' },
] as const;

export interface CompInspectorPanelProps {
  comp: CompNode;
  inComp: boolean;
  showFrameRate: boolean;
  showKeyframes: boolean;
}

export function CompInspectorPanel({
  comp,
  inComp,
  showFrameRate,
  showKeyframes,
}: CompInspectorPanelProps) {
  const { navigate } = useRouter();
  const mutate = useDocumentStore((s) => s.mutate);
  const beginTransaction = useDocumentStore((s) => s.beginTransaction);
  const commitTransaction = useDocumentStore((s) => s.commitTransaction);
  const abortTransaction = useDocumentStore((s) => s.abortTransaction);
  const showLayoutGuides = useWebGLStore((s) => s.showLayoutGuides);
  const layoutGridSize = useWebGLStore((s) => s.layoutGridSize);
  const setLayoutGridSize = useWebGLStore((s) => s.setLayoutGridSize);
  const toggleFlag = useWebGLStore((s) => s.toggleFlag);

  const updateComp = (label: string, fn: (c: CompNode) => void) => {
    mutate(label, (draft) => {
      const target = draft.canvas.comps.find((c) => c.id === comp.id);
      if (target) fn(target);
    });
  };

  const bgHex = comp.background.type === 'color' ? comp.background.hex : '000102';
  const activeShaderDef =
    comp.background.type === 'shader' ? getBackgroundShader(comp.background.shaderId) : null;

  return (
    <div className="space-y-4 text-xs">
      <div className="font-semibold text-foreground">Comp</div>

      <div className="space-y-1.5">
        <label className="text-[11px] text-muted-foreground">Name</label>
        <Input
          data-ui="sidebar.project-settings.comp-name"
          value={comp.name}
          onChange={(e) => updateComp('Rename comp', (c) => { c.name = e.target.value; })}
        />
      </div>

      {!inComp ? (
        <div className="space-y-1.5">
          <label className="text-[11px] text-muted-foreground">Position</label>
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField
              prefix="X"
              value={comp.canvasPosition.x}
              onChange={(x) => updateComp('Move comp X', (c) => { c.canvasPosition.x = x; })}
            />
            <NumberField
              prefix="Y"
              value={comp.canvasPosition.y}
              onChange={(y) => updateComp('Move comp Y', (c) => { c.canvasPosition.y = y; })}
            />
          </div>
        </div>
      ) : null}

      {/* 14 Observed Comp Presets */}
      <div className="space-y-1.5">
        <label className="text-[11px] text-muted-foreground">Preset</label>
        <Select
          ariaLabel="Comp preset"
          value={comp.preset}
          options={COMP_PRESETS.map((p) => ({
            value: p.id,
            label:
              p.id === 'Landscape'
                ? 'Landscape 16:9'
                : p.id === 'Portrait'
                  ? 'Portrait 9:16'
                  : p.id,
          }))}
          onValueChange={(val) => {
            const preset = COMP_PRESETS.find((p) => p.id === val);
            if (!preset) return;
            updateComp(`Preset ${preset.id}`, (c) => {
              c.preset = preset.id;
              c.width = preset.w;
              c.height = preset.h;
            });
          }}
          className="h-6"
        />
      </div>

      {/* Size W/H + Inline Lock Aspect Ratio (matches raylight.app) */}
      <div className="space-y-1.5">
        <label className="text-[11px] text-muted-foreground">Size</label>
        <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-1.5">
          <NumberField
            prefix="W"
            value={comp.width}
            min={64}
            max={7680}
            onScrubStart={() => beginTransaction('Resize W')}
            onScrubEnd={(ok) => (ok ? commitTransaction() : abortTransaction())}
            onChange={(w) =>
              updateComp('Resize W', (c) => {
                if (c.aspectLocked && c.width > 0) {
                  const ratio = c.height / c.width;
                  c.height = Math.min(4320, Math.max(64, Math.round(w * ratio)));
                }
                c.width = w;
              })
            }
          />
          <NumberField
            prefix="H"
            value={comp.height}
            min={64}
            max={4320}
            onScrubStart={() => beginTransaction('Resize H')}
            onScrubEnd={(ok) => (ok ? commitTransaction() : abortTransaction())}
            onChange={(h) =>
              updateComp('Resize H', (c) => {
                if (c.aspectLocked && c.height > 0) {
                  const ratio = c.width / c.height;
                  c.width = Math.min(7680, Math.max(64, Math.round(h * ratio)));
                }
                c.height = h;
              })
            }
          />
          <Button
            size="icon-sm"
            variant={comp.aspectLocked ? 'primary' : 'ghost'}
            aria-label="Lock aspect ratio"
            aria-pressed={comp.aspectLocked}
            onClick={() => updateComp('Toggle aspect lock', (c) => { c.aspectLocked = !c.aspectLocked; })}
          >
            <Icon name="link" size={12} />
          </Button>
        </div>
      </div>

      {/* 5 Observed Frame Rates (hidden in Design mode) */}
      {showFrameRate ? (
        <div className="space-y-1.5">
          <label className="text-[11px] text-muted-foreground">Frame Rate</label>
          <Select
            ariaLabel="Frame Rate"
            value={String(comp.fps)}
            options={FRAME_RATES.map((r) => ({ value: String(r.fps), label: r.label }))}
            onValueChange={(val) =>
              updateComp('Change FPS', (c) => {
                c.fps = Number(val) as FrameRate;
              })
            }
            className="h-6"
          />
        </div>
      ) : null}

      {/* Camera Lens F mm */}
      {inComp ? (
        <div className="space-y-1.5">
          <label className="text-[11px] text-muted-foreground">Lens</label>
          <NumberField
            prefix="F"
            unit="mm"
            value={comp.lensMm}
            min={12}
            max={200}
            showKeyframe={showKeyframes}
            onScrubStart={() => beginTransaction('Adjust Lens')}
            onScrubEnd={(ok) => (ok ? commitTransaction() : abortTransaction())}
            onChange={(mm) => updateComp('Adjust Lens', (c) => { c.lensMm = mm; })}
          />
        </div>
      ) : null}

      {/* Background: Color | Image | Shader (18 Shaders + Uniform Scrubbers) */}
      <div className="space-y-2">
        <label className="text-[11px] text-muted-foreground">Background</label>
        <div className="grid grid-cols-3 gap-0.5 rounded-md bg-secondary/70 p-0.5">
          {(['color', 'image', 'shader'] as const).map((bgType) => (
            <Button
              key={bgType}
              variant="ghost"
              size="xs"
              aria-pressed={comp.background.type === bgType}
              onClick={() =>
                updateComp(`Background ${bgType}`, (c) => {
                  if (bgType === 'color') c.background = { type: 'color', hex: bgHex };
                  else if (bgType === 'image') c.background = { type: 'image', assetId: '' };
                  else c.background = { type: 'shader', shaderId: 'Silk', params: { speed: 1 } };
                })
              }
              className="h-5 capitalize text-[11px]"
            >
              {bgType}
            </Button>
          ))}
        </div>

        {comp.background.type === 'color' ? (
          <ColorRow
            hex={bgHex}
            showKeyframe={showKeyframes}
            onChangeHex={(hex) => updateComp('Background color', (c) => { c.background = { type: 'color', hex }; })}
          />
        ) : comp.background.type === 'shader' && activeShaderDef ? (
          <div className="space-y-2">
            <Select
              ariaLabel="Background shader"
              value={comp.background.shaderId}
              options={ALL_BACKGROUND_SHADERS.map((s) => s.id)}
              onValueChange={(val) =>
                updateComp('Change shader', (c) => {
                  c.background = {
                    type: 'shader',
                    shaderId: val as BackgroundShaderId,
                    params: { speed: 1 },
                  };
                })
              }
              className="h-6"
            />

            {activeShaderDef.defaultPalette && activeShaderDef.defaultPalette.length > 0 ? (
              <div className="space-y-1">
                <span className="text-[10px] text-muted-foreground">Palette</span>
                <div className="space-y-1">
                  {(comp.background.type === 'shader' && comp.background.palette?.length
                    ? comp.background.palette
                    : activeShaderDef.defaultPalette
                  ).map((swatchHex, idx) => (
                    <ColorRow
                      key={idx}
                      hex={swatchHex}
                      onChangeHex={(nextHex) =>
                        updateComp('Shader palette', (c) => {
                          if (c.background.type !== 'shader') return;
                          const pal = c.background.palette?.length
                            ? [...c.background.palette]
                            : [...(activeShaderDef.defaultPalette ?? [])];
                          pal[idx] = nextHex;
                          c.background.palette = pal;
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-1">
              {activeShaderDef.params.map((p) => (
                <NumberField
                  key={p.key}
                  prefix={p.label}
                  unit={p.unit}
                  value={Number(
                    (comp.background.type === 'shader' ? comp.background.params[p.key] : undefined) ??
                      p.defaultValue,
                  )}
                  min={p.min}
                  max={p.max}
                  step={p.step ?? 1}
                  onChange={(val) =>
                    updateComp(`Shader ${p.label}`, (c) => {
                      if (c.background.type === 'shader') c.background.params[p.key] = val;
                    })
                  }
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Layout Guide Section (Canvas Overview & Design Mode) */}
      {!inComp || !showFrameRate ? (
        <div data-ui="sidebar.layout-guide" className="space-y-1.5 border-t border-border/60 pt-3">
          <div className="flex items-center justify-between">
            <label className="text-[11px] text-muted-foreground">Layout guide</label>
            <Button
              size="icon-sm"
              variant={showLayoutGuides ? 'primary' : 'ghost'}
              aria-label={showLayoutGuides ? 'Hide layout guides' : 'Show layout guides'}
              aria-pressed={showLayoutGuides}
              onClick={() => toggleFlag('showLayoutGuides')}
            >
              <Icon name={showLayoutGuides ? 'eye' : 'eye-off'} size={12} />
            </Button>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="flex h-6 items-center gap-1 rounded-md bg-secondary/70 px-2 text-[11px] text-muted-foreground">
              <Icon name="frame" size={11} />
              Grid
            </span>
            <NumberField
              unit="px"
              value={layoutGridSize}
              min={2}
              max={200}
              onChange={setLayoutGridSize}
              className="flex-1"
            />
          </div>
        </div>
      ) : null}

      {/* Canvas Overview MCP Card */}
      {!inComp ? (
        <div className="space-y-1.5 rounded-lg border border-border bg-card p-3">
          <div className="font-semibold text-foreground">Bring agents to Raylight</div>
          <p className="text-[11px] text-muted-foreground">
            Agents can edit your shots or build videos from scratch with MCP tools.
          </p>
          <Button
            size="xs"
            variant="secondary"
            className="w-full"
            onClick={() => {
              navigate('/projects?area=api');
              toast.info('Opened API & MCP agent setup');
            }}
          >
            Set up agents
          </Button>
        </div>
      ) : null}
    </div>
  );
}
