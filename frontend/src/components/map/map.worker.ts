import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

let isConfigured = false;

/**
 * Configures the MapLibre GL JS v6 worker URL for Vite dev and production builds.
 * Must execute before the first MapLibre Map instance is created.
 *
 * Root cause prevented: without setWorkerUrl(), MapLibre resolves
 * ./maplibre-gl-worker.mjs relative to Vite's pre-bundled dependency URL
 * (node_modules/.vite/deps/), where the worker file does not exist.
 */
export function ensureMapLibreWorkerConfigured(): string {
  if (!isConfigured) {
    setWorkerUrl(workerUrl);
    isConfigured = true;
  }
  return workerUrl;
}
