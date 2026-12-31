import { useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { cn } from '@/lib/cn';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: ReadonlyArray<string | SelectOption>;
  placeholder?: string;
  ariaLabel?: string;
  dataUi?: string;
  disabled?: boolean;
  align?: 'start' | 'center' | 'end';
  className?: string;
  contentClassName?: string;
}

/**
 * Reusable Raylight dark-styled dropdown Select component (replaces native `<select>` app-wide).
 * Matches `DropdownMenu` styling (`rounded-xl`, `bg-popover`, `p-1.5`, `shadow-2xl`, `h-7` items,
 * active highlight, and smooth scrollable viewport for long lists).
 */
export function Select({
  value,
  onValueChange,
  options,
  placeholder = 'Select…',
  ariaLabel,
  dataUi,
  disabled = false,
  align = 'start',
  className,
  contentClassName,
}: SelectProps) {
  const [open, setOpen] = useState(false);

  const normalized: SelectOption[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt,
  );
  const selected = normalized.find((o) => o.value === value);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
          data-ui={dataUi}
          disabled={disabled}
          className={cn(
            'flex h-7 w-full cursor-pointer items-center justify-between gap-1.5 rounded-md border border-transparent bg-secondary px-2 text-left text-xs text-foreground transition-colors outline-none hover:bg-secondary/80 focus-visible:border-primary/60 disabled:cursor-not-allowed disabled:opacity-45',
            className,
          )}
        >
          <span className={cn('truncate', !selected && 'text-muted-foreground')}>
            {selected ? selected.label : placeholder}
          </span>
          <Icon
            name="chevron-down"
            size={11}
            className="shrink-0 text-muted-foreground opacity-80"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        role="listbox"
        aria-label={ariaLabel}
        className={cn('min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-64 p-1.5', contentClassName)}
      >
        <ScrollArea className="max-h-60">
          <div className="space-y-0.5">
            {normalized.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <DropdownMenuItem
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onSelect={() => {
                    onValueChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex items-center justify-between gap-2',
                    isSelected && 'bg-primary/15 text-foreground font-medium',
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected ? (
                    <span className="size-1.5 shrink-0 rounded-full bg-primary" />
                  ) : null}
                </DropdownMenuItem>
              );
            })}
          </div>
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
