import type { ApiResponse } from '@/types';
import type { FreightPlatformService } from '@/services/api/contracts';
import { MOCK_FREIGHT_OPPORTUNITIES } from './freight.mock';

function createResponse<T>(data: T): Promise<ApiResponse<T>> {
  return Promise.resolve({
    data,
    meta: {
      timestamp: new Date().toISOString(),
      source: 'mock',
    },
  });
}

/**
 * Mock adapter returning deterministic freight records for Phase 02.
 * Other domain methods remain empty placeholders until their respective phases.
 */
export function createMockPlatformService(): FreightPlatformService {
  return {
    getFreightOpportunities: () =>
      createResponse(MOCK_FREIGHT_OPPORTUNITIES.map((item) => ({ ...item }))),
    getFleetVehicles: () => createResponse([]),
    getCargoDemand: () => createResponse([]),
    getRouteCandidates: () => createResponse([]),
    getTransportationStrategies: () => createResponse([]),
    getReturnLoadEstimates: () => createResponse([]),
    getDecisionRevisions: () => createResponse([]),
  };
}
