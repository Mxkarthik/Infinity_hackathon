import { Lightbulb } from 'lucide-react';
import { Card } from '@/components/ui';
import type { DecisionExplanation } from '@/types/optimization.types';

export interface DecisionExplanationPanelProps {
  explanation: DecisionExplanation;
}

export function DecisionExplanationPanel({
  explanation,
}: DecisionExplanationPanelProps) {
  return (
    <Card className="p-4 text-xs">
      <div className="mb-2 flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-md)] bg-[var(--color-teal-50)] text-[var(--color-teal-700)]">
          <Lightbulb className="h-4 w-4" aria-hidden="true" />
        </div>
        <h3 className="text-xs font-semibold text-[var(--text-primary)]">
          Decision explanation
        </h3>
      </div>

      <p className="leading-relaxed text-[var(--text-primary)]">
        {explanation.summary}
      </p>

      <ul className="mt-2.5 space-y-1 text-[11px] text-[var(--text-secondary)]">
        {explanation.supportingInsights.map((insight) => (
          <li key={insight} className="flex items-start gap-1.5">
            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-teal-600)]" />
            <span>{insight}</span>
          </li>
        ))}
      </ul>

      <p className="mt-3 border-t border-[var(--border-subtle)] pt-2 text-[10px] text-[var(--text-muted)]">
        {explanation.methodologyNote}
      </p>
    </Card>
  );
}
