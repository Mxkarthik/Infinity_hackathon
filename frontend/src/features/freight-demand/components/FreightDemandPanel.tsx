import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Database,
  Loader2,
  PackageSearch,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { FREIGHT_STATUS_LABELS } from '@/components/map/map.config';
import { Badge, Button, Card, EmptyState, type BadgeVariant } from '@/components/ui';
import type { FreightFiltersState } from '@/stores';
import type {
  ApiError,
  DataSourceMode,
  FreightAvailabilityStatus,
  FreightOpportunity,
} from '@/types';
import {
  cn,
  formatCurrencyInr,
  formatPickupWindow,
  formatWeightTonnes,
} from '@/utils';
import { FreightDetailsCard } from './FreightDetailsCard';
import { FreightFilters } from './FreightFilters';

export interface FreightDemandPanelProps {
  opportunities: readonly FreightOpportunity[];
  totalCount: number;
  selectedFreight: FreightOpportunity | null;
  selectedShipmentForPlanningId?: string | null;
  filters: FreightFiltersState;
  filtersActive: boolean;
  cargoCategories: readonly string[];
  status: 'idle' | 'loading' | 'success' | 'error';
  error: ApiError | null;
  dataMode: DataSourceMode;
  dataSourceLabel: string;
  onSelectFreight: (freightId: string | null) => void;
  onUpdateFilters: (partial: Partial<FreightFiltersState>) => void;
  onResetFilters: () => void;
  onRetryLoad: () => void;
  onPlanShipment: (freight: FreightOpportunity) => void;
  defaultFiltersOpen?: boolean;
  className?: string;
}

const statusVariantMap: Record<FreightAvailabilityStatus, BadgeVariant> = {
  confirmed: 'positive',
  available: 'brand',
  unconfirmed: 'warning',
  unavailable: 'neutral',
};

const statusAccentBorder: Record<FreightAvailabilityStatus, string> = {
  confirmed: 'border-l-[var(--color-emerald-600)]',
  available: 'border-l-[#2563eb]',
  unconfirmed: 'border-l-[var(--color-orange-600)]',
  unavailable: 'border-l-[var(--color-slate-400)]',
};

