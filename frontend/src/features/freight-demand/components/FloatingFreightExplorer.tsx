import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Loader2,
  PackageSearch,
  PanelRightClose,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { FREIGHT_STATUS_LABELS } from '@/components/map/map.config';
import { Button, EmptyState } from '@/components/ui';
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

export interface FloatingFreightExplorerProps {
  /** Full unfiltered opportunity list (used for live quick-filter counts) */
  allOpportunities: readonly FreightOpportunity[];
  /** Filtered opportunities displayed in the panel and synced to map markers */
  opportunities: readonly FreightOpportunity[];
  selectedFreight: FreightOpportunity | null;
  selectedShipmentForPlanningId?: string | null;
  filters: FreightFiltersState;
  filtersActive: boolean;
  cargoCategories: readonly string[];
  status: 'idle' | 'loading' | 'success' | 'error';
  error: ApiError | null;
  dataMode: DataSourceMode;
  dataSourceLabel: string;
  isOpen: boolean;
  defaultFiltersOpen?: boolean;
  onSetOpen: (open: boolean) => void;
  onSelectFreight: (freightId: string | null) => void;
  onUpdateFilters: (partial: Partial<FreightFiltersState>) => void;
  onResetFilters: () => void;
  onRetryLoad: () => void;
  onPlanShipment: (freight: FreightOpportunity) => void;
  /** Reports measured desktop panel width so MapView applies camera padding without overlap */
  onMeasuredWidthChange?: (widthPx: number) => void;
}

const STATUS_STYLE: Record<
  FreightAvailabilityStatus,
  { dot: string; badge: string; accent: string }
> = {
  confirmed: {
    dot: 'bg-[#059669]',
    badge: 'border-[#a7f3d0] bg-[#ecfdf5] text-[#065f46]',
    accent: 'border-l-[#059669]',
  },
  available: {
    dot: 'bg-[#2563eb]',
    badge: 'border-[#bfdbfe] bg-[#eff6ff] text-[#1d4ed8]',
    accent: 'border-l-[#2563eb]',
  },
  unconfirmed: {
    dot: 'bg-[#d97706]',
    badge: 'border-[#fde68a] bg-[#fffbeb] text-[#92400e]',
    accent: 'border-l-[#d97706]',
  },
  unavailable: {
    dot: 'bg-[#64748b]',
    badge: 'border-[#cbd5e1] bg-[#f1f5f9] text-[#475569]',
    accent: 'border-l-[#94a3b8]',
  },
};

const QUICK_FILTERS: ReadonlyArray<{
  id: FreightAvailabilityStatus | 'all';
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'available', label: 'Available' },
  { id: 'unconfirmed', label: 'Unconfirmed' },
];

type MobileSheetHeight = 'partial' | 'full';

/**
 * Floating opaque-white Freight Explorer contained strictly inside MapWorkspace.
 * - Desktop (`md:`+): upper-right floating card (348–392px) collapsing smoothly to
 *   a compact `Freight · N` launcher pill with focus restoration and zero map reload.
 * - Mobile (`< md`): rounded bottom sheet with collapsed pill, partial, and full modes.
 */
