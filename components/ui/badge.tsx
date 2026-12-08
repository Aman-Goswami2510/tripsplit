import * as React from 'react';
import { cn } from '@/lib/utils';

export function Badge({
  className,
  variant = 'default',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: 'default' | 'secondary' | 'outline' | 'success' | 'warning' | 'destructive';
}) {
  const styles = {
    default: 'bg-primary/15 text-primary border-primary/20',
    secondary: 'bg-muted text-muted-foreground border-border',
    outline: 'bg-transparent text-foreground border-border',
    success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
    destructive: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/25',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        styles[variant],
        className
      )}
      {...props}
    />
  );
}
