import { create } from 'zustand';
import { envConfig } from '@/config';
import { assignDispatchApi } from '@/services/api/dispatch.api';
import { normalizeApiError } from '@/services/api/client';
import { buildAssignmentIdempotencyKey } from '@/services/mocks/dispatch.mock';
import type { ApiError, DataSourceMode } from '@/types';
import type {
  DecisionAuditEvent,
  DispatchAssignment,
  ReturnBookingStatus,
  RoundTripFinancialSummary,
} from '@/types/returnJourney.types';

export interface ConfirmAssignmentInput {
  shipmentId: string;
  simulationId: string;
  strategyId: string;
  vehicleId: string;
  driverId: string;
  vehicleAvailable: boolean;
  driverAvailable: boolean;
  cargoFitsVehicle: boolean;
  isSimulationCurrent: boolean;
  isOutboundFeasible: boolean;
  ownerApproved: boolean;
  returnFreightId: string | null;
  returnBookingStatus: ReturnBookingStatus;
  plannedDepartureIso: string;
  estimatedOutboundArrivalIso: string;
  estimatedReturnPickupIso: string | null;
  estimatedReturnArrivalIso: string | null;
  financialSnapshot: RoundTripFinancialSummary;
  assumptions: string[];
  warnings: string[];
}

export interface AssignmentValidationResult {
  canAssign: boolean;
  errors: string[];
}

export function validateAssignmentInputs(
  input: ConfirmAssignmentInput,
  existingAssignments: readonly DispatchAssignment[],
): AssignmentValidationResult {
  const errors: string[] = [];

  if (!input.isSimulationCurrent) {
    errors.push('Simulation is outdated — recalculate before approving assignment.');
  }
  if (!input.isOutboundFeasible) {
    errors.push('Selected outbound strategy is infeasible.');
  }
  if (!input.vehicleAvailable) {
    errors.push(`Vehicle ${input.vehicleId} is currently unavailable.`);
  }
  if (!input.driverAvailable) {
    errors.push(`Driver ${input.driverId} is currently unavailable.`);
  }
  if (!input.cargoFitsVehicle) {
    errors.push('Confirmed outbound cargo exceeds vehicle payload capacity.');
  }
  if (!input.ownerApproved) {
    errors.push('Explicit owner approval acknowledgements are required.');
  }

  const key = buildAssignmentIdempotencyKey(input);
  const duplicateActive = existingAssignments.find(
    (a) => a.assignmentStatus === 'assigned' && a.idempotencyKey === key,
  );
  if (duplicateActive) {
    errors.push(
      `Duplicate assignment blocked (already assigned as ${duplicateActive.assignmentId}).`,
    );
  }

  const conflictingVehicle = existingAssignments.find(
    (a) =>
      a.assignmentStatus === 'assigned' &&
      a.vehicleId === input.vehicleId &&
      a.idempotencyKey !== key,
  );
  if (conflictingVehicle) {
    errors.push(
      `Vehicle ${input.vehicleId} already has active assignment ${conflictingVehicle.assignmentId}.`,
    );
  }

  const conflictingDriver = existingAssignments.find(
    (a) =>
      a.assignmentStatus === 'assigned' &&
      a.driverId === input.driverId &&
      a.idempotencyKey !== key,
  );
  if (conflictingDriver) {
    errors.push(
      `Driver ${input.driverId} already has active assignment ${conflictingDriver.assignmentId}.`,
    );
  }

  return {
    canAssign: errors.length === 0,
    errors,
  };
}

export interface DispatchStoreState {
  selectedDriverId: string | null;
  assignments: DispatchAssignment[];
  latestAssignment: DispatchAssignment | null;
  auditEvents: DecisionAuditEvent[];
  status: 'idle' | 'submitting' | 'assigned' | 'error';
  error: ApiError | null;
  dataMode: DataSourceMode;

  setSelectedDriverId: (driverId: string | null) => void;
  recordAuditEvent: (event: Omit<DecisionAuditEvent, 'eventId' | 'timestampIso'>) => void;
  confirmAssignment: (
    input: ConfirmAssignmentInput,
  ) => Promise<{ assignment: DispatchAssignment | null; errors: string[] }>;
  cancelAssignment: (assignmentId: string) => void;
  isVehicleAssigned: (vehicleId: string) => boolean;
  isDriverAssigned: (driverId: string) => boolean;
}

