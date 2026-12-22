import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import type { RoundTripFinancialSummary } from '@/types/returnJourney.types';
import { formatCurrencyInr, formatWeightTonnes, PLACEHOLDER_VALUE } from '@/utils';

export interface AssignmentReviewModalProps {
  shipmentId: string;
  strategyLabel: string;
  vehicleId: string;
  driverId: string;
  outboundCargoKg: number;
  outboundSummaryText: string;
  returnFreightId: string | null;
  summary: RoundTripFinancialSummary;
  validationErrors: readonly string[];
  isSubmitting: boolean;
  onCancel: () => void;
  onEditPlan: () => void;
  onConfirm: () => void;
}

export function AssignmentReviewModal({
  shipmentId,
  strategyLabel,
  vehicleId,
  driverId,
  outboundCargoKg,
  outboundSummaryText,
  returnFreightId,
  summary,
  validationErrors,
  isSubmitting,
  onCancel,
  onEditPlan,
  onConfirm,
}: AssignmentReviewModalProps) {
  const [ackUnconfirmed, setAckUnconfirmed] = useState(false);
  const [ackNotGuaranteed, setAckNotGuaranteed] = useState(false);
  const [ackSynthetic, setAckSynthetic] = useState(false);

  const allAcknowledged = ackUnconfirmed && ackNotGuaranteed && ackSynthetic;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Review Transportation Assignment"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--color-navy-950)]/45 p-4 backdrop-blur-[1px]"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-card)] shadow-[var(--shadow-elevated)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[var(--color-teal-700)]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Review Transportation Assignment
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-xs">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
              <p className="text-[10px] text-[var(--text-muted)]">Shipment ID</p>
              <p className="font-mono font-bold">{shipmentId}</p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
              <p className="text-[10px] text-[var(--text-muted)]">Vehicle / Driver</p>
              <p className="font-mono font-bold">
                {vehicleId} / {driverId}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
              <p className="text-[10px] text-[var(--text-muted)]">Outbound cargo</p>
              <p className="font-bold">{formatWeightTonnes(outboundCargoKg)}</p>
            </div>
            <div className="col-span-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 sm:col-span-3">
              <p className="text-[10px] text-[var(--text-muted)]">Outbound strategy</p>
              <p className="font-semibold text-[var(--text-primary)]">
                {strategyLabel} — {outboundSummaryText} (Cost:{' '}
                {formatCurrencyInr(summary.outboundExpenditureInr)})
              </p>
            </div>
          </div>

          {/* Return & Financial snapshot */}
          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-default)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--text-primary)]">
                Potential return freight:{' '}
                {returnFreightId ?? 'None (empty return)'}
              </span>
              <Badge variant={returnFreightId ? 'warning' : 'neutral'}>
                {returnFreightId ? 'Unconfirmed (NOT booked)' : 'Empty return'}
              </Badge>
            </div>

            <dl className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
              <div>
                <dt className="text-[10px] text-[var(--text-muted)]">Illustrative prob.</dt>
                <dd className="font-bold">
                  {summary.probabilityUsed !== null
                    ? `${Math.round(summary.probabilityUsed * 100)}%`
                    : PLACEHOLDER_VALUE}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] text-[var(--text-muted)]">Loaded contrib.</dt>
                <dd className="font-bold text-[var(--color-emerald-700)]">
                  {formatCurrencyInr(summary.loadedRoundTripContributionInr)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] text-[var(--text-muted)]">Empty contrib.</dt>
                <dd className="font-bold text-[var(--color-orange-700)]">
                  {formatCurrencyInr(summary.emptyRoundTripContributionInr)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] text-[var(--text-muted)]">Expected contrib.</dt>
                <dd className="font-bold text-[var(--color-teal-700)]">
                  {summary.expectedRoundTripContributionInr !== null
                    ? formatCurrencyInr(summary.expectedRoundTripContributionInr)
                    : PLACEHOLDER_VALUE}
                </dd>
              </div>
            </dl>
          </div>

          {/* Assumptions */}
          <ul className="space-y-0.5 text-[10px] text-[var(--text-muted)]">
            {summary.disclosures.map((d) => (
              <li key={d}>• {d}</li>
            ))}
          </ul>

          {/* Validation errors if any */}
          {validationErrors.length > 0 ? (
            <ul className="space-y-1 rounded-[var(--radius-md)] border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-800">
              {validationErrors.map((err) => (
                <li key={err}>• {err}</li>
              ))}
            </ul>
          ) : null}

          {/* Required owner acknowledgements */}
          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/60 p-3 text-[11px] text-[var(--color-navy-900)]">
            <p className="font-semibold">Explicit owner acknowledgement required</p>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={ackUnconfirmed}
                onChange={(e) => setAckUnconfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I acknowledge the return freight is NOT confirmed or commercially booked.
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={ackNotGuaranteed}
                onChange={(e) => setAckNotGuaranteed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I acknowledge expected round-trip contribution is not guaranteed profit.
              </span>
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={ackSynthetic}
                onChange={(e) => setAckSynthetic(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I acknowledge this assignment creates a synthetic demonstration record only.
              </span>
            </label>
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-5 py-3">
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={onCancel}>
              Cancel
            </Button>
            <Button variant="outline" size="sm" onClick={onEditPlan}>
              Edit Transportation Plan
            </Button>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={!allAcknowledged || isSubmitting}
            onClick={onConfirm}
          >
            Confirm Truck and Driver Assignment
          </Button>
        </div>
      </div>
    </div>
  );
}
