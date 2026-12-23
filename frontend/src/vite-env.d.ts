/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_STRATEGY_EXECUTION?: 'mock' | 'backend';
  readonly VITE_DATA_MODE?: string;
  readonly VITE_APP_NAME?: string;
  readonly VITE_MAP_STYLE_URL?: string;
  readonly VITE_MAP_DARK_STYLE_URL?: string;
  readonly VITE_ROUTING_BASE_URL?: string;
  /** @deprecated Local-development fallback. Use VITE_API_BASE_URL for all backend APIs. */
  readonly VITE_VOICE_API_URL?: string;
  readonly VITE_TRAFFIC_GREEN_RATIO?: string;
  readonly VITE_TRAFFIC_YELLOW_RATIO?: string;
  readonly VITE_CO2_KG_PER_LITRE?: string;
  readonly VITE_PLANNING_MILEAGE_KM_PER_LITRE?: string;
  readonly VITE_PLANNING_MAINTENANCE_INR_PER_KM?: string;
  readonly VITE_PLANNING_LEASE_INR_PER_KM?: string;
  readonly VITE_PLANNING_SPOT_HIRE_INR_PER_KM?: string;
  readonly VITE_PLANNING_TOLL_INR_PER_KM?: string;
  readonly VITE_PLANNING_TRAFFIC_IDLE_LITRES_PER_HOUR?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
