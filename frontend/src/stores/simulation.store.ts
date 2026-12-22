import { create } from 'zustand';
import { envConfig } from '@/config';
import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import { normalizeApiError } from '@/services/api/client';
import { evaluateOptimization } from '@/services/api/optimization.api';
import { fetchRoadRoutes } from '@/services/api/routing.api';
import { evaluateFleetAllocationDemo } from '@/services/mocks/optimization.mock';
import type { ApiError, DataSourceMode } from '@/types';
import type {
  FleetAllocationDemoResult,
  PlanningFieldChange,
  PlanningUpdate,
  RoutingFetchResult,
  SimulatedStrategy,
  SimulationResponse,
  SimulationRevision,
} from '@/types/optimization.types';

function diffPlanningRequests(
  previous: PlanningRequest | null,
  revised: PlanningRequest,
): PlanningFieldChange[] {
  if (!previous) {
    return [];
  }

  const changes: PlanningFieldChange[] = [];
  const pushIfChanged = (
    field: string,
    label: string,
    prevVal: string | number | boolean | null,
    nextVal: string | number | boolean | null,
  ) => {
    if (prevVal !== nextVal) {
      changes.push({ field, label, previousValue: prevVal, proposedValue: nextVal });
    }
  };

  pushIfChanged(
    'deliveryAllowanceMinutes',
    'Delivery allowance (min)',
    previous.constraints.hardConstraints.deliveryAllowanceMinutes,
    revised.constraints.hardConstraints.deliveryAllowanceMinutes,
  );
  pushIfChanged(
    'dieselPriceInrPerLitre',
    'Diesel price (₹/L)',
    previous.operationalCosts.dieselPriceInrPerLitre,
    revised.operationalCosts.dieselPriceInrPerLitre,
  );
  pushIfChanged(
    'freightRevenueInr',
    'Freight revenue (INR)',
    previous.shipment.freightRevenueInr,
    revised.shipment.freightRevenueInr,
  );
  pushIfChanged(
    'confirmedCargoKg',
    'Confirmed cargo (kg)',
    previous.shipment.confirmedCargoKg,
    revised.shipment.confirmedCargoKg,
  );
  pushIfChanged(
    'driverVariableCostInrPerHour',
    'Driver variable cost (₹/hr)',
    previous.operationalCosts.driverVariableCostInrPerHour,
    revised.operationalCosts.driverVariableCostInrPerHour,
  );
  pushIfChanged(
    'loadingAndHandlingInr',
    'Handling expenditure (INR)',
    previous.operationalCosts.loadingAndHandlingInr,
    revised.operationalCosts.loadingAndHandlingInr,
  );
  pushIfChanged(
    'maxBudgetInr',
    'Transportation budget (INR)',
    previous.constraints.preferences.maxBudgetInr,
    revised.constraints.preferences.maxBudgetInr,
  );
  pushIfChanged(
    'allowTollRoads',
    'Toll roads permitted',
    previous.constraints.preferences.allowTollRoads,
    revised.constraints.preferences.allowTollRoads,
  );
  pushIfChanged(
    'vehicleSelectionMode',
    'Vehicle selection mode',
    previous.constraints.hardConstraints.vehicleSelectionMode,
    revised.constraints.hardConstraints.vehicleSelectionMode,
  );
  pushIfChanged(
    'pinnedVehicleId',
    'Pinned vehicle',
    previous.constraints.hardConstraints.pinnedVehicleId,
    revised.constraints.hardConstraints.pinnedVehicleId,
  );

  return changes;
}

export interface SimulationStoreState {
  currentRequest: PlanningRequest | null;
  previousRequest: PlanningRequest | null;
  currentResponse: SimulationResponse | null;
  previousResponse: SimulationResponse | null;
  inspectedStrategyId: string | null;
  status: 'idle' | 'loading' | 'success' | 'error';
  error: ApiError | null;
  routingStatus: 'idle' | 'loading' | 'ready' | 'error';
  routingResult: RoutingFetchResult | null;
  selectedOsrmRouteId: string | null;
  isOutdated: boolean;
  dataMode: DataSourceMode;
  revisions: SimulationRevision[];
  pendingUpdates: PlanningUpdate[];
  fleetAllocationDemo: FleetAllocationDemoResult;
  /** Internal sequence guard to prevent stale async responses overwriting newer state */
  _simSequence: number;
  _routingSequence: number;

