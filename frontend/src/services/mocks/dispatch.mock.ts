import type {
  DispatchAssignment,
  ReturnBookingStatus,
  RoundTripFinancialSummary,
} from '@/types/returnJourney.types';
import type { DataSourceMode } from '@/types';

export function buildAssignmentIdempotencyKey(params: {
  simulationId: string;
  strategyId: string;
  vehicleId: string;
  driverId: string;
  returnFreightId: string | null;
}): string {
  return [
    params.simulationId,
    params.strategyId,
    params.vehicleId,
    params.driverId,
    params.returnFreightId ?? 'EMPTY',
  ].join('::');
}

export function createMockDispatchAssignment(params: {
  idempotencyKey: string;
  shipmentId: string;
  simulationId: string;
  strategyId: string;
  vehicleId: string;
  driverId: string;
  returnFreightId: string | null;
  returnBookingStatus: ReturnBookingStatus;
  dataMode: DataSourceMode;
  plannedDepartureIso: string;
  estimatedOutboundArrivalIso: string;
  estimatedReturnPickupIso: string | null;
  estimatedReturnArrivalIso: string | null;
  financialSnapshot: RoundTripFinancialSummary;
  assumptions: string[];
  warnings: string[];
}): DispatchAssignment {
  const nowIso = new Date().toISOString();
  const suffix = Date.now().toString(36).slice(-5).toUpperCase();

  return {
    assignmentId: `DSP-${params.shipmentId}-${suffix}`,
    idempotencyKey: params.idempotencyKey,
    shipmentId: params.shipmentId,
    simulationId: params.simulationId,
    strategyId: params.strategyId,
    vehicleId: params.vehicleId,
    driverId: params.driverId,
    returnFreightId: params.returnFreightId,
    returnBookingStatus: params.returnBookingStatus,
    assignmentStatus: 'assigned',
    dataMode: params.dataMode,
    plannedDepartureIso: params.plannedDepartureIso,
    estimatedOutboundArrivalIso: params.estimatedOutboundArrivalIso,
    estimatedReturnPickupIso: params.estimatedReturnPickupIso,
    estimatedReturnArrivalIso: params.estimatedReturnArrivalIso,
    approvedAt: nowIso,
    financialSnapshot: {
      ...params.financialSnapshot,
      loadedReturnCost: { ...params.financialSnapshot.loadedReturnCost },
      emptyReturnCost: { ...params.financialSnapshot.emptyReturnCost },
      disclosures: [...params.financialSnapshot.disclosures],
    },
    assumptions: [...params.assumptions],
    warnings: [...params.warnings],
    isSyntheticDemoRecord: true,
  };
}
