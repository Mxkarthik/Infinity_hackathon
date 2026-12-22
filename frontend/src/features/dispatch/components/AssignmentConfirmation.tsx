import { Link } from 'react-router-dom';
import { CheckCircle2, History, Home, XCircle } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type { DispatchAssignment } from '@/types/returnJourney.types';
import { formatCurrencyInr, formatDateTimeShort, PLACEHOLDER_VALUE } from '@/utils';

export interface AssignmentConfirmationProps {
  assignment: DispatchAssignment;
  onCancelAssignment: (assignmentId: string) => void;
}

export function AssignmentConfirmation({
  assignment,
  onCancelAssignment,
}: AssignmentConfirmationProps) {
  const isCancelled = assignment.assignmentStatus === 'cancelled';

  return (
    <Card
      className={
        isCancelled
          ? 'border-[var(--border-strong)] bg-[var(--surface-subtle)] p-5 text-xs'
          : 'border-[var(--color-emerald-200)] bg-[var(--color-emerald-50)]/60 p-5 text-xs'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {isCancelled ? (
            <XCircle className="mt-0.5 h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
          ) : (
            <CheckCircle2
              className="mt-0.5 h-5 w-5 text-[var(--color-emerald-600)]"
              aria-hidden="true"
            />
          )}
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {isCancelled
                ? 'Demo assignment cancelled'
                : 'Truck and driver assigned successfully — Demo assignment.'}
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Synthetic record only — truck is NOT marked physically in transit.
            </p>
          </div>
        </div>
        <Badge variant={isCancelled ? 'neutral' : 'positive'}>
          {assignment.assignmentId}
        </Badge>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-[11px]">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] p-2.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Shipment / Strategy</dt>
          <dd className="font-mono font-semibold text-[var(--text-primary)]">
            {assignment.shipmentId} · {assignment.strategyId}
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] p-2.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Vehicle / Driver</dt>
          <dd className="font-mono font-semibold text-[var(--text-primary)]">
            {assignment.vehicleId} / {assignment.driverId}
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] p-2.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Return freight</dt>
          <dd className="font-semibold text-[var(--text-primary)]">
            {assignment.returnFreightId ?? 'Empty return'} ({assignment.returnBookingStatus})
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] p-2.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Exp. round-trip contrib.</dt>
          <dd className="font-bold text-[var(--color-emerald-700)]">
            {assignment.financialSnapshot.expectedRoundTripContributionInr !== null
              ? formatCurrencyInr(
                  assignment.financialSnapshot.expectedRoundTripContributionInr,
                )
              : PLACEHOLDER_VALUE}
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] p-2.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Planned departure</dt>
          <dd className="font-medium text-[var(--text-primary)]">
            {formatDateTimeShort(assignment.plannedDepartureIso)} IST
          </dd>
        </div>
        <div className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] p-2.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Est. outbound arrival</dt>
          <dd className="font-medium text-[var(--text-primary)]">
            {formatDateTimeShort(assignment.estimatedOutboundArrivalIso)} IST
          </dd>
        </div>
        <div className="col-span-2 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] p-2.5">
          <dt className="text-[10px] text-[var(--text-muted)]">Approved timestamp</dt>
          <dd className="font-medium text-[var(--text-primary)]">
            {assignment.approvedAt
              ? `${formatDateTimeShort(assignment.approvedAt)} IST`
              : PLACEHOLDER_VALUE}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Link to="/decision-history">
            <Button variant="primary" size="sm">
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              View Decision History
            </Button>
          </Link>
          <Link to="/">
            <Button variant="outline" size="sm">
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              Return to Dashboard
            </Button>
          </Link>
        </div>
        {!isCancelled ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onCancelAssignment(assignment.assignmentId)}
          >
            Cancel Demo Assignment
          </Button>
        ) : null}
      </div>
    </Card>
  );
}
