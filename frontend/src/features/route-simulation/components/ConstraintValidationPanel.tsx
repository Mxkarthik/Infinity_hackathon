import { CheckCircle2, MinusCircle, XCircle } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type { ConstraintResult } from '@/types/optimization.types';

export interface ConstraintValidationPanelProps {
  results: readonly ConstraintResult[];
}

export function ConstraintValidationPanel({
  results,
}: ConstraintValidationPanelProps) {
  return (
    <Card className="p-4 text-xs">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[var(--text-primary)]">
          Constraint validation
        </h3>
        <Badge variant="neutral">{results.length} checked</Badge>
      </div>

      <ul className="space-y-1.5">
        {results.map((item) => {
          const Icon =
            item.status === 'satisfied'
              ? CheckCircle2
              : item.status === 'violated'
                ? XCircle
                : MinusCircle;
          const iconClass =
            item.status === 'satisfied'
              ? 'text-[var(--color-emerald-600)]'
              : item.status === 'violated'
                ? 'text-red-600'
                : 'text-[var(--color-slate-400)]';

          return (
            <li
              key={item.constraintId}
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-2"
            >
              <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${iconClass}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--text-primary)]">
                    {item.label}
                  </span>
                  <span className="text-[10px] capitalize text-[var(--text-muted)]">
                    {item.category}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {item.detail}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
