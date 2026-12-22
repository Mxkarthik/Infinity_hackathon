import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import { getOptimizationEndpointUrl } from '@/services/api';
import type {
  PlanningRequest,
  PlanningValidationResult,
} from '../types/planning.types';

export interface PlanningSummaryProps {
  validation: PlanningValidationResult | null;
  preparedRequest: PlanningRequest | null;
  readyStatus: 'idle' | 'ready' | 'blocked';
}

export function PlanningSummary({
  validation,
  preparedRequest,
  readyStatus,
}: PlanningSummaryProps) {
  const [showJson, setShowJson] = useState(false);

  if (!validation && !preparedRequest) {
    return null;
  }

  return (
    <Card className="space-y-3 p-4 text-xs">
      {/* Status Banner */}
      {readyStatus === 'ready' && preparedRequest ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-emerald-200)] bg-[var(--color-emerald-50)] px-3 py-2.5 text-[var(--color-emerald-700)]"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Planning inputs validated. Route simulation integration pending.
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Prepared {preparedRequest.requestId} ·{' '}
                {preparedRequest.vehicleCandidates.length} candidate(s) · Target:{' '}
                <code className="font-mono text-[10px]">
                  POST {getOptimizationEndpointUrl()}
                </code>
              </p>
            </div>
          </div>
          <Badge variant="positive">Schema {preparedRequest.schemaVersion}</Badge>
        </div>
      ) : (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[var(--radius-md)] border border-red-200 bg-red-50 px-3 py-2.5 text-red-800"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="font-semibold">
            Cannot prepare simulation request — resolve{' '}
            {validation?.blockingErrors.length ?? 0} blocking error(s).
          </p>
        </div>
      )}

      {/* Blocking Errors */}
      {validation && validation.blockingErrors.length > 0 ? (
        <ul className="space-y-1 rounded-[var(--radius-md)] border border-red-200 bg-red-50/60 p-2.5 text-[11px] text-red-800">
          {validation.blockingErrors.map((issue) => (
            <li key={issue.id} className="flex items-start gap-1.5">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong className="font-medium">Blocking:</strong> {issue.message}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Warnings */}
      {validation && validation.warnings.length > 0 ? (
        <ul className="space-y-1 rounded-[var(--radius-md)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/55 p-2.5 text-[11px] text-[var(--color-amber-800)]">
          {validation.warnings.map((issue) => (
            <li key={issue.id} className="flex items-start gap-1.5">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong className="font-medium">Warning:</strong> {issue.message}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Pending / informational notes */}
      {validation && validation.pendingInfo.length > 0 ? (
        <ul className="space-y-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-[11px] text-[var(--text-secondary)]">
          {validation.pendingInfo.map((issue) => (
            <li key={issue.id} className="flex items-start gap-1.5">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-teal-700)]" aria-hidden="true" />
              <span>{issue.message}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {/* Expandable JSON contract preview */}
      {preparedRequest ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)]">
          <button
            type="button"
            onClick={() => setShowJson((prev) => !prev)}
            aria-expanded={showJson}
            className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
          >
            <span>Inspect prepared PlanningRequest JSON</span>
            {showJson ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          {showJson ? (
            <pre className="max-h-72 overflow-auto border-t border-[var(--border-subtle)] bg-[var(--color-navy-950)] p-3 font-mono text-[10px] leading-relaxed text-slate-200">
              {JSON.stringify(preparedRequest, null, 2)}
            </pre>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
