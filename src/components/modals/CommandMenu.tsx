import { useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { RAYLIGHT_COMMANDS } from '@/data/commands';
import { cn } from '@/lib/cn';

export interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExecute: (commandId: string) => void;
}

export function CommandMenu({ open, onOpenChange, onExecute }: CommandMenuProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const q = query.trim().toLowerCase();

  const matches = RAYLIGHT_COMMANDS.filter(
    (c) => !q || c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q),
  );

  const run = (id: string) => {
    onOpenChange(false);
    setQuery('');
    setActiveIndex(0);
    onExecute(id);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setQuery('');
          setActiveIndex(0);
        }
      }}
    >
      <DialogContent className="max-w-lg overflow-hidden p-0">
        <div className="border-b border-border p-2.5">
          <Input
            autoFocus
            role="combobox"
            data-ui="command.search"
            placeholder="Type a command or search..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => (matches.length === 0 ? 0 : (i + 1) % matches.length));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => (matches.length === 0 ? 0 : (i - 1 + matches.length) % matches.length));
              } else if (e.key === 'Enter' && matches[activeIndex]) {
                e.preventDefault();
                run(matches[activeIndex].id);
              }
            }}
            className="h-8 bg-transparent px-1 text-sm"
          />
        </div>

        <ScrollArea className="max-h-80 p-1.5">
          {matches.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No commands found.</div>
          ) : (
            <div className="space-y-0.5">
              {matches.map((cmd, idx) => (
                <button
                  key={cmd.id}
                  type="button"
                  data-ui={cmd.id}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => run(cmd.id)}
                  className={cn(
                    'flex h-8 w-full cursor-pointer items-center justify-between rounded-sm px-2.5 text-left text-xs transition-colors',
                    idx === activeIndex
                      ? 'bg-primary text-primary-contrast'
                      : 'text-foreground hover:bg-accent',
                  )}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        'text-[10px]',
                        idx === activeIndex ? 'text-primary-contrast/80' : 'text-muted-foreground',
                      )}
                    >
                      {cmd.group}
                    </span>
                    <span>{cmd.label}</span>
                  </span>
                  {cmd.shortcut ? (
                    <kbd
                      className={cn(
                        'rounded-xs px-1.5 py-0.5 font-mono text-[10px]',
                        idx === activeIndex
                          ? 'bg-white/20 text-primary-contrast'
                          : 'bg-secondary text-muted-foreground',
                      )}
                    >
                      {cmd.shortcut}
                    </kbd>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
