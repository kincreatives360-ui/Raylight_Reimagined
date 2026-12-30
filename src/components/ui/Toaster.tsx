import { Toaster as SonnerToaster } from 'sonner';
import { useTheme } from '@/providers/ThemeProvider';

export function Toaster() {
  const { resolvedTheme } = useTheme();
  return (
    <SonnerToaster
      theme={resolvedTheme}
      position="bottom-right"
      containerAriaLabel="Notifications alt+T"
      toastOptions={{
        classNames: {
          toast: 'bg-popover text-popover-foreground border border-border shadow-xl text-xs',
          description: 'text-muted-foreground',
        },
      }}
    />
  );
}
