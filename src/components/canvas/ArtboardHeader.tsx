import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';
import type { CompNode } from '@/model/project-document';

export interface ArtboardHeaderProps {
  comp: CompNode;
  selected: boolean;
  onOpen: () => void;
  onAskSidekick: () => void;
}

export function ArtboardHeader({
  comp,
  selected,
  onOpen,
  onAskSidekick,
}: ArtboardHeaderProps) {
  return (
    <div
      data-ui="toolbar.box.header"
      className="pointer-events-auto mb-2 flex items-center justify-between gap-2 select-none"
    >
      <div className="flex items-center gap-1.5 text-xs">
        <span className={selected ? 'font-semibold text-primary' : 'font-medium text-foreground/90'}>
          {comp.name}
        </span>
        <span className="font-mono text-[11px] text-muted-foreground">
          · {comp.width} × {comp.height}
        </span>
      </div>

      <div className="flex items-center gap-1">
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
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="secondary"
              size="icon-sm"
              aria-label="Ask the sidekick"
              onClick={(e) => {
                e.stopPropagation();
                onAskSidekick();
              }}
            >
              <Icon name="agent" size={12} />
            </Button>
          </TooltipTrigger>
          <TooltipContent shortcut="/">Ask the sidekick</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
