import { create } from 'zustand';
import { envConfig } from '@/config';
import {
  DEFAULT_LAYER_VISIBILITY,
} from '@/components/map/map.config';
import type {
  MapLayerVisibility,
  MapRegionId,
} from '@/components/map/map.types';
import {
  fetchFreightOpportunities,
  normalizeApiError,
} from '@/services/api';
import {
  DEMAND_FORECAST_DISCLAIMER,
  REGIONAL_FORECAST_PLACEHOLDERS,
} from '@/services/mocks/freight.mock';
import type {
  ApiError,
  DataSourceMode,
  FreightAvailabilityStatus,
  FreightOpportunity,
  RegionalDemandRecord,
} from '@/types';

export interface FreightFiltersState {
  origin: MapRegionId;
  destination: MapRegionId;
  cargoCategory: string;
  availabilityStatus: FreightAvailabilityStatus | 'all';
  /** Minimum cargo weight in tonnes (null = no lower bound) */
  minWeightTonnes: number | null;
  /** Maximum cargo weight in tonnes (null = no upper bound) */
  maxWeightTonnes: number | null;
  /** Local search query matching ID, cargo category, origin, or destination */
  searchQuery: string;
}

export interface FreightKpiSummary {
  totalOpportunities: number;
  confirmedCargoKg: number;
  availableQuotedCargoKg: number;
  unconfirmedCargoKg: number;
  activeDemandRegions: number;
}

export const INITIAL_FREIGHT_FILTERS: FreightFiltersState = {
  origin: 'all',
  destination: 'all',
  cargoCategory: 'all',
  availabilityStatus: 'all',
  minWeightTonnes: null,
  maxWeightTonnes: null,
  searchQuery: '',
};

const EXPLORER_OPEN_STORAGE_KEY = 'fleetai.freightExplorer.open';

function readStoredExplorerOpen(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    const raw = window.localStorage.getItem(EXPLORER_OPEN_STORAGE_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch {
    // Ignore storage errors (private browsing / restricted context)
  }
  return true;
}

function writeStoredExplorerOpen(open: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(EXPLORER_OPEN_STORAGE_KEY, open ? 'true' : 'false');
  } catch {
    // Non-fatal UI preference error
  }
}

export interface FreightStoreState {
  opportunities: FreightOpportunity[];
  selectedFreightId: string | null;
  selectedShipmentForPlanning: FreightOpportunity | null;
  selectedRegion: MapRegionId;
  filters: FreightFiltersState;
  layerVisibility: MapLayerVisibility;
  status: 'idle' | 'loading' | 'success' | 'error';
  error: ApiError | null;
  dataMode: DataSourceMode;
  dataSourceLabel: string;
  lastFetchedAt: string | null;
  /** Monotonically increasing counter used to trigger map viewport focus updates */
  focusRequestId: number;
  focusKind: 'region' | 'freight' | 'reset' | null;
  /** Persisted UI preference for Floating Freight Explorer expanded/collapsed state */
  isExplorerOpen: boolean;

  loadFreightOpportunities: () => Promise<void>;
  selectFreight: (freightId: string | null, focusMap?: boolean) => void;
  setSelectedRegion: (region: MapRegionId) => void;
  requestResetViewport: () => void;
  updateFilters: (partial: Partial<FreightFiltersState>) => void;
  resetFilters: () => void;
  toggleLayerVisibility: (layerKey: keyof MapLayerVisibility) => void;
  saveShipmentForPlanning: (freight: FreightOpportunity) => void;
  clearShipmentForPlanning: () => void;
  setExplorerOpen: (open: boolean) => void;
  toggleExplorerOpen: () => void;
}

export const useFreightStore = create<FreightStoreState>((set, get) => ({
  opportunities: [],
  selectedFreightId: null,
  selectedShipmentForPlanning: null,
  selectedRegion: 'all',
  filters: { ...INITIAL_FREIGHT_FILTERS },
  layerVisibility: { ...DEFAULT_LAYER_VISIBILITY },
  status: 'idle',
  error: null,
  dataMode: envConfig.dataMode,
  dataSourceLabel:
    envConfig.dataMode === 'api'
      ? `${envConfig.apiBaseUrl.replace(/\/$/, '')}/freights`
      : 'Synthetic local mock dataset',
  lastFetchedAt: null,
  focusRequestId: 0,
  focusKind: null,
  isExplorerOpen: readStoredExplorerOpen(),

  loadFreightOpportunities: async () => {
    const currentStatus = get().status;
    if (currentStatus === 'loading') {
      return;
    }

    set({ status: 'loading', error: null });
    try {
      const result = await fetchFreightOpportunities(get().dataMode);
      set((state) => {
        const stillExists =
          state.selectedFreightId !== null &&
          result.items.some((item) => item.id === state.selectedFreightId);
        return {
          opportunities: result.items,
          selectedFreightId: stillExists ? state.selectedFreightId : null,
          status: 'success',
          error: null,
          dataSourceLabel: result.endpointLabel,
          lastFetchedAt: result.fetchedAt,
        };
      });
    } catch (error) {
      set({
        status: 'error',
        error: normalizeApiError(error),
      });
    }
  },

  selectFreight: (freightId, focusMap = true) =>
    set((state) => ({
      selectedFreightId: freightId,
      focusRequestId:
        freightId && focusMap ? state.focusRequestId + 1 : state.focusRequestId,
      focusKind: freightId && focusMap ? 'freight' : state.focusKind,
    })),

  setSelectedRegion: (region) =>
    set((state) => ({
      selectedRegion: region,
      focusRequestId: state.focusRequestId + 1,
      focusKind: 'region',
    })),

  requestResetViewport: () =>
    set((state) => ({
      selectedRegion: 'all',
      focusRequestId: state.focusRequestId + 1,
      focusKind: 'reset',
    })),

  updateFilters: (partial) =>
    set((state) => ({
      filters: { ...state.filters, ...partial },
    })),

  resetFilters: () =>
    set({
      filters: { ...INITIAL_FREIGHT_FILTERS },
    }),

  toggleLayerVisibility: (layerKey) =>
    set((state) => ({
      layerVisibility: {
        ...state.layerVisibility,
        [layerKey]: !state.layerVisibility[layerKey],
      },
    })),

  saveShipmentForPlanning: (freight) =>
    set({
      selectedShipmentForPlanning: freight,
      selectedFreightId: freight.id,
    }),

  clearShipmentForPlanning: () =>
    set({
      selectedShipmentForPlanning: null,
    }),

  setExplorerOpen: (open) => {
    writeStoredExplorerOpen(open);
    set({ isExplorerOpen: open });
  },

  toggleExplorerOpen: () =>
    set((state) => {
      const next = !state.isExplorerOpen;
      writeStoredExplorerOpen(next);
      return { isExplorerOpen: next };
    }),
}));

