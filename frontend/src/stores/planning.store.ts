import { create } from 'zustand';
import { envConfig } from '@/config';
import {
  buildPlanningRequest,
  validatePlanningInputs,
} from '@/features/fleet-allocation/schemas/planningValidation';
import type {
  DriverRecord,
  FleetCandidateRecord,
  LaneDemandRecord,
  OperationalCostInput,
  PlanningConstraints,
  PlanningRequest,
  PlanningUpdateProposal,
  PlanningValidationResult,
  ProposablePlanningField,
  ShipmentInput,
  ShipmentInputMode,
  VehicleSelectionMode,
} from '@/features/fleet-allocation/types/planning.types';
import { assessAllVehicles } from '@/features/fleet-allocation/utils/eligibility';
import {
  createDefaultConstraintsForShipment,
  createManualShipmentTemplate,
  DEFAULT_OPERATIONAL_COSTS,
  freightOpportunityToShipmentInput,
} from '@/features/fleet-allocation/utils/shipmentAdapters';
import {
  fetchFleetAndDrivers,
  fetchLaneDemand,
  normalizeApiError,
} from '@/services/api';
import { LANE_DEMAND_DISCLAIMER } from '@/services/mocks/demand.mock';
import type { ApiError, DataSourceMode, FreightOpportunity } from '@/types';

export interface PlanningStoreState {
  shipmentInputMode: ShipmentInputMode;
  shipment: ShipmentInput;
  /** Lane-specific forecast demand (includes confirmedCargoKg) */
  forecastLaneDemandKg: number;
  fleetVehicles: FleetCandidateRecord[];
  drivers: DriverRecord[];
  laneDemandRecords: LaneDemandRecord[];
  focusedVehicleId: string | null;
  operationalCosts: OperationalCostInput;
  constraints: PlanningConstraints;
  /** Pending or historical update proposals (supports future voice-agent flow) */
  pendingProposals: PlanningUpdateProposal[];
  lastValidation: PlanningValidationResult | null;
  preparedRequest: PlanningRequest | null;
  planningReadyStatus: 'idle' | 'ready' | 'blocked';
  fleetStatus: 'idle' | 'loading' | 'success' | 'error';
  fleetError: ApiError | null;
  dataMode: DataSourceMode;
  fleetDataSourceLabel: string;

  loadPlanningResources: () => Promise<void>;
  replay: boolean;
  hydrateFromFreight: (freight: FreightOpportunity, replay?: boolean) => void;
  setShipmentInputMode: (mode: ShipmentInputMode) => void;
  updateShipment: (partial: Partial<ShipmentInput>) => void;
  setForecastLaneDemandKg: (valueKg: number) => void;
  setVehicleSelectionMode: (mode: VehicleSelectionMode) => void;
  setPinnedVehicleId: (vehicleId: string | null) => void;
  setFocusedVehicleId: (vehicleId: string | null) => void;
  updateOperationalCosts: (partial: Partial<OperationalCostInput>) => void;
  updateHardConstraints: (
    partial: Partial<PlanningConstraints['hardConstraints']>,
  ) => void;
  updatePreferences: (partial: Partial<PlanningConstraints['preferences']>) => void;
  /**
   * Shared validated update mechanism usable by both manual actions and future
   * voice-agent proposals. Unconfirmed voice proposals never mutate active state.
   */
  proposePlanningUpdate: (
    proposal: Omit<PlanningUpdateProposal, 'id' | 'status' | 'createdAtIso'>,
  ) => void;
  confirmProposal: (proposalId: string) => void;
  rejectProposal: (proposalId: string) => void;
  prepareSimulationPlan: () => PlanningRequest | null;
  clearPreparedRequest: () => void;
}

const initialShipment = createManualShipmentTemplate();

