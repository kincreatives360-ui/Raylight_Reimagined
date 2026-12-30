import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type BadgeVariant = 'default' | 'primary' | 'muted' | 'outline';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-secondary text-secondary-foreground',
  primary: 'bg-primary/20 text-primary',
  muted: 'bg-muted text-muted-foreground',
  outline: 'border border-border text-muted-foreground',
};

export function Badge({
  className,
  variant = 'default',
  ...props
}: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant }) {
  return (
    <span
      data-slot="badge"
      className={cn(
        'inline-flex h-4 items-center rounded-sm px-1.5 text-[10px] font-medium leading-none',
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