/* -------------------------------------------------------------------------- */
/* Pure selectors (derived values — never duplicated inside store state)      */
/* -------------------------------------------------------------------------- */

export function hasActiveFilters(filters: FreightFiltersState): boolean {
  return (
    filters.origin !== 'all' ||
    filters.destination !== 'all' ||
    filters.cargoCategory !== 'all' ||
    filters.availabilityStatus !== 'all' ||
    filters.minWeightTonnes !== null ||
    filters.maxWeightTonnes !== null ||
    filters.searchQuery.trim().length > 0
  );
}

export function selectFilteredFreightOpportunities(
  opportunities: readonly FreightOpportunity[],
  filters: FreightFiltersState,
): FreightOpportunity[] {
  const needle = filters.searchQuery.trim().toLowerCase();

  return opportunities.filter((item) => {
    if (filters.origin !== 'all' && item.origin !== filters.origin) {
      return false;
    }
    if (filters.destination !== 'all' && item.destination !== filters.destination) {
      return false;
    }
    if (filters.cargoCategory !== 'all' && item.cargoCategory !== filters.cargoCategory) {
      return false;
    }
    if (
      filters.availabilityStatus !== 'all' &&
      item.availabilityStatus !== filters.availabilityStatus
    ) {
      return false;
    }
    const weightTonnes = item.weightKg / 1000;
    if (filters.minWeightTonnes !== null && weightTonnes < filters.minWeightTonnes) {
      return false;
    }
    if (filters.maxWeightTonnes !== null && weightTonnes > filters.maxWeightTonnes) {
      return false;
    }
    if (needle.length > 0) {
      const haystack = `${item.id} ${item.cargoCategory} ${item.origin} ${item.destination}`.toLowerCase();
      if (!haystack.includes(needle)) {
        return false;
      }
    }
    return true;
  });
}

export function selectCargoCategories(
  opportunities: readonly FreightOpportunity[],
): string[] {
  const unique = new Set<string>();
  for (const item of opportunities) {
    unique.add(item.cargoCategory);
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b));
}

export function selectFreightKpiSummary(
  opportunities: readonly FreightOpportunity[],
): FreightKpiSummary {
  let confirmedCargoKg = 0;
  let availableQuotedCargoKg = 0;
  let unconfirmedCargoKg = 0;
  const regions = new Set<string>();

  for (const item of opportunities) {
    if (item.origin) {
      regions.add(item.origin);
    }
    if (item.availabilityStatus === 'confirmed') {
      confirmedCargoKg += item.weightKg;
    } else if (item.availabilityStatus === 'available') {
      availableQuotedCargoKg += item.weightKg;
    } else if (item.availabilityStatus === 'unconfirmed') {
      unconfirmedCargoKg += item.weightKg;
    }
  }

  return {
    totalOpportunities: opportunities.length,
    confirmedCargoKg,
    availableQuotedCargoKg,
    unconfirmedCargoKg,
    activeDemandRegions: regions.size,
  };
}

/**
 * Derives confirmed cargo per region directly from the freight dataset so regional
 * confirmed totals can never drift away from the actual shipments.
 * Forecast values remain explicitly labeled synthetic placeholders.
 */
export function selectRegionalDemandRecords(
  opportunities: readonly FreightOpportunity[],
): RegionalDemandRecord[] {
  const confirmedByRegion = new Map<string, number>();

  for (const item of opportunities) {
    if (item.availabilityStatus === 'confirmed') {
      confirmedByRegion.set(
        item.origin,
        (confirmedByRegion.get(item.origin) ?? 0) + item.weightKg,
      );
    }
  }

  return REGIONAL_FORECAST_PLACEHOLDERS.map((placeholder) => ({
    region: placeholder.region,
    center: placeholder.center,
    confirmedCargoKg: confirmedByRegion.get(placeholder.region) ?? 0,
    forecastDemandKg: placeholder.forecastDemandKg,
    isSynthetic: true,
    forecastLabel: DEMAND_FORECAST_DISCLAIMER,
  }));
}
