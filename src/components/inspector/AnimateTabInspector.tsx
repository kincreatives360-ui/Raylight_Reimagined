import { AnimationBlockCard } from '@/components/inspector/AnimationBlockCard';
import { AnimationPresetSection } from '@/components/inspector/AnimationPresetSection';
import { Button } from '@/components/ui/Button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { listGuideLayers } from '@/engine/animation/follow-path';
import { findActiveShot } from '@/engine/webgl/SceneGraphBuilder';
import { createAnimationBlock, createLayer } from '@/model/factories';
import type { AnimationBlock, LayerNode } from '@/model/project-document';
import { getAnimOptionsForLayer, getPresetOptions } from '@/components/inspector/animate-inspector-options';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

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

                    if (option.property === 'arrange' && layer.cloner) {
                      const curType = layer.cloner.arrange.type === 'Columns' ? 'Grid' : layer.cloner.arrange.type;
                      const nextType = curType === 'Circle' ? 'Grid' : 'Circle';
                      block.direction = 'move-away-from-rest';
                      block.values = {
                        toType: nextType,
                        count: layer.cloner.arrange.count,
                        stagger: 0,
                        staggerOrder: 'In order',
                        spacingX: layer.cloner.arrange.spacingX,
                        spacingY: layer.cloner.arrange.spacingY,
                        radius: layer.cloner.arrange.radius,
                      };
                    } else if (option.property === 'effectors') {
                      block.direction = 'move-away-from-rest';
                      block.values = { mix: 0 };
                    } else if (option.property === 'followPath') {
                      const docState = useDocumentStore.getState();
                      const uiState = useEditorUIStore.getState();
                      const comp = docState.document.canvas.comps.find((c) => c.id === uiState.activeCompId) ?? docState.document.canvas.comps[0];
                      const shot = comp ? findActiveShot(comp, usePlaybackStore.getState().currentTime) : null;
                      const existingGuides = shot ? listGuideLayers(shot.layers, layer.id) : [];
                      const preferredGuide = existingGuides.find((g) => g.name === 'Motion guide') ?? existingGuides[0] ?? null;

                      let guideId = preferredGuide?.id ?? '';
                      if (shot && !preferredGuide) {
                        const motionGuide = createLayer('line', 'Motion guide');
                        motionGuide.transform.width = 800;
                        motionGuide.transform.height = 280;
                        motionGuide.fill.enabled = false;
                        motionGuide.stroke.enabled = true;
                        motionGuide.stroke.color = 'D9D9D9';
                        motionGuide.stroke.width = 2;
                        motionGuide.vectorClosed = false;
                        motionGuide.vectorGeometry = {
                          version: 1,
                          fillRule: 'nonzero',
                          subpaths: [
                            {
                              id: 'mg_sub_0',
                              closed: false,
                              points: [
                                { id: 'mg_p0', x: -400, y: 0, kind: 'smooth', handleOut: { x: 100, y: -140 } },
                                { id: 'mg_p1', x: 0, y: 0, kind: 'symmetric', handleIn: { x: -100, y: -140 }, handleOut: { x: 100, y: 140 } },
                                { id: 'mg_p2', x: 400, y: 0, kind: 'smooth', handleIn: { x: -100, y: 140 } },
                              ],
                            },
                          ],
                        };
                        guideId = motionGuide.id;
                        docState.mutate('Add Motion guide', (draft) => {
                          const targetShot = draft.canvas.comps
                            .find((c) => c.id === comp?.id)
                            ?.shots.find((s) => s.id === shot.id);
                          targetShot?.layers.push(motionGuide);
                        });
                      }

                      block.direction = 'move-away-from-rest';
                      block.easing = { kind: 'preset', name: 'Ease in and out' };
                      block.values = {
                        guideId,
                        start: 0,
                        end: 100,
                        rotateAlongPath: 0,
                        ride: 'On the path',
                      };
                    }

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