  runSimulation: (
    request: PlanningRequest,
    options?: {
      changeSource?: 'initial' | 'manual' | 'voice_confirmed';
      isReevaluation?: boolean;
      overrideChanges?: PlanningFieldChange[];
      ownerInstruction?: string;
      inputModality?: 'voice' | 'text' | 'manual';
      interpretationSource?: 'deterministic' | 'sarvam_nlu';
    },
  ) => Promise<SimulationResponse | null>;
  loadRoadGeometry: (request: PlanningRequest, signal?: AbortSignal) => Promise<void>;
  selectInspectedStrategy: (strategyId: string | null) => void;
  selectOsrmRouteId: (routeId: string | null) => void;
  markOutdated: () => void;
  receivePlanningUpdate: (
    update: Omit<PlanningUpdate, 'updateId' | 'confirmationStatus' | 'createdAtIso'>,
  ) => PlanningUpdate;
  rejectPlanningUpdate: (updateId: string) => void;
  confirmPlanningUpdate: (
    updateId: string,
    revisedRequest: PlanningRequest,
    meta?: {
      ownerInstruction?: string;
      inputModality?: 'voice' | 'text' | 'manual';
      interpretationSource?: 'deterministic' | 'sarvam_nlu';
    },
  ) => Promise<SimulationResponse | null>;
  clearSimulation: () => void;
}

