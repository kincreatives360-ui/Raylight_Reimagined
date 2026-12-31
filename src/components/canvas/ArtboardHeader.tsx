import { Button } from '@/components/ui/Button';
import type { CompNode } from '@/model/project-document';

export interface ArtboardHeaderProps {
  comp: CompNode;
  selected: boolean;
  onOpen: () => void;
  onAskSidekick?: () => void;
}

export function ArtboardHeader({
  comp,
  selected,
  onOpen,
}: ArtboardHeaderProps) {
  return (
    <div
      data-ui="toolbar.box.header"
      className="pointer-events-auto mb-2 flex min-w-0 items-center justify-between gap-2 select-none"
    >
      <div className="flex min-w-0 items-center gap-1.5 text-xs">
        <span className={selected ? 'truncate font-semibold text-primary' : 'truncate font-medium text-foreground/90'}>
          {comp.name}
        </span>
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
          · {comp.width} × {comp.height}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          data-ui="toolbar.box.open"
          variant="secondary"
          size="xs"
          aria-label={`Open ${comp.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
        >
          Open
        </Button>
      </div>
    </div>
  );
}
