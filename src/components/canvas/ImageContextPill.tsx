import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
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
 */
export function ImageContextPill({ compId, shotId, layer }: ImageContextPillProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const setSidebarTab = useEditorUIStore((s) => s.setSidebarTab);
  const setActiveTool = useEditorUIStore((s) => s.setActiveTool);

  const patchLayer = (label: string, fn: (l: LayerNode) => void) => {
    mutate(label, (draft) => {
      const shot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shotId);
      if (shot) updateLayerById(shot.layers, layer.id, fn);
    });
  };

  const hasFrame = Boolean(layer.deviceFrame?.enabled);
  const hasCrop = Boolean(layer.mask.enabled);

  return (
    <div
      data-ui="canvas.image-context-pill"
      className="absolute bottom-14 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-border bg-sidebar/95 px-2 py-1 text-[11px] shadow-xl backdrop-blur-md"
    >
      <Button
        size="xs"
        variant={hasCrop ? 'primary' : 'ghost'}
        aria-pressed={hasCrop}
        onClick={() => {
          patchLayer(hasCrop ? 'Disable crop mask' : 'Enable crop mask', (l) => {
            l.mask.enabled = !l.mask.enabled;
            l.mask.visible = true;
          });
        }}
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
    </div>
  );
}
