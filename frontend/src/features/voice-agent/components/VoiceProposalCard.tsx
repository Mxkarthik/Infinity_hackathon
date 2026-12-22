import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import type { VoicePlanningProposal } from '../types/voice.types';

export interface VoiceProposalCardProps {
  proposal: VoicePlanningProposal;
  isBusy: boolean;
  onConfirm: (proposal: VoicePlanningProposal) => void;
  onReject: (proposal: VoicePlanningProposal) => void;
  onDismiss: () => void;
}

function formatComparisonValue(value: string | number | boolean | null, unit: string): string {
  if (value === null || value === undefined) return '—';
  const shortUnit =
    unit === 'minutes'
      ? 'min'
      : unit === 'INR/litre'
        ? '/L'
        : unit === 'INR/hour'
          ? '/hr'
          : unit === 'km/litre'
            ? 'km/L'
            : unit === 'INR'
              ? ''
              : unit;
  if (unit === 'INR' || unit === 'INR/litre' || unit === 'INR/hour') {
    const num = typeof value === 'number' ? value.toLocaleString('en-IN') : String(value);
    return `₹${num}${shortUnit}`;
  }
  return `${value}${shortUnit ? ` ${shortUnit}` : ''}`;
}

/**
 * Clean human-in-the-loop planning update card appearing inline within the
 * conversation transcript. Active planning state never changes until confirmed.
 */
export function VoiceProposalCard({
  proposal,
  isBusy,
  onConfirm,
  onReject,
  onDismiss,
}: VoiceProposalCardProps) {
  const isPending = proposal.status === 'pending';
  const isApplying = proposal.status === 'applying';
  const isApplied = proposal.status === 'applied';
  const isRejected = proposal.status === 'rejected';
  const isStale = proposal.status === 'stale';
  const isFailed = proposal.status === 'failed';
  const isBlocked =
    !proposal.baseSimulationId ||
    Boolean(proposal.hasActiveApprovedDispatch) ||
    proposal.changes.length === 0;

  const badge = (() => {
    if (isApplying) return { variant: 'brand' as const, label: 'Recalculating' };
    if (isApplied) return { variant: 'positive' as const, label: 'Applied' };
    if (isRejected) return { variant: 'neutral' as const, label: 'Rejected' };
    if (isStale) return { variant: 'warning' as const, label: 'Stale' };
    if (isFailed) return { variant: 'warning' as const, label: 'Failed' };
    if (proposal.hasActiveApprovedDispatch) {
      return { variant: 'warning' as const, label: 'Dispatch protected' };
    }
    return { variant: 'warning' as const, label: 'Confirmation required' };
  })();

  return (
    <div
      className="glass-decision rounded-[14px] border border-[var(--border-default)] p-4"
      role="region"
      aria-label="Proposed planning update"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="font-display text-sm font-bold text-[var(--text-primary)]">
            Proposed planning update
          </h4>
          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
            {proposal.interpretationSource === 'sarvam_nlu'
              ? 'Sarvam NLU extraction'
              : 'Deterministic demo intent'}
            {proposal.shipmentId ? ` · ${proposal.shipmentId}` : ''}
          </p>
        </div>
        <Badge variant={badge.variant} className="shrink-0 text-[10px]">
          {badge.label}
        </Badge>
      </div>

      {/* Horizontal before-and-after numeric comparison matching reference design */}
      {proposal.changes.map((change) => (
        <div
          key={change.frontendField}
          className="mt-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-3"
        >
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">
            {change.label}
          </p>
          <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div>
              <p className="text-[10px] text-[var(--text-muted)]">Previous</p>
              <p className="font-display text-lg font-bold text-[var(--text-secondary)]">
                {formatComparisonValue(change.previousValue, change.unit)}
              </p>
            </div>

            <ArrowRight
              className="h-4 w-4 text-[var(--text-subtle)]"
              aria-hidden="true"
            />

            <div className="text-right">
              <p className="text-[10px] text-[var(--text-muted)]">Proposed</p>
              <p className="font-display text-lg font-bold text-[#006452]">
                {formatComparisonValue(change.proposedValue, change.unit)}
              </p>
            </div>
          </div>
        </div>
      ))}

      {proposal.rejectedFields.length > 0 && (
        <p className="mt-2.5 text-[10px] text-red-700">
          Ignored unsupported fields:{' '}
          {proposal.rejectedFields.map((r) => `${r.field} (${r.reason})`).join('; ')}
        </p>
      )}

      {proposal.warnings.length > 0 && (
        <ul className="mt-2.5 space-y-1">
          {proposal.warnings.map((w, idx) => (
            <li
              key={`${proposal.proposalId}-warn-${idx}`}
              className="flex items-start gap-1.5 text-[10px] text-[var(--color-amber-800)]"
            >
              {proposal.hasActiveApprovedDispatch ? (
                <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              )}
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}

      {proposal.errorMessage && (
        <p className="mt-2.5 rounded-[var(--radius-sm)] border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
          {proposal.errorMessage}
        </p>
      )}

      {isPending && (
        <div className="mt-3.5 grid grid-cols-2 gap-2.5">
          <Button
            variant="outline"
            size="md"
            disabled={isBusy}
            onClick={() => onReject(proposal)}
            className="w-full"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Reject
          </Button>
          <Button
            variant="primary"
            size="md"
            disabled={isBusy || isBlocked}
            onClick={() => onConfirm(proposal)}
            className="w-full bg-[#006452] hover:bg-[#004e40]"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Confirm &amp; Recalculate
          </Button>
        </div>
      )}

      {isApplying && (
        <div className="mt-3 flex items-center justify-center gap-1.5 text-xs font-medium text-[#087F7C]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Recalculating via shared optimizer...
        </div>
      )}

      {(isApplied || isRejected || isStale || isFailed) && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[11px]">
          <span className="text-[var(--text-muted)]">
            {isApplied
              ? `Updated${proposal.appliedRevisionId ? ` · ${proposal.appliedRevisionId}` : ''}`
              : isRejected
                ? 'Original plan preserved.'
                : isStale
                  ? 'Generate a fresh proposal to continue.'
                  : 'Original plan preserved.'}
          </span>
          <button
            type="button"
            onClick={onDismiss}
            className="font-medium text-[#087F7C] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

export function ServerProposalCard({summary,busy,decide}:{
  summary:string; busy:boolean; decide:(decision:'confirm'|'cancel')=>void;
}) {
  return <div className="space-y-2 rounded-xl border border-teal-200 bg-white p-3">
    <strong>{summary}</strong>
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" disabled={busy} onClick={()=>decide('cancel')}>Reject</Button>
      <Button size="sm" disabled={busy} onClick={()=>decide('confirm')}>Confirm &amp; Recalculate</Button>
    </div>
  </div>;
}