export const useDispatchStore = create<DispatchStoreState>((set, get) => ({
  selectedDriverId: null,
  assignments: [],
  latestAssignment: null,
  auditEvents: [],
  status: 'idle',
  error: null,
  dataMode: envConfig.dataMode,

  setSelectedDriverId: (driverId) => set({ selectedDriverId: driverId }),

  recordAuditEvent: (event) =>
    set((state) => ({
      auditEvents: [
        {
          ...event,
          eventId: `EVT-${String(state.auditEvents.length + 1).padStart(3, '0')}`,
          timestampIso: new Date().toISOString(),
        },
        ...state.auditEvents,
      ],
    })),

  confirmAssignment: async (input) => {
    // Prevent concurrent double-clicks creating duplicate assignments
    if (get().status === 'submitting') {
      return {
        assignment: null,
        errors: ['Assignment submission already in progress.'],
      };
    }

    const validation = validateAssignmentInputs(input, get().assignments);
    if (!validation.canAssign) {
      return { assignment: null, errors: validation.errors };
    }

    const idempotencyKey = buildAssignmentIdempotencyKey(input);
    set({ status: 'submitting', error: null });

    try {
      const assignment = await assignDispatchApi({
        ...input,
        idempotencyKey,
        mode: get().dataMode,
      });

      set((state) => ({
        assignments: [assignment, ...state.assignments],
        latestAssignment: assignment,
        status: 'assigned',
        error: null,
        auditEvents: [
          {
            eventId: `EVT-${String(state.auditEvents.length + 1).padStart(3, '0')}`,
            eventType: 'assignment_approved',
            timestampIso: assignment.approvedAt ?? new Date().toISOString(),
            source: 'manual',
            dataMode: assignment.dataMode,
            simulationId: assignment.simulationId,
            summary: `Approved demo assignment ${assignment.assignmentId} (${assignment.vehicleId} / ${assignment.driverId})`,
            details: [
              `Outbound strategy: ${assignment.strategyId}`,
              `Return freight: ${assignment.returnFreightId ?? 'None (empty return)'} (${assignment.returnBookingStatus})`,
              `Expected round-trip contribution: ${
                assignment.financialSnapshot.expectedRoundTripContributionInr !== null
                  ? `₹${assignment.financialSnapshot.expectedRoundTripContributionInr.toLocaleString('en-IN')}`
                  : 'N/A'
              }`,
            ],
          },
          ...state.auditEvents,
        ],
      }));

      return { assignment, errors: [] };
    } catch (error) {
      const normalized = normalizeApiError(error);
      set({ status: 'error', error: normalized });
      return { assignment: null, errors: [normalized.message] };
    }
  },

  cancelAssignment: (assignmentId) =>
    set((state) => {
      const target = state.assignments.find((a) => a.assignmentId === assignmentId);
      if (!target || target.assignmentStatus === 'cancelled') {
        return {};
      }
      const updated = state.assignments.map((a) =>
        a.assignmentId === assignmentId
          ? { ...a, assignmentStatus: 'cancelled' as const }
          : a,
      );
      return {
        assignments: updated,
        latestAssignment:
          state.latestAssignment?.assignmentId === assignmentId
            ? { ...state.latestAssignment, assignmentStatus: 'cancelled' as const }
            : state.latestAssignment,
        auditEvents: [
          {
            eventId: `EVT-${String(state.auditEvents.length + 1).padStart(3, '0')}`,
            eventType: 'assignment_cancelled',
            timestampIso: new Date().toISOString(),
            source: 'manual',
            dataMode: target.dataMode,
            simulationId: target.simulationId,
            summary: `Cancelled demo assignment ${assignmentId}`,
            details: [`Released vehicle ${target.vehicleId} and driver ${target.driverId}.`],
          },
          ...state.auditEvents,
        ],
      };
    }),

  isVehicleAssigned: (vehicleId) =>
    get().assignments.some(
      (a) => a.assignmentStatus === 'assigned' && a.vehicleId === vehicleId,
    ),

  isDriverAssigned: (driverId) =>
    get().assignments.some(
      (a) => a.assignmentStatus === 'assigned' && a.driverId === driverId,
    ),
}));
