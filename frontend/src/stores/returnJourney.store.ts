import { create } from 'zustand';
import { envConfig } from '@/config';
import { evaluateRoundTripFinancials } from '@/features/round-trip-analysis/utils/roundTripMath';
import { normalizeApiError } from '@/services/api/client';
import {
  assessReturnLoad,
  fetchReturnFreightOpportunities,
} from '@/services/api/returnLoad.api';
import { fetchRoadRoutes } from '@/services/api/routing.api';
import type { ApiError, DataSourceMode } from '@/types';
import type { SimulatedStrategy, SimulationResponse } from '@/types/optimization.types';
import type {
  ReturnFreightOpportunity,
  ReturnLoadAssessmentResult,
  RoundTripFinancialSummary,
} from '@/types/returnJourney.types';

export interface ReturnLoadFiltersState {
  destination: string;
  cargoCategory: string;
  maxWeightTonnes: number | null;
  availabilityStatus: string;
  compatibleOnly: boolean;
  pickupAfterHour: string;
}

export const INITIAL_RETURN_FILTERS: ReturnLoadFiltersState = {
  destination: 'all',
  cargoCategory: 'all',
  maxWeightTonnes: null,
  availabilityStatus: 'all',
  compatibleOnly: false,
  pickupAfterHour: '',
};

export interface ReturnJourneyStoreState {
  outboundSimulationId: string | null;
  outboundStrategyId: string | null;
  opportunities: ReturnFreightOpportunity[];
  selectedReturnFreightId: string | null;
  whatIfProbabilityOverride: number | null;
  assessment: ReturnLoadAssessmentResult | null;
  roundTripSummary: RoundTripFinancialSummary | null;
  previousRoundTripSummary: RoundTripFinancialSummary | null;
  filters: ReturnLoadFiltersState;
  returnRouteStatus: 'idle' | 'loading' | 'ready' | 'error';
  returnRouteGeometry: {
    status: 'available' | 'unavailable' | 'error';
    message?: string;
    distanceKm?: number;
    durationMinutes?: number;
    geometry: import('geojson').LineString | import('geojson').MultiLineString | null;
  } | null;
  status: 'idle' | 'loading' | 'success' | 'error';
  error: ApiError | null;
  isOutdated: boolean;
  dataMode: DataSourceMode;
  _seq: number;

  loadReturnOpportunities: () => Promise<void>;
  selectReturnFreight: (freightId: string | null) => void;
  setWhatIfProbabilityOverride: (probability: number | null) => void;
  updateFilters: (partial: Partial<ReturnLoadFiltersState>) => void;
  resetFilters: () => void;
  evaluateForOutbound: (params: {
    simulation: SimulationResponse;
    strategy: SimulatedStrategy;
    dieselPriceInrPerLitre: number | null;
    mileageKmPerLitre: number | null;
    driverHourlyCostInr: number | null;
  }) => Promise<RoundTripFinancialSummary | null>;
  loadReturnRouteGeometry: (
    returnFreight: ReturnFreightOpportunity,
    signal?: AbortSignal,
  ) => Promise<void>;
  markOutdated: () => void;
}

