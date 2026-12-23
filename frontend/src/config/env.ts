import type { DataSourceMode } from '@/types';

const DEFAULT_API_BASE_URL = '/api/v1';
const DEFAULT_APP_NAME = 'Fleet AI';
const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const DEFAULT_MAP_DARK_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
const DEFAULT_ROUTING_BASE_URL = 'https://router.project-osrm.org';
const DEFAULT_VOICE_API_URL = 'http://localhost:4000';

function resolveDataMode(rawValue: string | undefined): DataSourceMode {
  return rawValue === 'api' ? 'api' : 'mock';
}

/**
 * Ensures deprecated brand spellings resolve to the official "Fleet AI" product name.
 */
function normalizeAppName(rawValue: string | undefined): string {
  const trimmed = rawValue?.trim();
  if (!trimmed) {
    return DEFAULT_APP_NAME;
  }
  const compact = trimmed.toLowerCase().replace(/\s+/g, '');
  if (compact === 'fleetai' || compact === 'vahaniq') {
    return DEFAULT_APP_NAME;
  }
  return trimmed;
}

export interface AppEnvConfig {
  readonly strategyExecution: 'backend' | 'mock';
  readonly apiBaseUrl: string;
  readonly dataMode: DataSourceMode;
  readonly appName: string;
  readonly mapStyleUrl: string;
  readonly mapDarkStyleUrl: string;
  readonly routingBaseUrl: string;
  readonly voiceApiUrl: string;
  readonly isDemoMode: boolean;
  readonly trafficThresholds: {green:number;yellow:number};
  readonly co2KgPerLitre: number;
  readonly planningPreviewAssumptions: {
    defaultMileageKmPerLitre: number;
    maintenanceInrPerKm: number;
    leaseInrPerKm: number;
    spotHireInrPerKm: number;
    tollInrPerKm: number;
    trafficIdleLitresPerHour: number;
  };
}

const LEGACY_LIBERTY_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

function nonnegativeEnv(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return value !== undefined && Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function resolveLightMapStyleUrl(rawValue: string | undefined): string {
  const trimmed = rawValue?.trim();
  if (!trimmed || trimmed === LEGACY_LIBERTY_STYLE_URL) {
    return DEFAULT_MAP_STYLE_URL;
  }
  return trimmed;
}

const configuredGreen=Number(import.meta.env.VITE_TRAFFIC_GREEN_RATIO??0.8);
const configuredYellow=Number(import.meta.env.VITE_TRAFFIC_YELLOW_RATIO??0.5);
const configuredCo2=Number(import.meta.env.VITE_CO2_KG_PER_LITRE??2.68);
const trafficThresholds=configuredYellow>=0&&configuredGreen<=1&&configuredGreen>configuredYellow?
  {green:configuredGreen,yellow:configuredYellow}:{green:0.8,yellow:0.5};
export const envConfig: AppEnvConfig = {
  trafficThresholds,
  co2KgPerLitre:Number.isFinite(configuredCo2)&&configuredCo2>0?configuredCo2:2.68,
  planningPreviewAssumptions: {
    defaultMileageKmPerLitre: nonnegativeEnv(import.meta.env.VITE_PLANNING_MILEAGE_KM_PER_LITRE, 5) || 5,
    maintenanceInrPerKm: nonnegativeEnv(import.meta.env.VITE_PLANNING_MAINTENANCE_INR_PER_KM, 2.5),
    leaseInrPerKm: nonnegativeEnv(import.meta.env.VITE_PLANNING_LEASE_INR_PER_KM, 4),
    spotHireInrPerKm: nonnegativeEnv(import.meta.env.VITE_PLANNING_SPOT_HIRE_INR_PER_KM, 12),
    tollInrPerKm: nonnegativeEnv(import.meta.env.VITE_PLANNING_TOLL_INR_PER_KM, 2),
    trafficIdleLitresPerHour: nonnegativeEnv(import.meta.env.VITE_PLANNING_TRAFFIC_IDLE_LITRES_PER_HOUR, 1.5),
  },
  strategyExecution: import.meta.env.VITE_STRATEGY_EXECUTION === 'mock' ? 'mock' : 'backend',
  apiBaseUrl: DEFAULT_API_BASE_URL,
  dataMode: resolveDataMode(import.meta.env.VITE_DATA_MODE),
  appName: normalizeAppName(import.meta.env.VITE_APP_NAME),
  mapStyleUrl: resolveLightMapStyleUrl(import.meta.env.VITE_MAP_STYLE_URL),
  mapDarkStyleUrl:
    import.meta.env.VITE_MAP_DARK_STYLE_URL?.trim() || DEFAULT_MAP_DARK_STYLE_URL,
  routingBaseUrl:
    import.meta.env.VITE_ROUTING_BASE_URL?.trim() || DEFAULT_ROUTING_BASE_URL,
  voiceApiUrl:
    import.meta.env.VITE_VOICE_API_URL?.trim().replace(/\/+$/, '') ||
    DEFAULT_VOICE_API_URL,
  get isDemoMode(): boolean {
    return this.dataMode === 'mock';
  },
};
