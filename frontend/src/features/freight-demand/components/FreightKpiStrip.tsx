import { Globe2, PackageCheck, PackageSearch, Truck } from 'lucide-react';
import { Card } from '@/components/ui';
import type { FreightKpiSummary } from '@/stores';
import { formatWeightTonnes, PLACEHOLDER_VALUE } from '@/utils';

export interface FreightKpiStripProps {
  summary: FreightKpiSummary;
  filteredSummary?: FreightKpiSummary;
  filtersActive?: boolean;
  isLoading?: boolean;
  hasError?: boolean;
}

export function FreightKpiStrip({
  summary,
  filteredSummary,
  filtersActive = false,
  isLoading = false,
  hasError = false,
}: FreightKpiStripProps) {
  const showUnavailable = isLoading || hasError;
  const activeSummary = filtersActive && filteredSummary ? filteredSummary : summary;

  const cards = [
    {
      label: 'Freight opportunities',
      value: showUnavailable ? PLACEHOLDER_VALUE : String(activeSummary.totalOpportunities),
      hint: filtersActive
        ? `of ${summary.totalOpportunities} total`
        : 'Market-benchmarked lanes',
      icon: PackageSearch,
      tone: 'text-[var(--color-navy-900)] bg-[var(--surface-muted)]',
    },
    {
      label: 'Confirmed cargo',
      value: showUnavailable
        ? PLACEHOLDER_VALUE
        : formatWeightTonnes(activeSummary.confirmedCargoKg),
      hint: 'Pilot baseline (unverified live)',
      icon: PackageCheck,
      tone: 'text-[var(--color-emerald-700)] bg-[var(--color-emerald-50)]',
    },
    {
      label: 'Available quoted cargo',
      value: showUnavailable
        ? PLACEHOLDER_VALUE
        : formatWeightTonnes(activeSummary.availableQuotedCargoKg),
      hint:
        !showUnavailable && activeSummary.unconfirmedCargoKg > 0
          ? `${formatWeightTonnes(activeSummary.unconfirmedCargoKg)} unconfirmed excl.`
          : 'Excl. unconfirmed',
      icon: Truck,
      tone: 'text-[#1d4ed8] bg-[#eff6ff]',
    },
    {
      label: 'Active demand regions',
      value: showUnavailable
        ? PLACEHOLDER_VALUE
        : String(activeSummary.activeDemandRegions),
      hint: 'Anakapalli · Vizag · Hyd',
      icon: Globe2,
      tone: 'text-[var(--color-teal-700)] bg-[var(--color-teal-50)]',
    },
  ] as const;

  return (
    <section
      aria-label="Freight demand summary indicators"
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4"
    >
      {cards.map(({ label, value, hint, icon: Icon, tone }) => (
        <Card
          key={label}
          className="v27-interactive-card flex min-w-0 items-center gap-3 overflow-hidden border-[#e2e8f0] bg-white px-4 py-3"
        >
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] ring-1 ring-inset ring-black/6 ${tone}`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
              {label}
            </p>
            <p className="font-display mt-0.5 text-xl font-bold text-[var(--text-primary)]">
              {value}
            </p>
            <p className="truncate text-[10px] text-[var(--text-subtle)]">{hint}</p>
          </div>
        </Card>
      ))}
    </section>
  );
}
