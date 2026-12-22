import { envConfig } from '@/config';
import type { ApiResponse, DataSourceMode, FreightOpportunity } from '@/types';
import { MOCK_FREIGHT_OPPORTUNITIES } from '@/services/mocks/freight.mock';
import { apiRequest } from './client';

/**
 * Provisional backend endpoint for freight opportunities.
 * Pending final confirmation by the backend team.
 */
export const FREIGHT_API_ENDPOINT = '/freights';

export interface FreightFetchResult {
  items: FreightOpportunity[];
  source: DataSourceMode;
  endpointLabel: string;
  fetchedAt: string;
}

/**
 * Fetches freight opportunities from either the local deterministic mock dataset
 * or the configured live API endpoint (GET /api/v1/freights).
 *
 * IMPORTANT: In API mode, failures propagate directly to callers — there is no
 * silent fallback to mock data.
 */
export async function fetchFreightOpportunities(
  mode: DataSourceMode = envConfig.dataMode,
  signal?: AbortSignal,
): Promise<FreightFetchResult> {
  if (mode === 'api') {
    const response: ApiResponse<FreightOpportunity[]> = await apiRequest<FreightOpportunity[]>(
      FREIGHT_API_ENDPOINT,
      { signal },
    );

    if (!Array.isArray(response.data)) {
      throw {
        code: 'INVALID_PAYLOAD',
        message: 'Freight API response did not contain a valid array of records.',
      };
    }

    return {
      items: response.data,
      source: 'api',
      endpointLabel: `${envConfig.apiBaseUrl.replace(/\/$/, '')}${FREIGHT_API_ENDPOINT}`,
      fetchedAt: response.meta?.timestamp ?? new Date().toISOString(),
    };
  }

  return Promise.resolve({
    items: MOCK_FREIGHT_OPPORTUNITIES.map((item) => {
      if (envConfig.strategyExecution !== 'backend') return {...item};
      // Rolling synthetic planning window. Replay uses a separate fixed clock.
      const pickup = Date.now() + 3600000;
      return {...item, pickupWindowStart:new Date(pickup).toISOString(),
        pickupWindowEnd:new Date(pickup + (Date.parse(item.pickupWindowEnd)-Date.parse(item.pickupWindowStart))).toISOString(),
        deliveryDeadline:new Date(pickup + (Date.parse(item.deliveryDeadline)-Date.parse(item.pickupWindowStart))).toISOString()};
    }),
    source: 'mock',
    endpointLabel: 'Synthetic local mock dataset',
    fetchedAt: new Date().toISOString(),
  });
}