function applyProposableFieldUpdate(
  state: PlanningStoreState,
  field: ProposablePlanningField,
  value: string | number | boolean | null,
): Partial<PlanningStoreState> {
  switch (field) {
    case 'deliveryAllowanceMinutes':
      if (typeof value === 'number' && Number.isFinite(value)) {
        return {
          constraints: {
            ...state.constraints,
            hardConstraints: {
              ...state.constraints.hardConstraints,
              deliveryAllowanceMinutes: value,
            },
          },
        };
      }
      return {};
    case 'earliestDepartureIso':
      if (typeof value === 'string') {
        return {
          constraints: {
            ...state.constraints,
            hardConstraints: {
              ...state.constraints.hardConstraints,
              earliestDepartureIso: value,
            },
          },
        };
      }
      return {};
    case 'loadingUnloadingMinutes':
      if (typeof value === 'number' && Number.isFinite(value)) {
        return {
          shipment: {
            ...state.shipment,
            loadingUnloadingMinutes: value,
          },
          constraints: {
            ...state.constraints,
            hardConstraints: {
              ...state.constraints.hardConstraints,
              loadingUnloadingMinutes: value,
            },
          },
        };
      }
      return {};
    case 'maxBudgetInr':
      if (value === null || (typeof value === 'number' && Number.isFinite(value))) {
        return {
          constraints: {
            ...state.constraints,
            preferences: {
              ...state.constraints.preferences,
              maxBudgetInr: value,
            },
          },
        };
      }
      return {};
    case 'allowTollRoads':
      if (typeof value === 'boolean') {
        return {
          constraints: {
            ...state.constraints,
            preferences: {
              ...state.constraints.preferences,
              allowTollRoads: value,
            },
          },
        };
      }
      return {};
    case 'vehicleSelectionMode':
      if (value === 'automatic' || value === 'leased_only' || value === 'spot_only') {
        return {
          constraints: {
            ...state.constraints,
            hardConstraints: {
              ...state.constraints.hardConstraints,
              vehicleSelectionMode: value,
            },
          },
        };
      }
      return {};
    case 'pinnedVehicleId':
      if (value === null || typeof value === 'string') {
        return {
          constraints: {
            ...state.constraints,
            hardConstraints: {
              ...state.constraints.hardConstraints,
              pinnedVehicleId: value,
            },
          },
        };
      }
      return {};
    case 'confirmedCargoKg':
      if (typeof value === 'number' && Number.isFinite(value)) {
        return {
          shipment: {
            ...state.shipment,
            confirmedCargoKg: value,
          },
          constraints: {
            ...state.constraints,
            hardConstraints: {
              ...state.constraints.hardConstraints,
              minPayloadKg: value,
            },
          },
        };
      }
      return {};
    default:
      return {};
  }
}

