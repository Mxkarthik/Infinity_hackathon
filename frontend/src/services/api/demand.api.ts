import { envConfig } from '@/config';
import type { LaneDemandRecord } from '@/features/fleet-allocation/types/planning.types';
import { MOCK_LANE_DEMAND_RECORDS } from '@/services/mocks/demand.mock';
import type { DataSourceMode } from '@/types';
import { apiRequest } from './client';

/** Provisional backend endpoint for lane-specific cargo demand */
export const LANE_DEMAND_API_ENDPOINT = '/demand/lanes';

export async function fetchLaneDemand(
  mode: DataSourceMode = envConfig.dataMode,
  signal?: AbortSignal,
): Promise<LaneDemandRecord[]> {
  if (mode === 'api') {
    const response = await apiRequest<LaneDemandRecord[]>(LANE_DEMAND_API_ENDPOINT, {
      signal,
    });
    return response.data;
  }

  return Promise.resolve(MOCK_LANE_DEMAND_RECORDS.map((record) => ({ ...record })));
}

import { localRequest } from './strategy.api';
import { checkLane } from '@/features/fleet-planning/planningInsights';
import type { Lane, Forecast, Metrics, ScenarioInputs } from '@/types/demand.types';

export async function forecast(lane: Lane, scenario?: ScenarioInputs): Promise<Forecast> {
  const row: Forecast = await localRequest('/api/v1/demand/forecast', {...lane, ...scenario});
  checkLane(lane, row);
  if (row.status === 'success' && !Number.isFinite(row.predictedDemandKg)) {
    throw new Error('Missing forecast value.');
  }
  return row;
}

export async function modelMetrics(lane: Lane): Promise<Metrics> {
  const query = new URLSearchParams({...lane});
  const row: Metrics = await localRequest('/api/v1/demand/model/metrics?' + query);
  checkLane(lane, row);
  return row;
}
