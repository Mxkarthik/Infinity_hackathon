import type { ReactNode } from 'react';
import { Badge } from './Badge';
import { Card } from './Card';
import { cn } from '@/utils';

export interface PlaceholderPanelProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  badgeVariant?: 'neutral' | 'brand' | 'positive' | 'warning';
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function PlaceholderPanel({
  title,
  subtitle,
  badgeText,
  badgeVariant = 'neutral',
  action,
  children,
  className,
}: PlaceholderPanelProps) {
  return (
    <Card className={cn('flex flex-col overflow-hidden', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 px-5 py-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display truncate text-[15px] font-bold text-[var(--text-primary)]">
              {title}
            </h2>
            {badgeText ? <Badge variant={badgeVariant}>{badgeText}</Badge> : null}
          </div>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p>
          ) : null}
        </div>
        {action}
      </div>
      <div className="flex-1 p-5">{children}</div>
    </Card>
  );
}
