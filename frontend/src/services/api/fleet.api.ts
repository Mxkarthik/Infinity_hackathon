import { envConfig } from '@/config';
import type {
  DriverRecord,
  FleetCandidateRecord,
} from '@/features/fleet-allocation/types/planning.types';
import { MOCK_DRIVER_RECORDS } from '@/services/mocks/drivers.mock';
import { MOCK_FLEET_VEHICLES } from '@/services/mocks/fleet.mock';
import type { DataSourceMode } from '@/types';
import { apiRequest } from './client';

/** Provisional backend endpoints (pending backend team confirmation) */
export const FLEET_API_ENDPOINT = '/fleet/vehicles';
export const DRIVERS_API_ENDPOINT = '/fleet/drivers';

export interface FleetFetchResult {
  vehicles: FleetCandidateRecord[];
  drivers: DriverRecord[];
  source: DataSourceMode;
  dataSourceLabel: string;
}

/**
 * Fetches fleet vehicles and driver availability from either the synthetic mock
 * dataset or the configured live API endpoints. No silent fallback on API failure.
 */
export async function fetchFleetAndDrivers(
  mode: DataSourceMode = envConfig.dataMode,
  signal?: AbortSignal,
): Promise<FleetFetchResult> {
  if (mode === 'api') {
    const [vehiclesRes, driversRes] = await Promise.all([
      apiRequest<FleetCandidateRecord[]>(FLEET_API_ENDPOINT, { signal }),
      apiRequest<DriverRecord[]>(DRIVERS_API_ENDPOINT, { signal }),
    ]);

    return {
      vehicles: vehiclesRes.data,
      drivers: driversRes.data,
      source: 'api',
      dataSourceLabel: `${envConfig.apiBaseUrl.replace(/\/$/, '')}${FLEET_API_ENDPOINT}`,
    };
  }

  return Promise.resolve({
    vehicles: MOCK_FLEET_VEHICLES.map((v) => ({
      ...v,
      coordinates: { ...v.coordinates },
      spotQuotation: v.spotQuotation ? { ...v.spotQuotation } : null,
    })),
    drivers: MOCK_DRIVER_RECORDS.map((d) => ({ ...d })),
    source: 'mock',
    dataSourceLabel: 'Synthetic local fleet dataset',
  });
}
