import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Pin,
  PinOff,
  Truck,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { cn, formatCurrencyInr, formatWeightTonnes } from '@/utils';
import type { VehicleEligibilityAssessment } from '../types/planning.types';

export interface VehicleCandidateWorkspaceProps {
  assessments: readonly VehicleEligibilityAssessment[];
  focusedVehicleId: string | null;
  onFocusVehicle: (vehicleId: string) => void;
  onTogglePinVehicle: (vehicleId: string) => void;
}

type CandidateFilter = 'all' | 'eligible' | 'leased' | 'spot';

export function VehicleCandidateWorkspace({
  assessments,
  focusedVehicleId,
  onFocusVehicle,
  onTogglePinVehicle,
}: VehicleCandidateWorkspaceProps) {
  const [filter, setFilter] = useState<CandidateFilter>('all');
  const [showRejected, setShowRejected] = useState(false);

  const { activeList, rejectedList } = useMemo(() => {
    const filtered = assessments.filter((item) => {
      if (filter === 'eligible') return item.status === 'eligible';
      if (filter === 'leased') return item.vehicle.ownershipType === 'leased';
      if (filter === 'spot') return item.vehicle.ownershipType === 'spot';
      return true;
    });

    // When viewing "All", keep eligible/pending prominently visible and rejected expandable
    if (filter === 'all') {
      return {
        activeList: filtered.filter((i) => i.status !== 'ineligible'),
        rejectedList: filtered.filter((i) => i.status === 'ineligible'),
      };
    }

    return {
      activeList: filtered.filter((i) => i.status !== 'ineligible'),
      rejectedList: filtered.filter((i) => i.status === 'ineligible'),
    };
  }, [assessments, filter]);

  const filterOptions: ReadonlyArray<{ id: CandidateFilter; label: string }> = [
    { id: 'all', label: `All (${assessments.length})` },
    {
      id: 'eligible',
      label: `Eligible (${assessments.filter((a) => a.status === 'eligible').length})`,
    },
    {
      id: 'leased',
      label: `Leased (${assessments.filter((a) => a.vehicle.ownershipType === 'leased').length})`,
    },
    {
      id: 'spot',
      label: `Spot (${assessments.filter((a) => a.vehicle.ownershipType === 'spot').length})`,
    },
  ];

  const renderOwnershipBadge = (ownership: 'leased' | 'spot') =>
    ownership === 'spot' ? (
      <span className="inline-flex items-center rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2 py-0.5 text-[10px] font-semibold text-[#1d4ed8]">
        Spot
      </span>
    ) : (
      <span className="inline-flex items-center rounded-full border border-[var(--color-teal-100)] bg-[var(--color-teal-50)] px-2 py-0.5 text-[10px] font-semibold text-[#006452]">
        Leased
      </span>
    );

  const renderStatusBadge = (status: VehicleEligibilityAssessment['status']) => (
    <Badge
      variant={
        status === 'eligible'
          ? 'positive'
          : status === 'pending_verification'
            ? 'warning'
            : 'neutral'
      }
      className={cn(
        'text-[10px]',
        status === 'ineligible' && 'border-red-200 bg-red-50 text-red-700',
      )}
    >
      {status === 'eligible'
        ? 'Eligible'
        : status === 'pending_verification'
          ? 'Pending review'
          : 'Ineligible'}
    </Badge>
  );

  const renderRows = (list: readonly VehicleEligibilityAssessment[]) => (
    <>
      {/* Desktop compact table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[820px] border-collapse text-left text-[11px]">
          <thead className="border-y border-[var(--border-subtle)] bg-[var(--surface-subtle)]/80 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
            <tr>
              <th className="px-3.5 py-2">Vehicle</th>
              <th className="px-2.5 py-2">Class</th>
              <th className="px-2.5 py-2">Payload</th>
              <th className="px-2.5 py-2">Region</th>
              <th className="px-2.5 py-2">Availability</th>
              <th className="px-2.5 py-2">Efficiency</th>
              <th className="px-2.5 py-2">Spot Quote</th>
              <th className="px-2.5 py-2">Cargo Fit</th>
              <th className="px-2.5 py-2">Status &amp; Reason</th>
              <th className="px-3.5 py-2 text-right">Manual Pin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {list.map((item) => {
              const { vehicle, status, reasons, confirmedUtilizationPercent, isPinned } = item;
              const isFocused = focusedVehicleId === vehicle.id;
              return (
                <tr
                  key={vehicle.id}
                  className={cn(
                    'transition-colors hover:bg-[var(--surface-subtle)]/75',
                    (isPinned || isFocused) && 'bg-[#e3f2ea]/45',
                  )}
                >
                  <td className="px-3.5 py-2.5">
                    <button
                      type="button"
                      onClick={() => onFocusVehicle(vehicle.id)}
                      className="font-mono font-bold text-[#0b292c] hover:text-[#006452] hover:underline"
                    >
                      {vehicle.id}
                    </button>
                    <p className="text-[10px] text-[var(--text-muted)]">{vehicle.vehicleType}</p>
                  </td>
                  <td className="px-2.5 py-2.5">{renderOwnershipBadge(vehicle.ownershipType)}</td>
                  <td className="px-2.5 py-2.5 font-semibold text-[var(--text-primary)]">
                    {formatWeightTonnes(vehicle.payloadCapacityKg)}
                  </td>
                  <td className="px-2.5 py-2.5 text-[var(--text-secondary)]">
                    {vehicle.currentHub}
                  </td>
                  <td className="px-2.5 py-2.5 capitalize text-[var(--text-secondary)]">
                    {vehicle.availabilityStatus.replace('_', ' ')}
                  </td>
                  <td className="px-2.5 py-2.5 text-[var(--text-secondary)]">
                    {vehicle.mileageKmPerLitre !== null ? `${vehicle.mileageKmPerLitre} km/L` : 'All-in quote'}
                  </td>
                  <td className="px-2.5 py-2.5 text-[var(--text-secondary)]">
                    {vehicle.spotQuotation ? (
                      <div>
                        <span className="font-semibold text-[#0b292c]">
                          {formatCurrencyInr(vehicle.spotQuotation.amountInr)}
                        </span>
                        <p className="text-[9.5px] text-[var(--text-muted)]">
                          {vehicle.spotQuotation.quotationId}
                        </p>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-2.5 py-2.5">
                    <span
                      className={cn(
                        'font-semibold',
                        confirmedUtilizationPercent > 100
                          ? 'text-red-700'
                          : 'text-[var(--text-primary)]',
                      )}
                    >
                      {confirmedUtilizationPercent}%
                    </span>
                    <p className="text-[9.5px] text-[var(--text-muted)]">
                      {confirmedUtilizationPercent <= 100 ? 'Fits load' : 'Exceeds cap'}
                    </p>
                  </td>
                  <td className="max-w-[230px] px-2.5 py-2.5">
                    {renderStatusBadge(status)}
                    <p className="mt-1 text-[10px] leading-snug text-[var(--text-secondary)]">
                      {reasons[0]}
                    </p>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <Button
                      variant={isPinned ? 'primary' : 'outline'}
                      size="sm"
                      onClick={() => onTogglePinVehicle(vehicle.id)}
                      disabled={status === 'ineligible' && !isPinned}
                      className="h-7 whitespace-nowrap px-2.5 text-[10px]"
                    >
                      {isPinned ? (
                        <>
                          <PinOff className="h-3 w-3" aria-hidden="true" />
                          Pinned
                        </>
                      ) : (
                        <>
                          <Pin className="h-3 w-3" aria-hidden="true" />
                          Pin
                        </>
                      )}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Responsive mobile cards */}
      <div className="space-y-2 p-3 md:hidden">
        {list.map((item) => {
          const { vehicle, status, reasons, confirmedUtilizationPercent, isPinned } = item;
          return (
            <div
              key={vehicle.id}
              className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-white/90 p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onFocusVehicle(vehicle.id)}
                      className="font-mono font-bold text-[#0b292c]"
                    >
                      {vehicle.id}
                    </button>
                    {renderOwnershipBadge(vehicle.ownershipType)}
                    {renderStatusBadge(status)}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {vehicle.vehicleType} · {vehicle.currentHub}
                  </p>
                </div>
                <Button
                  variant={isPinned ? 'primary' : 'outline'}
                  size="sm"
                  disabled={status === 'ineligible' && !isPinned}
                  onClick={() => onTogglePinVehicle(vehicle.id)}
                  className="h-7 shrink-0 px-2 text-[10px]"
                >
                  {isPinned ? 'Unpin' : 'Pin'}
                </Button>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-[10px]">
                <div>
                  <span className="text-[var(--text-subtle)]">Payload</span>
                  <p className="font-semibold">{formatWeightTonnes(vehicle.payloadCapacityKg)}</p>
                </div>
                <div>
                  <span className="text-[var(--text-subtle)]">Cargo Fit</span>
                  <p className={cn('font-semibold', confirmedUtilizationPercent > 100 && 'text-red-700')}>
                    {confirmedUtilizationPercent}%
                  </p>
                </div>
                <div>
                  <span className="text-[var(--text-subtle)]">Quote/Eff.</span>
                  <p className="font-semibold">
                    {vehicle.spotQuotation
                      ? formatCurrencyInr(vehicle.spotQuotation.amountInr)
                      : vehicle.mileageKmPerLitre !== null
                        ? `${vehicle.mileageKmPerLitre} km/L`
                        : '—'}
                  </p>
                </div>
              </div>
              <p className="mt-1.5 text-[10px] text-[var(--text-secondary)]">{reasons[0]}</p>
            </div>
          );
        })}
      </div>
    </>
  );

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/75 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#eff6ff] text-[#1d4ed8] ring-1 ring-inset ring-[#bfdbfe]">
            <Truck className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Vehicle Candidate Comparison
            </h3>
            <p className="text-[10px] text-[var(--text-muted)]">
              Pre-evaluation screening only — no vehicle is labeled optimal prior to simulation
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="Filter vehicle candidates"
          className="inline-flex flex-wrap items-center rounded-[var(--radius-md)] border border-[var(--border-default)] bg-white/80 p-0.5 text-[10.5px]"
        >
          {filterOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={filter === opt.id}
              onClick={() => setFilter(opt.id)}
              className={cn(
                'rounded-[var(--radius-sm)] px-2.5 py-1 font-medium transition-colors',
                filter === opt.id
                  ? 'bg-[#0b292c] text-[#9cebc6]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {activeList.length > 0 ? (
        renderRows(activeList)
      ) : (
        <p className="px-4 py-5 text-center text-xs text-[var(--text-muted)]">
          No eligible or pending candidates match the selected filter.
        </p>
      )}

      {/* Expandable Rejected / Ineligible Candidates */}
      {rejectedList.length > 0 ? (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60">
          <button
            type="button"
            onClick={() => setShowRejected((prev) => !prev)}
            aria-expanded={showRejected}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-red-700 hover:bg-red-50/50"
          >
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Rejected / ineligible candidates ({rejectedList.length})
            </span>
            {showRejected ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {showRejected ? renderRows(rejectedList) : null}
        </div>
      ) : null}
    </Card>
  );
}
