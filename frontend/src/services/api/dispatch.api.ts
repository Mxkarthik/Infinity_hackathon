import { envConfig } from '@/config';
import { createMockDispatchAssignment } from '@/services/mocks/dispatch.mock';
import type { DataSourceMode } from '@/types';
import type {
  DispatchAssignment,
  ReturnBookingStatus,
  RoundTripFinancialSummary,
} from '@/types/returnJourney.types';
import { apiRequest, normalizeApiError } from './client';

/** Provisional backend endpoints (pending backend team confirmation) */
export const DISPATCH_ASSIGN_ENDPOINT = '/dispatch/assign';
export const DISPATCH_ASSIGNMENTS_ENDPOINT = '/dispatch/assignments';

function isValidDispatchAssignment(payload: unknown): payload is DispatchAssignment {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }
  const a = payload as Partial<DispatchAssignment>;
  return (
    typeof a.assignmentId === 'string' &&
    typeof a.shipmentId === 'string' &&
    typeof a.simulationId === 'string' &&
    typeof a.vehicleId === 'string' &&
    typeof a.driverId === 'string' &&
    (a.assignmentStatus === 'draft' ||
      a.assignmentStatus === 'assigned' ||
      a.assignmentStatus === 'cancelled' ||
      a.assignmentStatus === 'completed')
  );
}

export async function assignDispatchApi(params: {
  idempotencyKey: string;
  shipmentId: string;
  simulationId: string;
  strategyId: string;
  vehicleId: string;
  driverId: string;
  returnFreightId: string | null;
  returnBookingStatus: ReturnBookingStatus;
  plannedDepartureIso: string;
  estimatedOutboundArrivalIso: string;
  estimatedReturnPickupIso: string | null;
  estimatedReturnArrivalIso: string | null;
  financialSnapshot: RoundTripFinancialSummary;
  assumptions: string[];
  warnings: string[];
  mode?: DataSourceMode;
  signal?: AbortSignal;
}): Promise<DispatchAssignment> {
  const mode = params.mode ?? envConfig.dataMode;

  if (mode === 'api') {
    const url = `${envConfig.apiBaseUrl.replace(/\/$/, '')}${DISPATCH_ASSIGN_ENDPOINT}`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        signal: params.signal,
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'Idempotency-Key': params.idempotencyKey,
        },
        body: JSON.stringify(params),
      });
      if (!response.ok) {
        throw {
          code: `HTTP_${response.status}`,
          message: `Dispatch assign API returned HTTP ${response.status}`,
          status: response.status,
        };
      }
      const data: unknown = await response.json();
      if (!isValidDispatchAssignment(data)) {
        throw {
          code: 'INVALID_RESPONSE',
          message: 'Dispatch assign API returned an invalid assignment payload.',
        };
      }
      return data;
    } catch (error) {
      throw normalizeApiError(error);
    }
  }

  return Promise.resolve(
    createMockDispatchAssignment({
      ...params,
      dataMode: mode,
    }),
  );
}

export async function fetchDispatchAssignments(
  mode: DataSourceMode = envConfig.dataMode,
  signal?: AbortSignal,
): Promise<DispatchAssignment[]> {
  if (mode === 'api') {
    const res = await apiRequest<DispatchAssignment[]>(
      DISPATCH_ASSIGNMENTS_ENDPOINT,
      { signal },
    );
    if (!Array.isArray(res.data)) {
      throw {
        code: 'INVALID_PAYLOAD',
        message: 'Dispatch assignments API did not return an array.',
      };
    }
    return res.data;
  }
  return Promise.resolve([]);
}
