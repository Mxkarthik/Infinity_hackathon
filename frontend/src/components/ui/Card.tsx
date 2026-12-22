import type { HTMLAttributes } from 'react';
import { cn } from '@/utils';

export type CardVariant = 'default' | 'glass' | 'hero' | 'inset';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  variant?: CardVariant;
}

const variantClasses: Record<CardVariant, string> = {
  default: 'glass-surface border',
  glass: 'glass-surface border',
  hero: 'glass-hero border',
  inset:
    'border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/90 shadow-none',
};

export function Card({
  padded = false,
  variant = 'default',
  className,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius-xl)]',
        variantClasses[variant],
        padded && 'p-5',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
