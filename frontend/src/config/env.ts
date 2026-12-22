import type { DataSourceMode } from '@/types';

const DEFAULT_API_BASE_URL = 'http://localhost:5000/api/v1';
const DEFAULT_APP_NAME = 'VahaniQ';
const DEFAULT_MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

function resolveDataMode(rawValue: string | undefined): DataSourceMode {
  return rawValue === 'api' ? 'api' : 'mock';
}

export interface AppEnvConfig {
  readonly apiBaseUrl: string;
  readonly dataMode: DataSourceMode;
  readonly appName: string;
  readonly mapStyleUrl: string;
  readonly isDemoMode: boolean;
}

export const envConfig: AppEnvConfig = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL,
  dataMode: resolveDataMode(import.meta.env.VITE_DATA_MODE),
  appName: import.meta.env.VITE_APP_NAME?.trim() || DEFAULT_APP_NAME,
  mapStyleUrl: import.meta.env.VITE_MAP_STYLE_URL?.trim() || DEFAULT_MAP_STYLE_URL,
  get isDemoMode(): boolean {
    return this.dataMode === 'mock';
  },
};