export const useSimulationStore = create<SimulationStoreState>((set, get) => ({
  currentRequest: null,
  previousRequest: null,
  currentResponse: null,
  previousResponse: null,
  inspectedStrategyId: null,
  status: 'idle',
  error: null,
  routingStatus: 'idle',
  routingResult: null,
  selectedOsrmRouteId: null,
  isOutdated: false,
  dataMode: envConfig.dataMode,
  revisions: [],
  pendingUpdates: [],
  fleetAllocationDemo: evaluateFleetAllocationDemo(),
  _simSequence: 0,
  _routingSequence: 0,

  runSimulation: async (request, options = {}) => {
    const sequence = get()._simSequence + 1;
    const prevReq = get().currentRequest;
    const prevRes = get().currentResponse;
    const isReevaluation = options.isReevaluation ?? Boolean(prevRes);
    const changeSource =
      options.changeSource ?? (prevRes ? 'manual' : 'initial');

    set({
      _simSequence: sequence,
      status: 'loading',
      error: null,
    });

    try {
      const response = await evaluateOptimization(request, {
        mode: get().dataMode,
        isReevaluation,
      });

      // Ignore stale async response if a newer simulation was triggered
      if (get()._simSequence !== sequence) {
        return null;
      }

      const changedFields =
        options.overrideChanges ?? diffPlanningRequests(prevReq, request);

      const prevRec = prevRes?.recommendedStrategy ?? null;
      const nextRec = response.recommendedStrategy ?? null;

      const revision: SimulationRevision = {
        revisionId: `REV-${String(get().revisions.length + 1).padStart(3, '0')}`,
        previousSimulationId: prevRes?.simulationId ?? null,
        updatedSimulationId: response.simulationId,
        previousRequest: prevReq,
        revisedRequest: request,
        previousResponse: prevRes,
        revisedResponse: response,
        changedFields,
        changeSource,
        timestampIso: response.metadata.generatedAtIso,
        previousRecommendationId: prevRec?.strategyId ?? null,
        revisedRecommendationId: nextRec?.strategyId ?? null,
        financialDeltaInr:
          prevRec && nextRec
            ? Math.round((nextRec.modeledExpenditureInr - prevRec.modeledExpenditureInr) * 100) / 100
            : null,
        contributionDeltaInr:
          prevRec && nextRec
            ? Math.round((nextRec.estimatedContributionInr - prevRec.estimatedContributionInr) * 100) / 100
            : null,
        durationDeltaMinutes:
          prevRec && nextRec
            ? nextRec.travelDurationMinutes - prevRec.travelDurationMinutes
            : null,
        slackDeltaMinutes:
          prevRec && nextRec
            ? nextRec.deliveryTimeSlackMinutes - prevRec.deliveryTimeSlackMinutes
            : null,
        ownerInstruction: options.ownerInstruction,
        inputModality: options.inputModality,
        interpretationSource: options.interpretationSource,
      };

      set((state) => ({
        previousRequest: state.currentRequest,
        previousResponse: state.currentResponse,
        currentRequest: request,
        currentResponse: response,
        inspectedStrategyId: response.recommendedStrategy?.strategyId ?? response.alternatives[0]?.strategyId ?? null,
        status: 'success',
        error: null,
        isOutdated: false,
        revisions: [revision, ...state.revisions],
      }));

      return response;
    } catch (error) {
      if (get()._simSequence !== sequence) {
        return null;
      }
      set({
        status: 'error',
        error: normalizeApiError(error),
      });
      return null;
    }
  },

  loadRoadGeometry: async (request, signal) => {
    const seq = get()._routingSequence + 1;
    set({ _routingSequence: seq, routingStatus: 'loading' });

    try {
      const result = await fetchRoadRoutes(
        request.shipment.originCoordinates,
        request.shipment.destinationCoordinates,
        signal,
      );

      if (get()._routingSequence !== seq) {
        return;
      }

      set({
        routingStatus: result.status === 'available' ? 'ready' : 'error',
        routingResult: result,
        selectedOsrmRouteId: result.routes[0]?.routeId ?? null,
      });
    } catch (error) {
      if (signal?.aborted) {
        return;
      }
      if (get()._routingSequence !== seq) {
        return;
      }
      set({
        routingStatus: 'error',
        routingResult: {
          status: 'error',
          routes: [],
          sourceUrl: envConfig.routingBaseUrl,
          message:
            error instanceof Error
              ? error.message
              : 'Routing provider request failed.',
          fromCache: false,
        },
        selectedOsrmRouteId: null,
      });
    }
  },

  selectInspectedStrategy: (strategyId) =>
    set({ inspectedStrategyId: strategyId }),

  selectOsrmRouteId: (routeId) => set({ selectedOsrmRouteId: routeId }),

  markOutdated: () =>
    set((state) => (state.currentResponse ? { isOutdated: true } : {})),

  receivePlanningUpdate: (update) => {
    const record: PlanningUpdate = {
      ...update,
      updateId: `UPD-${Date.now().toString(36).toUpperCase()}`,
      confirmationStatus: update.confirmationRequired ? 'pending' : 'confirmed',
      createdAtIso: new Date().toISOString(),
    };
    set((state) => ({
      pendingUpdates: [record, ...state.pendingUpdates],
    }));
    return record;
  },

  rejectPlanningUpdate: (updateId) =>
    set((state) => ({
      pendingUpdates: state.pendingUpdates.map((u) =>
        u.updateId === updateId ? { ...u, confirmationStatus: 'rejected' as const } : u,
      ),
    })),

  confirmPlanningUpdate: async (updateId, revisedRequest, meta) => {
    const target = get().pendingUpdates.find((u) => u.updateId === updateId);
    if (!target || target.confirmationStatus !== 'pending') {
      return null;
    }

    // Reject stale proposals whose base simulation is no longer current
    const activeSimId = get().currentResponse?.simulationId ?? null;
    if (activeSimId !== null && target.baseSimulationId !== activeSimId) {
      return null;
    }

    set((state) => ({
      pendingUpdates: state.pendingUpdates.map((u) =>
        u.updateId === updateId
          ? { ...u, confirmationStatus: 'confirmed' as const }
          : u,
      ),
    }));

    return get().runSimulation(revisedRequest, {
      changeSource: target.source === 'voice' ? 'voice_confirmed' : 'manual',
      isReevaluation: true,
      overrideChanges: target.changes,
      ownerInstruction: meta?.ownerInstruction,
      inputModality: meta?.inputModality,
      interpretationSource: meta?.interpretationSource,
    });
  },

  clearSimulation: () =>
    set({
      currentRequest: null,
      previousRequest: null,
      currentResponse: null,
      previousResponse: null,
      inspectedStrategyId: null,
      status: 'idle',
      error: null,
      isOutdated: false,
      routingResult: null,
      routingStatus: 'idle',
      selectedOsrmRouteId: null,
    }),
}));

/* -------------------------------------------------------------------------- */
/* Pure selector helpers                                                      */
/* -------------------------------------------------------------------------- */

export function selectInspectedStrategy(
  response: SimulationResponse | null,
  inspectedStrategyId: string | null,
): SimulatedStrategy | null {
  if (!response) {
    return null;
  }
  const all = [
    ...(response.recommendedStrategy ? [response.recommendedStrategy] : []),
    ...response.alternatives,
  ];
  if (inspectedStrategyId) {
    const found = all.find((s) => s.strategyId === inspectedStrategyId);
    if (found) {
      return found;
    }
  }
  return response.recommendedStrategy ?? response.alternatives[0] ?? null;
}

export function selectAllStrategies(
  response: SimulationResponse | null,
): SimulatedStrategy[] {
  if (!response) {
    return [];
  }
  const list = [
    ...(response.recommendedStrategy ? [response.recommendedStrategy] : []),
    ...response.alternatives,
  ];
  return list.sort((a, b) => a.strategyId.localeCompare(b.strategyId));
}
