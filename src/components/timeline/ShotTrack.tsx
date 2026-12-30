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

      {/* Row 2: Shot blocks + trailing dashed `+` add-shot slot */}
      <div className="relative mt-1 h-[30px] w-full">
        {comp.shots.map((shot) => (
          <ShotBlock key={shot.id} compId={comp.id} shot={shot} pixelsPerSecond={pixelsPerSecond} />
        ))}
        {(() => {
          const totalEnd = comp.shots.reduce((acc, s) => Math.max(acc, s.startTime + s.duration), 0);
          return (
            <button
              type="button"
              title="Add shot"
              aria-label="Add shot"
              onClick={onAddTrack}
              style={{ left: totalEnd * pixelsPerSecond + 2, width: 44 }}
              className="group absolute inset-y-0 flex h-[30px] cursor-pointer items-center justify-center rounded-md border border-dashed border-primary/50 bg-primary/5 text-primary/70 opacity-0 transition-opacity duration-150 hover:border-primary hover:bg-primary/10 hover:text-primary hover:opacity-100 focus:opacity-100"
            >
              <Icon name="plus" size={13} />
            </button>
          );
        })()}
      </div>
    </div>
  );
}
