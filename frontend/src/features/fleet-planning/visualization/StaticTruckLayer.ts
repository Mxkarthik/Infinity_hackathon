import type { CustomLayerInterface } from 'maplibre-gl';
import {
  createFleet3DLayer,
  type StaticTruckPlacement,
} from './Fleet3DLayer';

export type { StaticTruckPlacement };

/**
 * Backward-compatible wrapper delegating to the unified MapLibre v6 + Three.js
 * `createFleet3DLayer` renderer (positive-determinant scale + `defaultProjectionData.mainMatrix`).
 */
export function createStaticTruckLayer(
  id: string,
  placements: readonly StaticTruckPlacement[],
  isVisible: () => boolean,
  onError?: (message: string) => void,
): CustomLayerInterface {
  return createFleet3DLayer({
    id,
    trucks: placements,
    terminal: null,
    isVisible,
    onError,
  });
}