export const usePlanningStore = create<PlanningStoreState>((set, get) => ({
  shipmentInputMode: 'existing_freight',
  shipment: initialShipment,
  forecastLaneDemandKg: 10_000,
  fleetVehicles: [],
  drivers: [],
  laneDemandRecords: [],
  focusedVehicleId: null,
  operationalCosts: {
    ...DEFAULT_OPERATIONAL_COSTS,
    tollCost: { ...DEFAULT_OPERATIONAL_COSTS.tollCost },
    maintenanceCost: { ...DEFAULT_OPERATIONAL_COSTS.maintenanceCost },
    fixedLeaseCost: { ...DEFAULT_OPERATIONAL_COSTS.fixedLeaseCost },
  },
  constraints: createDefaultConstraintsForShipment(initialShipment),
  pendingProposals: [],
  lastValidation: null,
  preparedRequest: null,
  planningReadyStatus: 'idle',
  fleetStatus: 'idle',
  fleetError: null,
  dataMode: envConfig.dataMode,
  fleetDataSourceLabel:
    envConfig.dataMode === 'api'
      ? `${envConfig.apiBaseUrl.replace(/\/$/, '')}/fleet/vehicles`
      : 'Synthetic local fleet dataset',

  loadPlanningResources: async () => {
    if (get().fleetStatus === 'loading') {
      return;
    }

    set({ fleetStatus: 'loading', fleetError: null });
    try {
      const mode = get().dataMode;
      const [fleetResult, laneDemandRecords] = await Promise.all([
        fetchFleetAndDrivers(mode),
        fetchLaneDemand(mode),
      ]);

      set((state) => {
        const matchedLane = laneDemandRecords.find(
          (r) =>
            r.shipmentId === state.shipment.shipmentId ||
            (r.origin === state.shipment.origin &&
              r.destination === state.shipment.destination),
        );
        return {
          fleetVehicles: fleetResult.vehicles,
          drivers: fleetResult.drivers,
          laneDemandRecords,
          forecastLaneDemandKg: matchedLane
            ? Math.max(matchedLane.forecastLaneDemandKg, state.shipment.confirmedCargoKg)
            : state.forecastLaneDemandKg,
          fleetStatus: 'success',
          fleetError: null,
          fleetDataSourceLabel: fleetResult.dataSourceLabel,
        };
      });
    } catch (error) {
      set({
        fleetStatus: 'error',
        fleetError: normalizeApiError(error),
      });
    }
  },

  replay: false,
  hydrateFromFreight: (freight, replay = false) =>
    set((state) => {
      const nextShipment = freightOpportunityToShipmentInput(freight);
      const replayEnabled = replay && freight.id === 'FR-001' && freight.isSynthetic;
      if (replayEnabled) {
        // Keep the explicitly selected historical replay aligned with its fixed fixture.
        nextShipment.destinationCoordinates = {latitude:17.6894,longitude:83.2155};
        nextShipment.pickupWindowStartIso = '2030-01-01T02:30:00Z';
        nextShipment.deliveryDeadlineIso = '2030-01-01T10:30:00Z';
        nextShipment.notes = 'Synthetic FR-001 replay only. No live clearance or dispatch.';
      }
      const limits = createDefaultConstraintsForShipment(nextShipment);
      if (!replayEnabled) limits.hardConstraints.deliveryAllowanceMinutes = freight.deliveryAllowanceMinutes;
      if (replayEnabled) {
        limits.hardConstraints.deliveryAllowanceMinutes = 180;
        limits.hardConstraints.pinnedVehicleId = 'LT-001';
      }
      const matchedLane = state.laneDemandRecords.find(
        (r) =>
          r.shipmentId === freight.id ||
          (r.origin === freight.origin && r.destination === freight.destination),
      );
      const nextForecast = matchedLane
        ? Math.max(matchedLane.forecastLaneDemandKg, nextShipment.confirmedCargoKg)
        : nextShipment.confirmedCargoKg;

      return {
        shipmentInputMode: 'existing_freight',
        shipment: nextShipment,
        forecastLaneDemandKg: nextForecast,
        replay: replayEnabled,
        constraints: limits,
        operationalCosts: replayEnabled
          ? {...DEFAULT_OPERATIONAL_COSTS, maintenanceCost:{status:'specified',amountInr:100}}
          : state.replay ? {...DEFAULT_OPERATIONAL_COSTS} : state.operationalCosts,
        preparedRequest: null,
        lastValidation: null,
        planningReadyStatus: 'idle',
      };
    }),

  setShipmentInputMode: (mode) =>
    set((state) => {
      if (mode === state.shipmentInputMode) {
        return {};
      }
      if (mode === 'manual') {
        const draft = {
          ...state.shipment,
          sourceMode: 'manual' as const,
          shipmentId: state.shipment.shipmentId.startsWith('FR-')
            ? 'MAN-001'
            : state.shipment.shipmentId,
        };
        return {
          shipmentInputMode: 'manual',
          replay:false,
          operationalCosts: state.replay ? {...DEFAULT_OPERATIONAL_COSTS} : state.operationalCosts,
          shipment: draft,
          preparedRequest: null,
          planningReadyStatus: 'idle',
        };
      }
      return {
        shipmentInputMode: 'existing_freight',
        preparedRequest: null,
        planningReadyStatus: 'idle',
      };
    }),

  updateShipment: (partial) =>
    set((state) => {
      const nextShipment = { ...state.shipment, ...partial };
      const minPayloadKg =
        partial.confirmedCargoKg !== undefined
          ? partial.confirmedCargoKg
          : state.constraints.hardConstraints.minPayloadKg;
      const deadlineIso =
        partial.deliveryDeadlineIso ??
        state.constraints.hardConstraints.latestDeliveryDeadlineIso;
      const earliestDepartureIso =
        partial.pickupWindowStartIso ??
        state.constraints.hardConstraints.earliestDepartureIso;
      const loadingUnloadingMinutes =
        partial.loadingUnloadingMinutes ??
        state.constraints.hardConstraints.loadingUnloadingMinutes;

      return {
        shipment: nextShipment,
        constraints: {
          ...state.constraints,
          hardConstraints: {
            ...state.constraints.hardConstraints,
            minPayloadKg,
            latestDeliveryDeadlineIso: deadlineIso,
            earliestDepartureIso,
            loadingUnloadingMinutes,
          },
        },
        preparedRequest: null,
        planningReadyStatus: 'idle',
      };
    }),

  setForecastLaneDemandKg: (valueKg) =>
    set({
      forecastLaneDemandKg: Math.max(0, valueKg),
      preparedRequest: null,
      planningReadyStatus: 'idle',
    }),

  setVehicleSelectionMode: (mode) =>
    set((state) => ({
      constraints: {
        ...state.constraints,
        hardConstraints: {
          ...state.constraints.hardConstraints,
          vehicleSelectionMode: mode,
        },
      },
      preparedRequest: null,
      planningReadyStatus: 'idle',
    })),

  setPinnedVehicleId: (vehicleId) =>
    set((state) => ({
      constraints: {
        ...state.constraints,
        hardConstraints: {
          ...state.constraints.hardConstraints,
          pinnedVehicleId: vehicleId,
        },
      },
      focusedVehicleId: vehicleId ?? state.focusedVehicleId,
      preparedRequest: null,
      planningReadyStatus: 'idle',
    })),

  setFocusedVehicleId: (vehicleId) => set({ focusedVehicleId: vehicleId }),

  updateOperationalCosts: (partial) =>
    set((state) => ({
      operationalCosts: { ...state.operationalCosts, ...partial },
      preparedRequest: null,
      planningReadyStatus: 'idle',
    })),

  updateHardConstraints: (partial) =>
    set((state) => ({
      constraints: {
        ...state.constraints,
        hardConstraints: {
          ...state.constraints.hardConstraints,
          ...partial,
        },
      },
      preparedRequest: null,
      planningReadyStatus: 'idle',
    })),

  updatePreferences: (partial) =>
    set((state) => ({
      constraints: {
        ...state.constraints,
        preferences: {
          ...state.constraints.preferences,
          ...partial,
        },
      },
      preparedRequest: null,
      planningReadyStatus: 'idle',
    })),

  proposePlanningUpdate: (proposal) =>
    set((state) => {
      const record: PlanningUpdateProposal = {
        ...proposal,
        id: `PROP-${Date.now().toString(36).toUpperCase()}`,
        status: proposal.confirmationRequired ? 'pending_confirmation' : 'confirmed',
        createdAtIso: new Date().toISOString(),
      };

      // Never allow unconfirmed voice proposals to mutate active planning state
      if (proposal.confirmationRequired) {
        return {
          pendingProposals: [record, ...state.pendingProposals],
        };
      }

      return {
        ...applyProposableFieldUpdate(state, proposal.field, proposal.proposedValue),
        pendingProposals: [record, ...state.pendingProposals],
        preparedRequest: null,
        planningReadyStatus: 'idle',
      };
    }),

  confirmProposal: (proposalId) =>
    set((state) => {
      const target = state.pendingProposals.find((p) => p.id === proposalId);
      if (!target || target.status !== 'pending_confirmation') {
        return {};
      }
      return {
        ...applyProposableFieldUpdate(state, target.field, target.proposedValue),
        pendingProposals: state.pendingProposals.map((p) =>
          p.id === proposalId ? { ...p, status: 'confirmed' as const } : p,
        ),
        preparedRequest: null,
        planningReadyStatus: 'idle',
      };
    }),

  rejectProposal: (proposalId) =>
    set((state) => ({
      pendingProposals: state.pendingProposals.map((p) =>
        p.id === proposalId ? { ...p, status: 'rejected' as const } : p,
      ),
    })),

  prepareSimulationPlan: () => {
    const state = get();
    const assessments = assessAllVehicles(
      state.fleetVehicles,
      state.drivers,
      state.shipment,
      state.forecastLaneDemandKg,
      state.constraints,
    );

    const estimated = envConfig.strategyExecution === 'backend' && !state.replay && state.dataMode === 'mock' &&
      state.shipment.isSynthetic && state.shipment.sourceMode === 'existing_freight';
    // Ignore expired synthetic spot quotes only when they are the sole failure;
    // the backend prices a separate illustrative vehicle hire, never that quote.
    if (estimated) for (const item of assessments) {
      if (item.status === 'ineligible' && item.reasons.every(r=>r.startsWith('Spot quotation ') && r.includes('expired'))) {
        item.status = 'pending_verification';
      }
    }
    const validation = validatePlanningInputs(
      state.shipment,
      state.forecastLaneDemandKg,
      state.operationalCosts,
      state.constraints,
      assessments,
    );

    if (estimated) {
      validation.blockingErrors = validation.blockingErrors.filter(e=>e.id !== 'no-eligible-vehicle' &&
        !['missing-diesel-price','missing-petrol-price'].includes(e.id) && !e.id.startsWith('missing-mileage-'));
      validation.isValid = validation.blockingErrors.length === 0;
    }
    if (!validation.isValid) {
      set({
        lastValidation: validation,
        preparedRequest: null,
        planningReadyStatus: 'blocked',
      });
      return null;
    }

    const request = buildPlanningRequest({
      dataMode: state.dataMode,
      dataSourceLabel: state.replay ? 'Synthetic FR-001 replay v1' : state.fleetDataSourceLabel,
      shipment: state.shipment,
      forecastLaneDemandKg: state.forecastLaneDemandKg,
      demandDisclaimer: LANE_DEMAND_DISCLAIMER,
      assessments,
      operationalCosts: state.operationalCosts,
      constraints: state.constraints,
      source: 'manual',
    });

    if (estimated) request.metadata.planningMode = "estimated";
    set({
      lastValidation: validation,
      preparedRequest: request,
      planningReadyStatus: 'ready',
    });
    return request;
  },

  clearPreparedRequest: () =>
    set({
      preparedRequest: null,
      lastValidation: null,
      planningReadyStatus: 'idle',
    }),
}));
