import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/cn';
import type { LayerNode } from '@/model/project-document';

export interface ConstraintsSectionProps {
  layer: LayerNode;
  disabled?: boolean;
  onUpdateLayer: (label: string, fn: (l: LayerNode) => void) => void;
}

const H_OPTIONS = ['Left', 'Right', 'Left & right', 'Center', 'Scale'] as const;
const V_OPTIONS = ['Top', 'Bottom', 'Top & bottom', 'Center', 'Scale'] as const;

export function ConstraintsSection({ layer, disabled = false, onUpdateLayer }: ConstraintsSectionProps) {
  const horizontal = layer.constraints?.horizontal ?? 'Left';
  const vertical = layer.constraints?.vertical ?? 'Top';

  const setH = (next: (typeof H_OPTIONS)[number]) => {
    onUpdateLayer('Horizontal constraint', (l) => {
      l.constraints = { horizontal: next, vertical: l.constraints?.vertical ?? 'Top' };
    });
  };

  const setV = (next: (typeof V_OPTIONS)[number]) => {
    onUpdateLayer('Vertical constraint', (l) => {
      l.constraints = { horizontal: l.constraints?.horizontal ?? 'Left', vertical: next };
    });
  };

  const pinLeft = !disabled && (horizontal === 'Left' || horizontal === 'Left & right');
  const pinRight = !disabled && (horizontal === 'Right' || horizontal === 'Left & right');
  const pinTop = !disabled && (vertical === 'Top' || vertical === 'Top & bottom');
  const pinBottom = !disabled && (vertical === 'Bottom' || vertical === 'Top & bottom');

  const toggleLeft = () => {
    if (disabled) return;
    if (horizontal === 'Left & right') setH('Right');
    else if (horizontal === 'Right') setH('Left & right');
    else setH('Left');
  };
  const toggleRight = () => {
    if (disabled) return;
    if (horizontal === 'Left & right') setH('Left');
    else if (horizontal === 'Left') setH('Left & right');
    else setH('Right');
  };
  const toggleTop = () => {
    if (disabled) return;
    if (vertical === 'Top & bottom') setV('Bottom');
    else if (vertical === 'Bottom') setV('Top & bottom');
    else setV('Top');
  };
  const toggleBottom = () => {
    if (disabled) return;
    if (vertical === 'Top & bottom') setV('Top');
    else if (vertical === 'Top') setV('Top & bottom');
    else setV('Bottom');
  };

  return (
    <div data-ui="inspector.constraints" className={cn('space-y-2 border-b border-border pb-3', disabled && 'opacity-55')}>
      <span className="text-[11px] font-semibold text-foreground">Constraints</span>
      <div className="grid grid-cols-[54px_1fr] items-center gap-2">
        {/* 5-button interactive constraints pin widget */}
        <div className="relative flex size-[54px] items-center justify-center rounded-md border border-border bg-secondary/60">
          <button
            type="button"
            disabled={disabled}
            aria-label="Pin top"
            onClick={toggleTop}
            className={cn(
              'absolute top-1 left-1/2 h-2.5 w-1 -translate-x-1/2 rounded-full transition-colors',
              pinTop ? 'bg-primary' : 'bg-muted-foreground/40 hover:bg-foreground',
            )}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label="Pin bottom"
            onClick={toggleBottom}
            className={cn(
              'absolute bottom-1 left-1/2 h-2.5 w-1 -translate-x-1/2 rounded-full transition-colors',
              pinBottom ? 'bg-primary' : 'bg-muted-foreground/40 hover:bg-foreground',
            )}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label="Pin left"
            onClick={toggleLeft}
            className={cn(
              'absolute left-1 top-1/2 h-1 w-2.5 -translate-y-1/2 rounded-full transition-colors',
              pinLeft ? 'bg-primary' : 'bg-muted-foreground/40 hover:bg-foreground',
            )}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label="Pin right"
            onClick={toggleRight}
            className={cn(
              'absolute right-1 top-1/2 h-1 w-2.5 -translate-y-1/2 rounded-full transition-colors',
              pinRight ? 'bg-primary' : 'bg-muted-foreground/40 hover:bg-foreground',
            )}
          />
          <button
            type="button"
            disabled={disabled}
            aria-label="Center constraints"
            onClick={() => {
              if (disabled) return;
              onUpdateLayer('Center constraints', (l) => {
                l.constraints = { horizontal: 'Center', vertical: 'Center' };
              });
            }}
            className={cn(
              'size-4 rounded-xs border transition-colors',
              !disabled && horizontal === 'Center' && vertical === 'Center'
                ? 'border-primary bg-primary/30'
                : 'border-muted-foreground/50 bg-background/40 hover:border-foreground',
            )}
          />
        </div>

        <div className="space-y-1.5">
          <Select
            ariaLabel="Horizontal constraints"
            disabled={disabled}
            value={disabled ? 'Auto' : horizontal}
            options={disabled ? ['Auto'] : H_OPTIONS}
            onValueChange={(v) => setH(v as (typeof H_OPTIONS)[number])}
            className="h-6 w-full text-[11px]"
          />
          <Select
            ariaLabel="Vertical constraints"
            disabled={disabled}
            value={disabled ? 'Auto' : vertical}
            options={disabled ? ['Auto'] : V_OPTIONS}
            onValueChange={(v) => setV(v as (typeof V_OPTIONS)[number])}
            className="h-6 w-full text-[11px]"
          />
        </div>
      </div>
    </div>
  );
}
