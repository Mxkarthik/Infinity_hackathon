/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_STRATEGY_EXECUTION?: 'mock' | 'backend';
  readonly VITE_DATA_MODE?: string;
  readonly VITE_APP_NAME?: string;
  readonly VITE_MAP_STYLE_URL?: string;
  readonly VITE_MAP_DARK_STYLE_URL?: string;
  readonly VITE_ROUTING_BASE_URL?: string;
  readonly VITE_VOICE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
