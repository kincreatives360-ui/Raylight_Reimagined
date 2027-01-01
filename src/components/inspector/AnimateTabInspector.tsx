import { AnimationBlockCard } from '@/components/inspector/AnimationBlockCard';
import { AnimationPresetSection } from '@/components/inspector/AnimationPresetSection';
import { Button } from '@/components/ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { createAnimationBlock } from '@/model/factories';
import type { AnimationBlock, LayerNode } from '@/model/project-document';
import { getAnimOptionsForLayer, getPresetOptions } from '@/components/inspector/animate-inspector-options';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface AnimateTabInspectorProps {
  layer: LayerNode;
  onUpdateLayer: (label: string, update: (layer: LayerNode) => void) => void;
}

/** Coordinates the focused preset and animation-block editors for a layer. */
export function AnimateTabInspector({ layer, onUpdateLayer }: AnimateTabInspectorProps) {
  const selectedBlockIds = useEditorUIStore((state) => state.selectedBlockIds);
  const selectBlock = useEditorUIStore((state) => state.selectBlock);
  const animOptions = getAnimOptionsForLayer(layer);
  const patchBlock = (blockId: string, label: string, update: (block: AnimationBlock) => void) => {
    onUpdateLayer(label, (next) => {
      const target = next.animations.find((item) => item.id === blockId);
      if (target) update(target);
    });
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex items-center justify-between border-b border-border pb-3">
        <span className="text-[11px] font-semibold text-foreground">Animations</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-ui="sidebar.animations.add" size="icon-sm" variant="ghost" aria-label="Add animation">
              <Icon name="plus" size={12} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 p-1.5">
            <ScrollArea className="max-h-64">
              <div className="space-y-0.5">
                {animOptions.map((option) => (
                  <DropdownMenuItem key={option.label} onSelect={() => {
                    const block = createAnimationBlock(option.property);
                    if (option.initialValues) block.values = { ...option.initialValues };
                    onUpdateLayer(`Add ${option.label} animation`, (next) => { next.animations.push(block); });
                    selectBlock(block.id);
                  }}>{option.label}</DropdownMenuItem>
                ))}
              </div>
            </ScrollArea>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AnimationPresetSection layer={layer} slot="entrance" title="In" options={getPresetOptions(layer, 'entrance')} onUpdateLayer={onUpdateLayer} />
      <AnimationPresetSection layer={layer} slot="exit" title="Out" options={getPresetOptions(layer, 'exit')} onUpdateLayer={onUpdateLayer} />

      <div className="space-y-2">
        {layer.animations.map((block) => (
          <AnimationBlockCard
            key={block.id}
            block={block}
            layer={layer}
            selected={selectedBlockIds.includes(block.id)}
            onSelect={() => selectBlock(block.id)}
            onUpdateLayer={onUpdateLayer}
            patchBlock={(label, update) => patchBlock(block.id, label, update)}
          />
        ))}
      </div>
    </div>
  );
}
