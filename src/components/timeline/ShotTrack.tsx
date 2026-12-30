import { ShotBlock } from '@/components/timeline/ShotBlock';
import { Icon } from '@/components/ui/Icon';
import type { CompNode } from '@/model/project-document';

export interface ShotTrackProps {
  comp: CompNode;
  pixelsPerSecond: number;
  onAddTrack?: () => void;
}

/**
 * Comp-level Shots Track:
 * - Row 1: `30px` empty hover slot revealing dashed `+ Add track` overlay
 * - Row 2: `30px` Shot blocks row
 */
export function ShotTrack({ comp, pixelsPerSecond, onAddTrack }: ShotTrackProps) {
  return (
    <div className="relative w-full pb-4">
      {/* Row 1: Hover `+ Add track` dashed slot directly above shots */}
      <div
        onClick={onAddTrack}
        className="group relative mt-1 h-[30px] w-full cursor-pointer overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1 rounded-md border border-dashed border-primary/40 bg-primary/5 text-[10px] tracking-wider text-muted-foreground opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        >
          <Icon name="plus" size={12} />
          <span>Add track</span>
        </div>
      </div>

      {/* Row 2: Shot blocks */}
      <div className="relative mt-1 h-[30px] w-full">
        {comp.shots.map((shot) => (
          <ShotBlock key={shot.id} compId={comp.id} shot={shot} pixelsPerSecond={pixelsPerSecond} />
        ))}
      </div>
    </div>
  );
}
