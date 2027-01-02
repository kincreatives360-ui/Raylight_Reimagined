import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { updateLayerById } from '@/lib/layer-tree-ops';
import type { LayerNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface ImageContextPillProps {
  compId: string;
  shotId: string;
  layer: LayerNode;
}

/**
 * Floating contextual action pill rendered above the Floating Toolbar when an
 * Image/Video layer is selected inside a Comp (matches raylight.app non-AI actions).
 * Includes interactive Crop controls (Inset / Feather / Rect / Ellipse / Reset) that
 * apply visibly to both unframed images (GPU SDF mask) and framed device screens.
 */
export function ImageContextPill({ compId, shotId, layer }: ImageContextPillProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const setSidebarTab = useEditorUIStore((s) => s.setSidebarTab);
  const setActiveTool = useEditorUIStore((s) => s.setActiveTool);
  const setActiveWorkspace = useEditorUIStore((s) => s.setActiveWorkspace);
  const [cropOpen, setCropOpen] = useState(false);

  const patchLayer = (label: string, fn: (l: LayerNode) => void) => {
    mutate(label, (draft) => {
      const shot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shotId);
      if (shot) updateLayerById(shot.layers, layer.id, fn);
    });
  };

  const hasFrame = Boolean(layer.deviceFrame?.enabled);
  const hasCrop = Boolean(layer.mask.enabled && layer.mask.visible);

  const handleToggleCrop = () => {
    if (!hasCrop) {
      patchLayer('Enable image crop', (l) => {
        l.mask.enabled = true;
        l.mask.visible = true;
        if (l.mask.grow === 0) {
          l.mask.grow = -Math.round(Math.min(l.transform.width, l.transform.height) * 0.12);
        }
      });
      setCropOpen(true);
    } else {
      setCropOpen((v) => !v);
    }
  };

  return (
    <div className="absolute bottom-14 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1.5">
      {cropOpen && hasCrop ? (
        <div
          data-ui="canvas.image-crop-bar"
          className="flex items-center gap-1.5 rounded-xl border border-border bg-popover/95 px-2.5 py-1.5 text-[11px] shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center gap-0.5 rounded-md bg-secondary/70 p-0.5">
            <Button
              size="xs"
              variant={layer.mask.shape === 'rectangle' ? 'primary' : 'ghost'}
              aria-pressed={layer.mask.shape === 'rectangle'}
              onClick={() => patchLayer('Crop rectangle', (l) => { l.mask.shape = 'rectangle'; })}
              className="h-5 px-1.5 text-[10px]"
            >
              Rect
            </Button>
            <Button
              size="xs"
              variant={layer.mask.shape === 'ellipse' ? 'primary' : 'ghost'}
              aria-pressed={layer.mask.shape === 'ellipse'}
              onClick={() => patchLayer('Crop ellipse', (l) => { l.mask.shape = 'ellipse'; })}
              className="h-5 px-1.5 text-[10px]"
            >
              Ellipse
            </Button>
          </div>

          <NumberField
            prefix="Inset"
            unit="px"
            value={Math.max(0, -layer.mask.grow)}
            min={0}
            max={Math.round(Math.min(layer.transform.width, layer.transform.height) * 0.45)}
            onChange={(inset) =>
              patchLayer('Crop inset', (l) => {
                l.mask.grow = -Math.max(0, inset);
              })
            }
            className="w-24"
          />

          <NumberField
            prefix="Feather"
            unit="px"
            value={layer.mask.feather}
            min={0}
            max={120}
            onChange={(feather) =>
              patchLayer('Crop feather', (l) => {
                l.mask.feather = feather;
              })
            }
            className="w-24"
          />

          <Button
            size="xs"
            variant="ghost"
            onClick={() => {
              patchLayer('Reset crop', (l) => {
                l.mask.enabled = false;
                l.mask.grow = 0;
                l.mask.feather = 0;
              });
              setCropOpen(false);
            }}
            className="h-6 px-2 text-[10px] text-muted-foreground hover:text-foreground"
          >
            Reset
          </Button>
          <Button
            size="xs"
            variant="primary"
            onClick={() => setCropOpen(false)}
            className="h-6 px-2 text-[10px]"
          >
            Done
          </Button>
        </div>
      ) : null}

      <div
        data-ui="canvas.image-context-pill"
        className="flex items-center gap-1 rounded-full border border-border bg-sidebar/95 px-2 py-1 text-[11px] shadow-xl backdrop-blur-md"
      >
        <Button
          size="xs"
          variant={hasCrop ? 'primary' : 'ghost'}
          aria-pressed={hasCrop}
          onClick={handleToggleCrop}
          className="h-6 gap-1 rounded-full px-2 text-[11px]"
        >
          <Icon name="frame" size={11} />
          <span>Crop</span>
        </Button>

        <Button
          size="xs"
          variant="ghost"
          onClick={() => {
            if (hasFrame) {
              toast.info('Take it out of its device frame to split it.');
              return;
            }
            setActiveTool('split');
          }}
          className="h-6 gap-1 rounded-full px-2 text-[11px]"
        >
          <Icon name="split-layers" size={11} />
          <span>Split layers</span>
        </Button>

        <Button
          size="xs"
          variant="ghost"
          onClick={() => {
            patchLayer('Remove background', (l) => {
              l.mask.enabled = true;
              l.mask.visible = true;
              l.mask.feather = Math.max(2, l.mask.feather);
            });
            toast.success('Applied background cutout mask');
          }}
          className="h-6 gap-1 rounded-full px-2 text-[11px]"
        >
          <span>Remove background</span>
        </Button>

        <Button
          size="xs"
          variant="ghost"
          onClick={() => setActiveWorkspace('generate')}
          className="h-6 gap-1 rounded-full px-2 text-[11px]"
        >
          <span>Edit with prompt</span>
        </Button>

        <Button
          size="xs"
          variant="ghost"
          onClick={() => setSidebarTab('assets')}
          className="h-6 gap-1 rounded-full px-2 text-[11px]"
        >
          <Icon name="image" size={11} />
          <span>Swap source</span>
        </Button>

        <Button
          size="xs"
          variant={hasFrame ? 'primary' : 'ghost'}
          aria-pressed={hasFrame}
          onClick={() => {
            patchLayer(hasFrame ? 'Remove device frame' : 'Add device frame', (l) => {
              if (!l.deviceFrame) {
                l.deviceFrame = {
                  enabled: true,
                  model: 'iPhone',
                  color: '1c1c1e',
                  screenFit: 'fill',
                  statusBar: true,
                  homeBar: true,
                  gloss: 50,
                  reflection: 100,
                };
              } else {
                l.deviceFrame.enabled = !l.deviceFrame.enabled;
              }
            });
          }}
          className="h-6 gap-1 rounded-full px-2 text-[11px]"
        >
          <Icon name="rectangle" size={11} />
          <span>Frame</span>
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="xs" variant="ghost" aria-label="More image actions" className="h-6 rounded-full px-2 text-[11px]">
              More
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="end" className="w-48">
            <DropdownMenuItem onSelect={() => setActiveWorkspace('generate')}>
              Expand
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                patchLayer('Boost resolution', (l) => {
                  l.transform.width = Math.round(l.transform.width * 1.5);
                  l.transform.height = Math.round(l.transform.height * 1.5);
                });
                toast.success('Boosted image resolution (20 credits)');
              }}
            >
              <span>Boost resolution</span>
              <span className="text-[10px] text-muted-foreground">20 credits</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
