import { useState } from 'react';
import { ColorPickerPopover } from '@/components/ui/ColorPickerPopover';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverTrigger } from '@/components/ui/Popover';
import { cn } from '@/lib/cn';
import { normalizeHex } from '@/lib/color-utils';

export interface ColorRowProps {
  hex: string; // e.g. "000102"
  opacity?: number;
  onChangeHex: (nextHex: string) => void;
  onChangeOpacity?: (nextOpacity: number) => void;
  showKeyframe?: boolean;
  keyframed?: boolean;
  onToggleKeyframe?: () => void;
  className?: string;
}

export function ColorRow({
  hex,
  opacity,
  onChangeHex,
  onChangeOpacity,
  showKeyframe = false,
  keyframed = false,
  onToggleKeyframe,
  className,
}: ColorRowProps) {
  const cleanHex = normalizeHex(hex) ?? '000102';
  const [draft, setDraft] = useState(cleanHex);
  const [editing, setEditing] = useState(false);

  const commitDraft = () => {
    const norm = normalizeHex(draft);
    if (norm) onChangeHex(norm);
    setEditing(false);
  };

  return (
    <div
      data-slot="color-row"
      className={cn(
        'group flex h-6 items-center gap-1.5 rounded-sm bg-secondary/80 px-1.5 text-xs transition-colors hover:bg-secondary',
        className,
      )}
    >
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Edit color"
            className="size-4 shrink-0 cursor-pointer rounded-xs border border-white/15 shadow-xs"
            style={{ backgroundColor: `#${cleanHex}` }}
          />
        </PopoverTrigger>
        <ColorPickerPopover
          hex={cleanHex}
          opacity={opacity}
          onChangeHex={(next) => {
            setDraft(next);
            onChangeHex(next);
          }}
          onChangeOpacity={onChangeOpacity}
        />
      </Popover>

      {editing ? (
        <input
          aria-label="Color hex"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value.toUpperCase())}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitDraft();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="w-full min-w-0 bg-transparent font-mono text-xs text-foreground outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={() => {
            setDraft(cleanHex);
            setEditing(true);
          }}
          className="w-full min-w-0 cursor-text truncate text-left font-mono text-xs text-foreground"
        >
          {cleanHex}
        </button>
      )}

      {opacity !== undefined && onChangeOpacity ? (
        <NumberField
          value={opacity}
          onChange={onChangeOpacity}
          min={0}
          max={100}
          unit="%"
          ariaLabel="Opacity percent"
          className="w-16 shrink-0 bg-transparent px-1 hover:bg-accent/50"
        />
      ) : null}

      {showKeyframe ? (
        <button
          type="button"
          data-ui="sidebar.field.key"
          aria-label={keyframed ? 'Show color in timeline' : 'Animate color'}
          aria-pressed={keyframed}
          onClick={onToggleKeyframe}
          className={cn(
            'flex size-4 shrink-0 items-center justify-center rounded-xs transition-opacity cursor-pointer',
            keyframed
              ? 'text-primary opacity-100'
              : 'text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground',
          )}
        >
          <Icon name="diamond" size={11} />
        </button>
      ) : null}
    </div>
  );
}