export function FloatingFreightExplorer({
  allOpportunities,
  opportunities,
  selectedFreight,
  selectedShipmentForPlanningId,
  filters,
  filtersActive,
  cargoCategories,
  status,
  error,
  dataMode,
  dataSourceLabel,
  isOpen,
  defaultFiltersOpen = false,
  onSetOpen,
  onSelectFreight,
  onUpdateFilters,
  onResetFilters,
  onRetryLoad,
  onPlanShipment,
  onMeasuredWidthChange,
}: FloatingFreightExplorerProps) {
  const [filtersOpen, setFiltersOpen] = useState(defaultFiltersOpen);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<MobileSheetHeight>('partial');

  const panelRef = useRef<HTMLElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const collapseBtnRef = useRef<HTMLButtonElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const userToggledRef = useRef(false);

  // Measure actual rendered desktop width for camera padding & popup offsets
  useEffect(() => {
    const el = panelRef.current;
    if (!onMeasuredWidthChange) return;

    const report = () => {
      if (!isOpen || typeof window === 'undefined' || window.innerWidth < 768) {
        onMeasuredWidthChange(0);
        return;
      }
      onMeasuredWidthChange(Math.round(el?.getBoundingClientRect().width ?? 0));
    };

    report();
    if (!el || typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', report);
      return () => window.removeEventListener('resize', report);
    }

    const observer = new ResizeObserver(report);
    observer.observe(el);
    window.addEventListener('resize', report);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', report);
    };
  }, [isOpen, onMeasuredWidthChange]);

  // Restore keyboard focus cleanly after explicit user collapse/expand
  useEffect(() => {
    if (!userToggledRef.current) return;
    userToggledRef.current = false;
    const id = window.setTimeout(() => {
      if (isOpen) {
        collapseBtnRef.current?.focus();
      } else {
        launcherRef.current?.focus();
      }
    }, 60);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  // Auto-scroll selected card into view when expanded (bidirectional map sync)
  useEffect(() => {
    if (!isOpen || !selectedFreight) return;
    const target = cardRefs.current.get(selectedFreight.id);
    if (target) {
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [isOpen, selectedFreight]);

  // Reset inline details drawer when selection clears
  useEffect(() => {
    if (!selectedFreight) {
      setDetailsOpen(false);
    }
  }, [selectedFreight]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: allOpportunities.length,
      confirmed: 0,
      available: 0,
      unconfirmed: 0,
      unavailable: 0,
    };
    for (const item of allOpportunities) {
      counts[item.availabilityStatus] = (counts[item.availabilityStatus] ?? 0) + 1;
    }
    return counts;
  }, [allOpportunities]);

  const totalVisibleKg = useMemo(
    () => opportunities.reduce((sum, item) => sum + item.weightKg, 0),
    [opportunities],
  );

  const handleToggleOpen = (nextOpen: boolean) => {
    userToggledRef.current = true;
    onSetOpen(nextOpen);
  };

  const countLabel = `${opportunities.length} ${opportunities.length === 1 ? 'freight opportunity' : 'freight opportunities'}`;

  return (
    <>
      {/* Collapsed Floating Launcher Pill (Desktop upper-right / Mobile bottom-right) */}
      <button
        ref={launcherRef}
        type="button"
        onClick={() => handleToggleOpen(true)}
        aria-expanded={isOpen}
        aria-controls="floating-freight-explorer"
        aria-label={`Expand Freight Explorer (${opportunities.length} opportunities)`}
        title="Expand Freight Explorer"
        className={cn(
          'absolute z-20 inline-flex items-center gap-2 rounded-full border border-[#e2e8f0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0f172a]',
          'shadow-[0_1px_2px_rgba(15,23,42,0.06),0_10px_24px_-8px_rgba(15,23,42,0.18)]',
          'hover:border-[#0f766e]/40 hover:bg-[#edf9f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]',
          'right-3 bottom-3 md:top-3.5 md:right-3.5 md:bottom-auto',
          'motion-safe:transition-all motion-safe:duration-200',
          isOpen
            ? 'pointer-events-none invisible scale-95 opacity-0'
            : 'pointer-events-auto visible scale-100 opacity-100',
        )}
      >
        <PackageSearch className="h-4 w-4 text-[#0f766e]" aria-hidden="true" />
        <span>Freight · {opportunities.length}</span>
        <ChevronLeft className="hidden h-3.5 w-3.5 text-[#64748b] md:block" aria-hidden="true" />
        <ChevronUp className="h-3.5 w-3.5 text-[#64748b] md:hidden" aria-hidden="true" />
      </button>

      {/* Expanded Floating Panel (Desktop upper-right card / Mobile rounded bottom sheet) */}
      <aside
        ref={panelRef}
        id="floating-freight-explorer"
        aria-label="Floating Freight Explorer"
        aria-hidden={!isOpen}
        className={cn(
          'absolute z-20 flex flex-col overflow-hidden rounded-[22px] border border-[#e2e8f0] bg-white',
          'shadow-[0_1px_3px_rgba(15,23,42,0.06),0_16px_38px_-12px_rgba(15,23,42,0.18)]',
          // Mobile bottom sheet positioning & safe-area padding
          'inset-x-2 bottom-2 pb-[env(safe-area-inset-bottom)]',
          mobileSheet === 'full' ? 'h-[80%]' : 'h-[48%]',
          // Desktop upper-right floating panel (attribution now lives bottom-left)
          'md:inset-x-auto md:top-4 md:right-4 md:bottom-4 md:h-auto md:w-[308px] md:pb-0 lg:w-[316px] xl:w-[388px] 2xl:w-[400px]',
          'motion-safe:transition-[transform,opacity] motion-safe:duration-200 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]',
          isOpen
            ? 'pointer-events-auto visible translate-y-0 opacity-100 md:translate-x-0 md:translate-y-0'
            : 'pointer-events-none invisible translate-y-6 opacity-0 md:translate-x-6 md:translate-y-0',
        )}
      >
        {/* 1. Fixed Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#e2e8f0] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[#edf9f5] text-[#0f766e] ring-1 ring-inset ring-[#99f6e4]/60">
              <PackageSearch className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display truncate text-sm font-bold leading-tight text-[#0f172a]">
                Freight Explorer
              </h2>
              <p className="truncate text-[11px] text-[#64748b]">
                {countLabel} · {dataMode === 'api' ? 'Live API' : 'Market benchmarks'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* Mobile partial/full sheet height toggle */}
            <button
              type="button"
              onClick={() => setMobileSheet((s) => (s === 'full' ? 'partial' : 'full'))}
              aria-label={mobileSheet === 'full' ? 'Reduce sheet height' : 'Expand sheet height'}
              className="rounded-lg p-1.5 text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-[#0f766e] md:hidden"
            >
              {mobileSheet === 'full' ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              ref={collapseBtnRef}
              type="button"
              onClick={() => handleToggleOpen(false)}
              aria-expanded={isOpen}
              aria-controls="floating-freight-explorer"
              aria-label="Collapse Freight Explorer"
              title="Collapse Freight Explorer"
              className="rounded-lg p-1.5 text-[#64748b] transition-colors hover:bg-[#f1f5f9] hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-[#0f766e]"
            >
              <PanelRightClose className="hidden h-4 w-4 md:block" aria-hidden="true" />
              <ChevronDown className="h-4 w-4 md:hidden" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 2. Fixed Search & Quick Filters Area */}
        <div className="shrink-0 space-y-2 border-b border-[#e2e8f0] bg-[#f8fafc]/80 px-3.5 py-2.5">
          <div className="flex items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#64748b]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={filters.searchQuery}
                onChange={(e) => onUpdateFilters({ searchQuery: e.target.value })}
                placeholder="Search freight or location"
                aria-label="Search freight or location"
                className="h-8 w-full rounded-[10px] border border-[#e2e8f0] bg-white pr-7 pl-8 text-xs text-[#0f172a] placeholder:text-[#94a3b8] focus:border-[#0f766e] focus:outline-none"
              />
              {filters.searchQuery ? (
                <button
                  type="button"
                  onClick={() => onUpdateFilters({ searchQuery: '' })}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0f172a]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              aria-label="Toggle advanced freight filters"
              title="More filters"
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1 rounded-[10px] border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#0f766e]',
                filtersOpen || filtersActive
                  ? 'border-[#0f766e]/40 bg-[#edf9f5] text-[#0f766e]'
                  : 'border-[#e2e8f0] bg-white text-[#475569] hover:bg-[#f1f5f9]',
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Filters</span>
            </button>
          </div>

          {/* Quick Status Pills */}
          <div
            role="group"
            aria-label="Quick freight status filters"
            className="flex flex-wrap items-center gap-1"
          >
            {QUICK_FILTERS.map((qf) => {
              const active = filters.availabilityStatus === qf.id;
              const count = statusCounts[qf.id] ?? 0;
              return (
                <button
                  key={qf.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateFilters({ availabilityStatus: qf.id })}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[#0f766e]',
                    active
                      ? 'border-[#0f766e] bg-[#0f766e] text-white'
                      : 'border-[#e2e8f0] bg-white text-[#475569] hover:border-[#cbd5e1] hover:bg-[#f8fafc]',
                  )}
                >
                  {qf.id !== 'all' && !active ? (
                    <span
                      className={cn('h-1.5 w-1.5 rounded-full', STATUS_STYLE[qf.id].dot)}
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>{qf.label}</span>
                  <span className={active ? 'text-white/85' : 'text-[#94a3b8]'}>{count}</span>
                </button>
              );
            })}

            {filtersActive ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="ml-auto inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium text-[#0f766e] hover:underline"
              >
                <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                Reset
              </button>
            ) : null}
          </div>

          {filtersOpen ? (
            <div className="pt-1">
              <FreightFilters
                filters={filters}
                cargoCategories={cargoCategories}
                filtersActive={filtersActive}
                onChange={onUpdateFilters}
                onReset={onResetFilters}
              />
            </div>
          ) : null}
        </div>

        {/* 3. Independently Scrollable Freight Opportunity List */}
        <div
          className="freight-thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2.5"
          aria-label="Scrollable freight opportunities list"
        >
          {status === 'loading' ? (
            <div className="flex h-36 items-center justify-center gap-2 text-xs text-[#64748b]">
              <Loader2 className="h-4 w-4 animate-spin text-[#0f766e]" aria-hidden="true" />
              Loading freight opportunities…
            </div>
          ) : null}

          {status === 'error' ? (
            <div
              role="alert"
              className="rounded-[14px] border border-[#fed7aa] bg-[#fff7ed] p-4 text-center"
            >
              <AlertTriangle className="mx-auto mb-2 h-5 w-5 text-[#d97706]" aria-hidden="true" />
              <p className="text-xs font-semibold text-[#0f172a]">
                Failed to load freight ({dataMode === 'api' ? 'API' : 'Mock'})
              </p>
              <p className="mt-1 text-[11px] text-[#64748b]">
                {error?.message ?? 'The configured data source returned an error.'}
              </p>
              <Button variant="primary" size="sm" className="mt-3" onClick={onRetryLoad}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
            </div>
          ) : null}

          {status !== 'loading' && status !== 'error' ? (
            detailsOpen && selectedFreight ? (
              <FreightDetailsCard
                freight={selectedFreight}
                isSelectedForPlanning={selectedShipmentForPlanningId === selectedFreight.id}
                onClose={() => setDetailsOpen(false)}
                onPlanShipment={onPlanShipment}
              />
            ) : opportunities.length === 0 ? (
              <div className="space-y-2 py-4">
                <EmptyState
                  icon={PackageSearch}
                  title={
                    allOpportunities.length === 0
                      ? 'No freight opportunities'
                      : 'No matching freight'
                  }
                  description={
                    allOpportunities.length === 0
                      ? `Dataset source (${dataSourceLabel}) returned no freight listings.`
                      : 'Try clearing your search term or adjusting status, region, or weight filters.'
                  }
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
                  const s = STATUS_STYLE[freight.availabilityStatus];
                  return (
                    <li key={freight.id}>
                      <button
                        ref={(node) => {
                          cardRefs.current.set(freight.id, node);
                        }}
                        type="button"
                        onClick={() => onSelectFreight(freight.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          'w-full rounded-[13px] border border-l-[3px] px-3 py-2.5 text-left transition-colors',
                          'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0f766e]',
                          s.accent,
                          isSelected
                            ? 'border-[#0f766e] bg-[#edf9f5] ring-1 ring-[#0f766e]/20'
                            : 'border-[#e2e8f0] bg-white hover:border-[#cbd5e1] hover:bg-[#f8fafc]',
                        )}
                      >
                        {/* Row 1: ID + Status */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#0f172a]">
                            {freight.id}
                          </span>
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                              s.badge,
                            )}
                          >
                            <span className={cn('h-1.5 w-1.5 rounded-full', s.dot)} aria-hidden="true" />
                            {FREIGHT_STATUS_LABELS[freight.availabilityStatus]}
                          </span>
                        </div>

                        {/* Row 2: Cargo category */}
                        <p className="mt-1 truncate text-xs font-semibold text-[#0f172a]">
                          {freight.cargoCategory}
                        </p>

                        {/* Row 3: Origin -> Destination */}
                        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[#475569]">
                          <span className="truncate font-medium">{freight.origin}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-[#94a3b8]" aria-hidden="true" />
                          <span className="truncate font-medium">{freight.destination}</span>
                        </div>

                        {/* Row 4: Weight + Revenue */}
                        <div className="mt-1.5 flex items-baseline justify-between gap-2">
                          <span className="text-[11.5px] font-bold text-[#0f172a]">
                            {formatWeightTonnes(freight.weightKg)}
                          </span>
                          <span className="font-display text-xs font-bold text-[#0f766e]">
                            {formatCurrencyInr(freight.quotedRevenueInr, freight.currency)}
                          </span>
                        </div>

                        {/* Row 5: Pickup window */}
                        <p className="mt-0.5 truncate text-[10px] text-[#64748b]">
                          {formatPickupWindow(freight.pickupWindowStart, freight.pickupWindowEnd)}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : null}
        </div>

        {/* 4. Sticky Contextual Footer */}
        <div className="shrink-0 border-t border-[#e2e8f0] bg-[#f8fafc] px-3.5 py-2.5">
          {selectedFreight ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-[#0f172a]">
                    {selectedFreight.id}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetailsOpen((prev) => !prev)}
                    className="text-[10px] font-semibold text-[#0f766e] hover:underline"
                  >
                    {detailsOpen ? 'Show list' : 'Details'}
                  </button>
                </div>
                <p className="truncate text-[11px] text-[#475569]">
                  {formatWeightTonnes(selectedFreight.weightKg)} ·{' '}
                  <strong className="text-[#0f172a]">
                    {formatCurrencyInr(selectedFreight.quotedRevenueInr, selectedFreight.currency)}
                  </strong>
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onPlanShipment(selectedFreight)}
                className="shrink-0 bg-[#0f766e] px-3 hover:bg-[#115e59]"
              >
                Plan Shipment
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="leading-tight">
                <span className="font-semibold text-[#0f172a]">
                  {opportunities.length} visible
                </span>
                <span className="mx-1.5 text-[#cbd5e1]">·</span>
                <span className="font-semibold text-[#0f766e]">
                  {formatWeightTonnes(totalVisibleKg)}
                </span>
              </div>
              <span className="text-[10.5px] text-[#64748b]">
                Select a load to plan
              </span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
