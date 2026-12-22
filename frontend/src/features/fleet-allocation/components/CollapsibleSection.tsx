import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui';

export interface CollapsibleSectionProps {
  title: string;
  icon: LucideIcon;
  badgeText?: string;
  badgeVariant?: 'neutral' | 'brand' | 'positive' | 'warning';
  defaultOpen?: boolean;
  children: ReactNode;
}

export function CollapsibleSection({
  title,
  icon: Icon,
  badgeText,
  badgeVariant = 'neutral',
  defaultOpen = false,
  children,
}: CollapsibleSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <section className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-card)]">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--surface-subtle)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-teal-700)]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Icon className="h-4 w-4 shrink-0 text-[var(--color-teal-700)]" aria-hidden="true" />
          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
            {title}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {badgeText ? (
            <Badge variant={badgeVariant} className="px-2 py-0 text-[10px]">
              {badgeText}
            </Badge>
          ) : null}
          {isOpen ? (
            <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          )}
        </span>
      </button>

      {isOpen ? (
        <div className="border-t border-[var(--border-subtle)] p-3.5">{children}</div>
      ) : null}
    </section>
  );
}
