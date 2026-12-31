import type { IconName } from '@/assets/icons/registry';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/Tooltip';

export interface SplitMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  icon: IconName;
  dataUi: string;
  active?: boolean;
  onSelect: () => void;
}

export interface ToolSplitMenuProps {
  primaryIcon: IconName;
  primaryLabel: string;
  primaryShortcut?: string;
  primaryDataUi: string;
  menuLabel: string;
  menuDataUi: string;
  active: boolean;
  onPrimaryClick: () => void;
  items: SplitMenuItem[];
}

export function ToolSplitMenu({
  primaryIcon,
  primaryLabel,
  primaryShortcut,
  primaryDataUi,
  menuLabel,
  menuDataUi,
  active,
  onPrimaryClick,
  items,
}: ToolSplitMenuProps) {
  return (
    <div className="flex items-center">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            data-ui={primaryDataUi}
            variant={active ? 'primary' : 'ghost'}
            size="icon"
            aria-label={primaryLabel}
            aria-pressed={active}
            onClick={onPrimaryClick}
            className="h-8 w-[38px]"
          >
            <Icon name={primaryIcon} size={15} />
          </Button>
        </TooltipTrigger>
        <TooltipContent shortcut={primaryShortcut}>{primaryLabel}</TooltipContent>
      </Tooltip>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            data-ui={menuDataUi}
            variant="ghost"
            size="icon-sm"
            aria-label={menuLabel}
            className="h-6 w-4 px-0 text-muted-foreground hover:text-foreground"
          >
            <Icon name="chevron-down" size={10} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" sideOffset={8} className="w-44">
          {items.map((item) => (
            <DropdownMenuItem
              key={item.id}
              data-ui={item.dataUi}
              onSelect={item.onSelect}
              className={item.active ? 'bg-primary/15 text-foreground' : undefined}
            >
              <span className="flex items-center gap-2">
                <Icon name={item.icon} size={14} />
                <span>{item.label}</span>
              </span>
              {item.shortcut ? (
                <span className="font-mono text-[10px] text-muted-foreground">{item.shortcut}</span>
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
