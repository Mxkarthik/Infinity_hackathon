import type { ApiResponse } from '@/types';
import type { FreightPlatformService } from '@/services/api/contracts';

function createEmptyResponse<T>(data: T): Promise<ApiResponse<T>> {
  return Promise.resolve({
    data,
    meta: {
      timestamp: new Date().toISOString(),
      source: 'mock',
    },
  });
}

/**
 * Phase 01 mock adapter stub.
 * Intentionally returns empty collections instead of fabricating freight,
 * fleet, route, or financial optimization recommendations.
 */
export function createMockPlatformService(): FreightPlatformService {
  return {
    getFreightOpportunities: () => createEmptyResponse([]),
    getFleetVehicles: () => createEmptyResponse([]),
    getCargoDemand: () => createEmptyResponse([]),
    getRouteCandidates: () => createEmptyResponse([]),
    getTransportationStrategies: () => createEmptyResponse([]),
    getReturnLoadEstimates: () => createEmptyResponse([]),
    getDecisionRevisions: () => createEmptyResponse([]),
  };
}
