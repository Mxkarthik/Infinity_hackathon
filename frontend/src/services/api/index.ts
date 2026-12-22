import { envConfig } from '@/config';
import type { ApiResponse } from '@/types';
import { apiRequest } from './client';
import type { FreightPlatformService } from './contracts';
import { FREIGHT_API_ENDPOINT } from './freight.api';
import { createMockPlatformService } from '@/services/mocks';

function createHttpPlatformService(): FreightPlatformService {
  return {
    getFreightOpportunities: () => apiRequest(FREIGHT_API_ENDPOINT),
    getFleetVehicles: () => apiRequest('/fleet-vehicles'),
    getCargoDemand: () => apiRequest('/cargo-demand'),
    getRouteCandidates: (freightOpportunityId) =>
      apiRequest(`/routes?freightOpportunityId=${encodeURIComponent(freightOpportunityId)}`),
    getTransportationStrategies: () => apiRequest('/strategies'),
    getReturnLoadEstimates: (destinationHub) =>
      apiRequest(`/return-loads?destination=${encodeURIComponent(destinationHub)}`),
    getDecisionRevisions: () => apiRequest('/decision-revisions'),
  };
}

/**
 * Factory returning either the mock adapter or the live HTTP adapter
 * based on VITE_DATA_MODE.
 */
export function getPlatformService(): FreightPlatformService {
  return envConfig.dataMode === 'api'
    ? createHttpPlatformService()
    : createMockPlatformService();
}

export { apiRequest, normalizeApiError, type RequestOptions } from './client';
export {
  fetchFreightOpportunities,
  FREIGHT_API_ENDPOINT,
  type FreightFetchResult,
} from './freight.api';
export type { FreightPlatformService } from './contracts';
export type { ApiResponse };
