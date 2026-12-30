import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export function Input({ className, type = 'text', ...props }: InputProps) {
  return (
    <input
      data-slot="input"
      type={type}
      className={cn(
        'flex h-6 w-full rounded-sm border border-transparent bg-secondary/80 px-2 text-xs text-foreground',
        'placeholder:text-muted-foreground transition-colors',
        'hover:bg-secondary focus-visible:border-ring focus-visible:bg-secondary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40',
        'disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...props}
    />
  );
}