export const useReturnJourneyStore = create<ReturnJourneyStoreState>((set, get) => ({
  outboundSimulationId: null,
  outboundStrategyId: null,
  opportunities: [],
  selectedReturnFreightId: 'FR-003',
  whatIfProbabilityOverride: null,
  assessment: null,
  roundTripSummary: null,
  previousRoundTripSummary: null,
  filters: { ...INITIAL_RETURN_FILTERS },
  returnRouteStatus: 'idle',
  returnRouteGeometry: null,
  status: 'idle',
  error: null,
  isOutdated: false,
  dataMode: envConfig.dataMode,
  _seq: 0,

  loadReturnOpportunities: async () => {
    if (get().status === 'loading') {
      return;
    }
    set({ status: 'loading', error: null });
    try {
      const items = await fetchReturnFreightOpportunities(get().dataMode);
      set({
        opportunities: items,
        status: 'success',
        error: null,
      });
    } catch (error) {
      set({
        status: 'error',
        error: normalizeApiError(error),
      });
    }
  },

  selectReturnFreight: (freightId) =>
    set({
      selectedReturnFreightId: freightId,
      whatIfProbabilityOverride: null,
      isOutdated: true,
      ...(freightId === null
        ? { returnRouteGeometry: null, returnRouteStatus: 'idle' as const }
        : {}),
    }),

  setWhatIfProbabilityOverride: (probability) =>
    set({
      whatIfProbabilityOverride: probability,
    }),

  updateFilters: (partial) =>
    set((state) => ({
      filters: { ...state.filters, ...partial },
    })),

  resetFilters: () => set({ filters: { ...INITIAL_RETURN_FILTERS } }),

  evaluateForOutbound: async (params) => {
    const seq = get()._seq + 1;
    set({ _seq: seq, error: null });

    const {
      simulation,
      strategy,
      dieselPriceInrPerLitre,
      mileageKmPerLitre,
      driverHourlyCostInr,
    } = params;

    const selectedFreight = get().selectedReturnFreightId
      ? get().opportunities.find((f) => f.id === get().selectedReturnFreightId) ?? null
      : null;

    try {
      const assessment = await assessReturnLoad({
        origin: selectedFreight?.origin ?? 'Visakhapatnam',
        destination: selectedFreight?.destination ?? 'Anakapalli',
        returnFreightId: selectedFreight?.id ?? null,
        whatIfOverride: get().whatIfProbabilityOverride,
        mode: get().dataMode,
      });

      if (get()._seq !== seq) {
        return null;
      }

      const summary = evaluateRoundTripFinancials({
        simulationId: simulation.simulationId,
        outboundStrategy: strategy,
        dieselPriceInrPerLitre,
        mileageKmPerLitre,
        driverHourlyCostInr,
        returnFreight: selectedFreight,
        assessment,
      });

      set((state) => {
        const simulationChanged =
          state.roundTripSummary !== null &&
          (state.outboundSimulationId !== simulation.simulationId ||
            state.outboundStrategyId !== strategy.strategyId);

        return {
          outboundSimulationId: simulation.simulationId,
          outboundStrategyId: strategy.strategyId,
          assessment,
          previousRoundTripSummary: simulationChanged
            ? state.roundTripSummary
            : state.previousRoundTripSummary,
          roundTripSummary: summary,
          isOutdated: false,
        };
      });

      return summary;
    } catch (error) {
      if (get()._seq !== seq) {
        return null;
      }
      set({ error: normalizeApiError(error) });
      return null;
    }
  },

  loadReturnRouteGeometry: async (returnFreight, signal) => {
    set({ returnRouteStatus: 'loading' });
    try {
      const res = await fetchRoadRoutes(
        returnFreight.originCoordinates,
        returnFreight.destinationCoordinates,
        signal,
      );
      const first = res.routes[0];
      if (res.status === 'available' && first) {
        set({
          returnRouteStatus: 'ready',
          returnRouteGeometry: {
            status: 'available',
            geometry: first.geometry,
            distanceKm: first.distanceKm,
            durationMinutes: first.durationMinutes,
          },
        });
      } else {
        set({
          returnRouteStatus: 'error',
          returnRouteGeometry: {
            status: 'unavailable',
            geometry: null,
            message:
              res.message ??
              'Return route geometry unavailable. Displaying markers only.',
          },
        });
      }
    } catch {
      if (!signal?.aborted) {
        set({
          returnRouteStatus: 'error',
          returnRouteGeometry: {
            status: 'error',
            geometry: null,
            message: 'Unable to fetch return road geometry.',
          },
        });
      }
    }
  },

  markOutdated: () =>
    set((state) => (state.roundTripSummary ? { isOutdated: true } : {})),
}));
