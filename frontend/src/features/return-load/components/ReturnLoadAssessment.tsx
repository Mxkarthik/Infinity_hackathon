import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type { ReturnJourneyRiskItem } from '@/types/returnJourney.types';

export interface ReturnLoadAssessmentProps {
  risks: readonly ReturnJourneyRiskItem[];
}

export function ReturnLoadAssessment({ risks }: ReturnLoadAssessmentProps) {
  return (
    <Card className="p-4 text-xs">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-[var(--color-orange-600)]" aria-hidden="true" />
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            Risk &amp; uncertainty assessment
          </h3>
        </div>
        <Badge variant="neutral">Qualitative review</Badge>
      </div>

      <ul className="space-y-2">
        {risks.map((risk) => {
          const Icon =
            risk.level === 'high'
              ? AlertTriangle
              : risk.level === 'medium'
                ? ShieldAlert
                : Info;
          const color =
            risk.level === 'high'
              ? 'text-red-600'
              : risk.level === 'medium'
                ? 'text-[var(--color-orange-600)]'
                : 'text-[var(--color-teal-700)]';
          return (
            <li
              key={risk.id}
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${color}`} aria-hidden="true" />
                  {risk.title}
                </span>
                <span className="text-[10px] capitalize text-[var(--text-muted)]">
                  {risk.level}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {risk.explanation}
              </p>
              <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                Mitigation: {risk.mitigation}
              </p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
