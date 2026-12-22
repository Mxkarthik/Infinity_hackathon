import type { CustomLayerInterface } from 'maplibre-gl';
import type { LngLatTuple } from '@/components/map/map.types';
import { createFleet3DLayer } from './Fleet3DLayer';

/**
 * Backward-compatible wrapper delegating to the unified MapLibre v6 + Three.js
 * `createFleet3DLayer` renderer (port gantry crane strictly for genuine port hubs).
 */
export function createDestinationTerminalLayer(
  id: string,
  destinationName: string,
  coordinates: LngLatTuple,
  isVisible: () => boolean,
  onError?: (message: string) => void,
): CustomLayerInterface {
  return createFleet3DLayer({
    id,
    trucks: [],
    terminal: { destinationName, coordinates },
    isVisible,
    onError,
  });
}
