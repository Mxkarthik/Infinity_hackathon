import { ShieldCheck, Sliders } from 'lucide-react';
import { Badge } from '@/components/ui';
import type {
  FleetCandidateRecord,
  PlanningConstraints,
  PlanningUpdateProposal,
} from '../types/planning.types';

export interface PlanningConstraintsFormProps {
  constraints: PlanningConstraints;
  vehicles: readonly FleetCandidateRecord[];
  pendingProposals: readonly PlanningUpdateProposal[];
  onUpdateHard: (partial: Partial<PlanningConstraints['hardConstraints']>) => void;
  onUpdatePreferences: (partial: Partial<PlanningConstraints['preferences']>) => void;
  onConfirmProposal: (id: string) => void;
  onRejectProposal: (id: string) => void;
}

const inputClass =
  'h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--color-teal-700)] focus:outline-none';

function parseNullableNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function PlanningConstraintsForm({
  constraints,
  vehicles,
  pendingProposals,
  onUpdateHard,
  onUpdatePreferences,
  onConfirmProposal,
  onRejectProposal,
}: PlanningConstraintsFormProps) {
  const { hardConstraints, preferences } = constraints;
  const activePendingProposals = pendingProposals.filter(
    (p) => p.status === 'pending_confirmation',
  );

  return (
    <div className="space-y-3 text-xs">
      {/* Hard constraints */}
      <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-navy-900)]" aria-hidden="true" />
            Hard constraints
          </span>
          <Badge variant="neutral" className="px-1.5 py-0 text-[9px]">
            Must satisfy
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Max delivery allowance (min)
            </span>
            <input
              type="number"
              min={1}
              step={5}
              value={hardConstraints.deliveryAllowanceMinutes}
              onChange={(e) => {
                const val = Number(e.target.value);
                onUpdateHard({
                  deliveryAllowanceMinutes: Number.isFinite(val) ? val : 0,
                });
              }}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Min payload (kg)
            </span>
            <input
              type="number"
              min={0}
              step={500}
              value={hardConstraints.minPayloadKg}
              onChange={(e) => {
                const val = Number(e.target.value);
                onUpdateHard({ minPayloadKg: Number.isFinite(val) ? val : 0 });
              }}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Loading / unloading (min)
            </span>
            <input
              type="number"
              min={0}
              step={5}
              value={hardConstraints.loadingUnloadingMinutes}
              onChange={(e) => {
                const val = Number(e.target.value);
                onUpdateHard({
                  loadingUnloadingMinutes: Number.isFinite(val) ? val : 0,
                });
              }}
              className={inputClass}
            />
          </label>

          <label className="space-y-1">
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Pinned vehicle
            </span>
            <select
              value={hardConstraints.pinnedVehicleId ?? ''}
              onChange={(e) =>
                onUpdateHard({ pinnedVehicleId: e.target.value || null })
              }
              className={inputClass}
            >
              <option value="">None (evaluate pool)</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.id} ({v.ownershipType}, {v.payloadCapacityKg / 1000} t)
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-[var(--text-secondary)]">
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={hardConstraints.requireAvailableVehicle}
              onChange={(e) =>
                onUpdateHard({ requireAvailableVehicle: e.target.checked })
              }
            />
            Require available vehicle
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={hardConstraints.requireAvailableDriver}
              onChange={(e) =>
                onUpdateHard({ requireAvailableDriver: e.target.checked })
              }
            />
            Require available driver
          </label>
        </div>
      </div>

      {/* Preferences */}
      <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
            <Sliders className="h-3.5 w-3.5 text-[var(--color-teal-700)]" aria-hidden="true" />
            Preferences
          </span>
          <Badge variant="brand" className="px-1.5 py-0 text-[9px]">
            Soft target
          </Badge>
        </div>

        <div className="grid grid-cols-2 items-end gap-2">
          <label className="space-y-1">
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Max budget (INR, opt.)
            </span>
            <input
              type="number"
              min={0}
              step={100}
              placeholder="No limit"
              value={preferences.maxBudgetInr ?? ''}
              onChange={(e) =>
                onUpdatePreferences({ maxBudgetInr: parseNullableNumber(e.target.value) })
              }
              className={inputClass}
            />
          </label>

          <label className="inline-flex h-8 items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={preferences.allowTollRoads}
              onChange={(e) =>
                onUpdatePreferences({ allowTollRoads: e.target.checked })
              }
            />
            Allow toll roads
          </label>
        </div>
      </div>

      {/* Pending voice/manual confirmation proposals (voice capture arrives in a later phase) */}
      {activePendingProposals.length > 0 ? (
        <div className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/60 p-2.5">
          <p className="text-[10px] font-semibold text-[var(--color-amber-800)]">
            Pending confirmation proposals (unapplied)
          </p>
          {activePendingProposals.map((proposal) => (
            <div
              key={proposal.id}
              className="flex items-center justify-between gap-2 text-[10px]"
            >
              <span>
                {proposal.field}: {String(proposal.previousValue)} →{' '}
                <strong>{String(proposal.proposedValue)}</strong>
              </span>
              <span className="flex gap-1">
                <button
                  type="button"
                  onClick={() => onConfirmProposal(proposal.id)}
                  className="rounded bg-[var(--color-emerald-600)] px-1.5 py-0.5 font-medium text-white"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => onRejectProposal(proposal.id)}
                  className="rounded border border-[var(--border-default)] bg-white px-1.5 py-0.5"
                >
                  Reject
                </button>
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[10px] text-[var(--text-subtle)]">
          Voice-agent proposal schema ready: future updates (e.g. changing delivery
          allowance from 120 to 80 min) require owner confirmation before mutating state.
        </p>
      )}
    </div>
  );
}
