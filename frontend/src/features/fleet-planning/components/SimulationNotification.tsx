import { useEffect } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { formatCurrencyInr } from '@/utils';

export interface SimulationNotificationProps {
  visible: boolean;
  strategyLabel?: string | null;
  expenditureInr?: number | null;
  contributionInr?: number | null;
  onDismiss: () => void;
}

/**
 * Compact floating glassmorphic success notification (auto-dismisses after 6s).
 * Never displayed on simulation failure or before valid evaluator output arrives.
 */
export function SimulationNotification({
  visible,
  strategyLabel,
  expenditureInr,
  contributionInr,
  onDismiss,
}: SimulationNotificationProps) {
  useEffect(() => {
    if (!visible) return;
    const id = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(id);
  }, [visible, onDismiss]);

  if (!visible) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fleet-planning-toast fp-toast-enter fixed bottom-4 left-1/2 z-[900] flex w-[min(340px,calc(100vw-2rem))] -translate-x-1/2 items-start justify-between gap-2.5 px-3.5 py-2 text-xs text-[#10242d] xl:top-[98px] xl:right-[418px] xl:bottom-auto xl:left-auto xl:w-[300px] xl:translate-x-0"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#059669]/15 text-[#059669]">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-[#064e3b]">Simulation complete</p>
          <p className="mt-0.5 text-[11px] text-[#334155]">
            Transportation strategies evaluated successfully.
            {strategyLabel ? ` Recommended: ${strategyLabel.split(' — ')[0]}.` : ''}
          </p>
          {expenditureInr !== null &&
          expenditureInr !== undefined &&
          contributionInr !== null &&
          contributionInr !== undefined ? (
            <p className="mt-1 font-mono text-[10.5px] font-semibold text-[#087568]">
              Exp. {formatCurrencyInr(expenditureInr)} · Contrib. {formatCurrencyInr(contributionInr)}
            </p>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss simulation notification"
        className="rounded-lg p-1 text-[#647780] hover:bg-black/5 hover:text-[#10242d]"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
