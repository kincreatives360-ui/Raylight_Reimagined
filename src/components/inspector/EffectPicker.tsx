import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { CANONICAL_POST_EFFECT_ORDER } from '@/engine/postfx/canonical-order';
import type { PostEffectId } from '@/model/project-document';

const SUGGESTED_EFFECTS: readonly PostEffectId[] = [
  'Depth of field',
  'Bloom',
  'Color grade',
  'Vignette',
  'Film grain',
  'Color split',
  'Motion blur',
];

export interface EffectPickerProps {
  onSelect: (effectId: PostEffectId) => void;
  dataUi?: string;
  triggerLabel?: string;
  ariaLabel?: string;
  hidePlusIcon?: boolean;
  className?: string;
}

/**
 * Searchable 34-effect Post-FX Picker (`Search effects` + `Suggestions`) matching Raylight S09 F-070.
 */
export function EffectPicker({
  onSelect,
  dataUi = 'sidebar.adjustment.add',
  triggerLabel = '+ Add effect',
  ariaLabel = 'Add effect',
  hidePlusIcon = false,
  className,
}: EffectPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CANONICAL_POST_EFFECT_ORDER;
    return CANONICAL_POST_EFFECT_ORDER.filter((id) => id.toLowerCase().includes(q));
  }, [query]);

  const pick = (id: PostEffectId) => {
    onSelect(id);
    setOpen(false);
    setQuery('');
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
        <Button
          data-ui={dataUi}
          size="xs"
          variant="secondary"
          aria-label={ariaLabel}
          className={className ?? 'h-5 px-2 text-[10px]'}
        >
          {!hidePlusIcon ? <Icon name="plus" size={10} /> : null}
          <span>{triggerLabel.replace(/^\+\s*/, '')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-2 text-xs">
        <Input
          autoFocus
          aria-label="Search effects"
          placeholder="Search effects..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && filtered[0]) {
              e.preventDefault();
              pick(filtered[0]);
            }
          }}
          className="mb-2"
        />

        <ScrollArea className="max-h-60">
          {!query.trim() ? (
            <div className="mb-2 space-y-0.5">
              <div className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Suggestions
              </div>
              {SUGGESTED_EFFECTS.map((id) => (
                <button
                  key={`sug-${id}`}
                  type="button"
                  onClick={() => pick(id)}
                  className="flex h-6 w-full cursor-pointer items-center justify-between rounded-sm px-1.5 text-left text-xs hover:bg-primary hover:text-primary-contrast"
                >
                  <span>{id}</span>
                </button>
              ))}
              <div className="my-1 h-px bg-border" />
              <div className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                All effects ({CANONICAL_POST_EFFECT_ORDER.length})
              </div>
            </div>
          ) : null}

          {filtered.length === 0 ? (
            <div className="py-4 text-center text-[11px] text-muted-foreground">No effects found</div>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => pick(id)}
                  className="flex h-6 w-full cursor-pointer items-center justify-between rounded-sm px-1.5 text-left text-xs hover:bg-primary hover:text-primary-contrast"
                >
                  <span>{id}</span>
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