export function FreightDemandPanel({
  opportunities,
  totalCount,
  selectedFreight,
  selectedShipmentForPlanningId,
  filters,
  filtersActive,
  cargoCategories,
  status,
  error,
  dataMode,
  dataSourceLabel,
  onSelectFreight,
  onUpdateFilters,
  onResetFilters,
  onRetryLoad,
  onPlanShipment,
  defaultFiltersOpen = false,
  className,
}: FreightDemandPanelProps) {
  const [filtersOpen, setFiltersOpen] = useState(defaultFiltersOpen);

  return (
    <Card className={cn('flex h-full min-h-[420px] flex-col overflow-hidden', className)}>
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-[var(--text-primary)]">
              Freight explorer
            </h2>
            <Badge variant={dataMode === 'api' ? 'positive' : 'warning'} className="px-2 py-0 text-[10px]">
              {opportunities.length} / {totalCount}
            </Badge>
          </div>
          <p className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-[var(--text-muted)]">
            <Database className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{dataSourceLabel}</span>
          </p>
        </div>

        <Button
          variant={filtersOpen || filtersActive ? 'secondary' : 'outline'}
          size="sm"
          onClick={() => setFiltersOpen((prev) => !prev)}
          aria-expanded={filtersOpen}
          className="h-7 shrink-0 px-2.5 text-[11px]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Filters
          {filtersActive ? (
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-teal-700)]" aria-hidden="true" />
          ) : null}
        </Button>
      </div>

      {/* Collapsible Filter Controls */}
      {filtersOpen ? (
        <div className="border-b border-[var(--border-subtle)] p-3">
          <FreightFilters
            filters={filters}
            cargoCategories={cargoCategories}
            filtersActive={filtersActive}
            onChange={onUpdateFilters}
            onReset={onResetFilters}
          />
        </div>
      ) : null}

      {/* Scrollable Exploration Area */}
      <div className="flex-1 overflow-y-auto p-3">
        {status === 'loading' ? (
          <div className="flex h-40 items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--color-teal-700)]" aria-hidden="true" />
            Loading freight opportunities…
          </div>
        ) : null}

        {status === 'error' ? (
          <div
            role="alert"
            className="rounded-[var(--radius-lg)] border border-[var(--color-orange-200)] bg-[var(--color-orange-50)] p-4 text-center"
          >
            <AlertTriangle className="mx-auto mb-2 h-5 w-5 text-[var(--color-orange-600)]" aria-hidden="true" />
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Failed to load freight data ({dataMode === 'api' ? 'API' : 'Mock'})
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              {error?.message ?? 'The configured data source returned an error.'}
            </p>
            <Button variant="primary" size="sm" className="mt-3" onClick={onRetryLoad}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : null}

        {status !== 'loading' && status !== 'error' ? (
          <div className="space-y-3">
            {/* Selected Freight Details View */}
            {selectedFreight ? (
              <FreightDetailsCard
                freight={selectedFreight}
                isSelectedForPlanning={selectedShipmentForPlanningId === selectedFreight.id}
                onClose={() => onSelectFreight(null)}
                onPlanShipment={onPlanShipment}
              />
            ) : null}

            {/* Freight Cards List */}
            {opportunities.length === 0 ? (
              <div className="space-y-2">
                <EmptyState
                  icon={PackageSearch}
                  title="No matching freight"
                  description="Adjust your origin, destination, category, status, or weight filters to view opportunities."
                />
                {filtersActive ? (
                  <Button variant="outline" size="sm" className="w-full" onClick={onResetFilters}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset all filters
                  </Button>
                ) : null}
              </div>
            ) : (
              <ul className="space-y-2" aria-label="Freight opportunities">
                {opportunities.map((freight) => {
                  const isSelected = selectedFreight?.id === freight.id;
                  return (
                    <li key={freight.id}>
                      <button
                        type="button"
                        onClick={() => onSelectFreight(freight.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          'w-full rounded-[var(--radius-md)] border border-l-[3px] bg-[var(--surface-card)] px-3 py-2.5 text-left transition-colors',
                          'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-teal-700)]',
                          statusAccentBorder[freight.availabilityStatus],
                          isSelected
                            ? 'border-[var(--color-teal-700)] bg-[var(--color-teal-50)]/60 ring-1 ring-[var(--color-teal-700)]/20'
                            : 'border-[var(--border-default)] hover:bg-[var(--surface-subtle)]',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[var(--text-primary)]">
                            {freight.id}
                          </span>
                          <Badge
                            variant={statusVariantMap[freight.availabilityStatus]}
                            className="px-2 py-0 text-[10px]"
                          >
                            {FREIGHT_STATUS_LABELS[freight.availabilityStatus]}
                          </Badge>
                        </div>

                        <p className="mt-1 truncate text-xs font-semibold text-[var(--text-primary)]">
                          {freight.cargoCategory}
                        </p>

                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                          <span>{freight.origin}</span>
                          <ArrowRight className="h-3 w-3 text-[var(--text-subtle)]" aria-hidden="true" />
                          <span>{freight.destination}</span>
                        </div>

                        <div className="mt-2 flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {formatWeightTonnes(freight.weightKg)}
                          </span>
                          <span className="font-semibold text-[var(--color-teal-700)]">
                            {formatCurrencyInr(freight.quotedRevenueInr, freight.currency)}
                          </span>
                        </div>

                        <p className="mt-1 truncate text-[10px] text-[var(--text-muted)]">
                          Pickup: {formatPickupWindow(freight.pickupWindowStart, freight.pickupWindowEnd)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
