import { Slot } from '@radix-ui/react-slot';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type ButtonVariant = 'default' | 'primary' | 'secondary' | 'ghost' | 'outline' | 'destructive';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'icon' | 'icon-sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default: 'bg-secondary text-secondary-foreground hover:bg-accent',
  primary: 'bg-primary text-primary-contrast hover:bg-primary/90 shadow-xs',
  secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
  ghost: 'bg-transparent text-foreground/80 hover:bg-accent hover:text-foreground aria-[pressed=true]:bg-accent aria-[pressed=true]:text-foreground',
  outline: 'border border-border bg-transparent text-foreground hover:bg-accent',
  destructive: 'bg-destructive text-primary-contrast hover:bg-destructive/90',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-xs rounded-sm gap-1',
  sm: 'h-7 px-2.5 text-xs rounded-md gap-1.5',
  md: 'h-8 px-3 text-[13px] rounded-md gap-1.5',
  icon: 'h-8 w-8 rounded-md',
  'icon-sm': 'h-6 w-6 rounded-sm',
};

export function Button({
  className,
  variant = 'ghost',
  size = 'sm',
  asChild = false,
  type = 'button',
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      data-slot="button"
      type={asChild ? undefined : type}
      className={cn(
        'inline-flex items-center justify-center font-medium whitespace-nowrap transition-colors select-none cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/60',
        'disabled:pointer-events-none disabled:opacity-45',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
}
