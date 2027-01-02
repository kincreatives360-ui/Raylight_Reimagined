import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/ContextMenu';
import { removeLightFromShot } from '@/engine/lighting/LightActor';
import { cn } from '@/lib/cn';
import type { LightActor, ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface LightLaneProps {
  compId: string;
  shot: ShotNode;
  pixelsPerSecond: number;
  kind: 'room' | 'light';
  light?: LightActor;
}

export function LightLane({ compId, shot, pixelsPerSecond, kind, light }: LightLaneProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const selectedRoom = useEditorUIStore((s) => s.selectedRoom);
  const selectedLightId = useEditorUIStore((s) => s.selectedLightId);
  const selectRoom = useEditorUIStore((s) => s.selectRoom);
  const selectLight = useEditorUIStore((s) => s.selectLight);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);

  const isSelected = kind === 'room' ? selectedRoom : Boolean(light && selectedLightId === light.id);
  const isHidden = kind === 'light' && light ? !light.visible : false;

  const removeThis = () => {
    mutate(kind === 'room' ? 'Remove room' : `Remove ${light?.name ?? 'light'}`, (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id);
      if (!targetShot) return;
      if (kind === 'room') {
        targetShot.room.enabled = false;
      } else if (light) {
        removeLightFromShot(targetShot, light.id);
      }
    });
    if (isSelected) clearSelection();
  };

  const toggleVisibility = () => {
    if (kind !== 'light' || !light) return;
    mutate(`Toggle ${light.name}`, (draft) => {
      const targetLight = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id)
        ?.lights.find((l) => l.id === light.id);
      if (targetLight) targetLight.visible = !targetLight.visible;
    });
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          data-ui="timeline.light-lane"
          onClick={() => {
            if (kind === 'room') selectRoom();
            else if (light) selectLight(light.id);
          }}
          className="relative mt-1 h-[30px] w-full cursor-pointer"
        >
          <div
            style={{
              width: Math.max(40, shot.duration * pixelsPerSecond),
              '--layer-color': 'var(--color-light-key)',
            } as React.CSSProperties}
            className={cn(
              'absolute inset-y-0 left-0 flex items-center rounded-md border-2 border-(--layer-color)/60 bg-gradient-to-b from-(--layer-color)/20 to-transparent px-2.5 text-[10px] text-foreground/85 transition-colors duration-200 hover:border-(--layer-color) select-none',
              isSelected && 'border-(--layer-color)',
              isHidden && 'opacity-35',
            )}
          />
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-40">
        {kind === 'light' && light ? (
          <ContextMenuItem onSelect={toggleVisibility}>
            {light.visible ? `Hide ${light.name}` : `Show ${light.name}`}
          </ContextMenuItem>
        ) : null}
        <ContextMenuItem onSelect={removeThis} className="text-destructive">
          {kind === 'room' ? 'Remove Room' : `Delete ${light?.name ?? 'light'}`}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
