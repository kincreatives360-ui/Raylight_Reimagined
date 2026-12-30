import { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { cn } from '@/lib/cn';

export interface ComboboxOption {
  value: string;
  label: string;
  hint?: string;
}

export interface ComboboxProps {
  value: string;
  options: readonly ComboboxOption[];
  onChange: (next: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Dense 24px searchable Combobox primitive built on Radix Popover (Stage S00 F-004).
 */
export function Combobox({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  searchPlaceholder = 'Search...',
  emptyLabel = 'No matches',
  ariaLabel,
  className,
  disabled = false,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q),
    );
  }, [options, query]);

  const commitOption = (opt: ComboboxOption) => {
    onChange(opt.value);
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel ?? placeholder}
          disabled={disabled}
          data-slot="combobox-trigger"
          className={cn(
            'flex h-6 w-full items-center justify-between gap-1 rounded-sm bg-secondary/80 px-2 text-xs text-foreground transition-colors cursor-pointer',
            'hover:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
            'disabled:pointer-events-none disabled:opacity-45',
            className,
          )}
        >
          <span className={cn('truncate', !selected && 'text-muted-foreground')}>
            {selected ? selected.label : placeholder}
          </span>
          <Icon name="chevron-down" size={11} className="shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-1.5" align="start">
        <Input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActiveIndex((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActiveIndex((i) =>
                filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length,
              );
            } else if (e.key === 'Enter' && filtered[activeIndex]) {
              e.preventDefault();
              commitOption(filtered[activeIndex]);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setOpen(false);
            }
          }}
          placeholder={searchPlaceholder}
          className="mb-1.5"
        />
        <ScrollArea className="max-h-52">
          {filtered.length === 0 ? (
            <div className="py-4 text-center text-[11px] text-muted-foreground">{emptyLabel}</div>
          ) : (
            <div role="listbox" className="space-y-0.5">
              {filtered.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => commitOption(opt)}
                    className={cn(
                      'flex h-6 w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2 text-left text-xs transition-colors',
                      isSelected
                        ? 'bg-primary text-primary-contrast'
                        : isActive
                          ? 'bg-accent text-accent-foreground'
                          : 'text-popover-foreground hover:bg-accent',
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    {opt.hint ? (
                      <span
                        className={cn(
                          'shrink-0 text-[10px]',
                          isSelected ? 'text-primary-contrast/80' : 'text-muted-foreground',
                        )}
                      >
                        {opt.hint}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
