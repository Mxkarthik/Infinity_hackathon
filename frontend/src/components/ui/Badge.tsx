import type { HTMLAttributes } from 'react';
import { cn } from '@/utils';

export type BadgeVariant = 'neutral' | 'brand' | 'positive' | 'warning';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  neutral:
    'bg-[var(--surface-muted)] text-[var(--text-secondary)] border-[var(--border-default)]',
  brand:
    'bg-[var(--color-teal-50)] text-[var(--color-teal-700)] border-[var(--color-teal-100)]',
  positive:
    'bg-[var(--color-emerald-50)] text-[var(--color-emerald-700)] border-[var(--color-emerald-200)]',
  warning:
    'bg-[var(--color-amber-100)] text-[var(--color-amber-800)] border-[var(--color-amber-200)]',
};

export function Badge({
  variant = 'neutral',
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        variantClasses[variant],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
