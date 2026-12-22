import type { LucideIcon } from 'lucide-react';
import { Badge } from './Badge';
import { cn } from '@/utils';

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  phaseTag?: string;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  phaseTag,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--surface-subtle)] px-6 py-10 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--color-teal-700)]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
        {phaseTag ? <Badge variant="neutral">{phaseTag}</Badge> : null}
      </div>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
        {description}
      </p>
    </div>
  );
}
