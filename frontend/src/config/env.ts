import type { DataSourceMode } from '@/types';

const DEFAULT_APP_NAME = 'Fleet AI';
const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const DEFAULT_MAP_DARK_STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
const DEFAULT_ROUTING_BASE_URL = 'https://router.project-osrm.org';
const DEFAULT_LOCAL_BACKEND_URL = 'http://localhost:4000';
const DEFAULT_PRODUCTION_BACKEND_URL = 'https://infinity-hackathon-1.onrender.com';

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
  readonly backendUrl: string;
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

function resolveBackendUrl(rawValue: string | undefined): string {
  const raw = rawValue?.trim().replace(/\/+$/, '');
  if (raw && raw !== '/api/v1') {
    const root = raw.replace(/\/api\/v1$/, '');
    let parsed: URL;
    try {
      parsed = new URL(root);
    } catch {
      throw new Error('VITE_API_BASE_URL must be an absolute backend URL.');
    }
    if (
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== '/' ||
      parsed.search ||
      parsed.hash
    ) {
      throw new Error('VITE_API_BASE_URL must be a backend origin without a path or credentials.');
    }
    if (!import.meta.env.DEV && ['localhost', '127.0.0.1', '::1'].includes(parsed.hostname)) {
      throw new Error('VITE_API_BASE_URL cannot point to localhost in a production build.');
    }
    return parsed.origin;
  }

  if (!import.meta.env.DEV) {
    return DEFAULT_PRODUCTION_BACKEND_URL;
  }

  const legacyVoiceUrl = import.meta.env.VITE_VOICE_API_URL?.trim().replace(/\/+$/, '');
  return legacyVoiceUrl || DEFAULT_LOCAL_BACKEND_URL;
}

const configuredGreen=Number(import.meta.env.VITE_TRAFFIC_GREEN_RATIO??0.8);
const configuredYellow=Number(import.meta.env.VITE_TRAFFIC_YELLOW_RATIO??0.5);
const configuredCo2=Number(import.meta.env.VITE_CO2_KG_PER_LITRE??2.68);
const trafficThresholds=configuredYellow>=0&&configuredGreen<=1&&configuredGreen>configuredYellow?
  {green:configuredGreen,yellow:configuredYellow}:{green:0.8,yellow:0.5};
const backendUrl = resolveBackendUrl(import.meta.env.VITE_API_BASE_URL);

export const envConfig: AppEnvConfig = {
  backendUrl,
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
  apiBaseUrl: `${backendUrl}/api/v1`,
  dataMode: resolveDataMode(import.meta.env.VITE_DATA_MODE),
  appName: normalizeAppName(import.meta.env.VITE_APP_NAME),
  mapStyleUrl: resolveLightMapStyleUrl(import.meta.env.VITE_MAP_STYLE_URL),
  mapDarkStyleUrl:
    import.meta.env.VITE_MAP_DARK_STYLE_URL?.trim() || DEFAULT_MAP_DARK_STYLE_URL,
  routingBaseUrl:
    import.meta.env.VITE_ROUTING_BASE_URL?.trim() || DEFAULT_ROUTING_BASE_URL,
  voiceApiUrl: backendUrl,
  get isDemoMode(): boolean {
    return this.dataMode === 'mock';
  },
};
