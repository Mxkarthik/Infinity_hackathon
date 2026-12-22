import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import * as THREE from 'three';
import type { LngLatTuple } from '@/components/map/map.types';
import { createFleetTruckGroup, disposeObject3D } from './truckModels';

export interface StaticTruckPlacement {
  id: string;
  coordinates: LngLatTuple;
  /** Heading clockwise from North in degrees (0 = North, 90 = East) */
  headingDeg?: number;
}

const MIN_VISIBLE_ZOOM = 8.4;

/**
 * Computes bounded scale in Mercator units so stationary miniature trucks remain
 * crisp and legible across corridor zoom levels without obscuring city geography.
 */
function computeTruckMercatorScale(zoom: number, meterUnit: number): number {
  const referenceMeters = 1080;
  const zoomFactor = Math.pow(2, 10.6 - zoom);
  const clampedFactor = Math.max(0.28, Math.min(3.8, zoomFactor));
  return meterUnit * referenceMeters * clampedFactor;
}

/**
 * Stationary 3D Fleet AI trucks anchored to real WGS84 coordinates inside MapLibre GL JS.
 * - ZERO movement, ZERO animation loop, ZERO fake GPS telemetry.
 * - Uses Three.js inside a single WebGL custom layer with `renderer.resetState()`
 *   so underlying OpenFreeMap vector tiles and emerald routes render undisturbed.
 */
export function createStaticTruckLayer(
  id: string,
  placements: readonly StaticTruckPlacement[],
  isVisible: () => boolean,
): CustomLayerInterface {
  let mapRef: MapLibreMap | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.Camera | null = null;
  const truckEntries: Array<{
    group: THREE.Group;
    mercator: MercatorCoordinate;
    meterScale: number;
    yawRad: number;
  }> = [];

  return {
    id,
    type: 'custom',
    renderingMode: '3d',

    onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
      mapRef = map;
      camera = new THREE.Camera();
      scene = new THREE.Scene();

      // Balanced daylight lighting illuminating top, front, and side faces
      scene.add(new THREE.AmbientLight(0xffffff, 1.45));

      const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
      keyLight.position.set(120, -140, 260);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xd1fae5, 0.75);
      fillLight.position.set(-140, 120, 160);
      scene.add(fillLight);

      for (const item of placements) {
        const [lng, lat] = item.coordinates;
        if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
          continue;
        }
        const mercator = MercatorCoordinate.fromLngLat([lng, lat], 0);
        const group = createFleetTruckGroup();
        // Model faces +X (East); headingDeg=0 is North (+Y in East-North-Up)
        // MapLibre Mercator Y increases South, so East=+X, North=-Y.
        // Yaw around Z: 0 -> East (90° compass). Angle = (90 - headingDeg) inverted for -Y North.
        const headingDeg = item.headingDeg ?? 90;
        const yawRad = THREE.MathUtils.degToRad(headingDeg - 90);
        scene.add(group);
        truckEntries.push({
          group,
          mercator,
          meterScale: mercator.meterInMercatorCoordinateUnits(),
          yawRad,
        });
      }

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
    },

    render(_gl: WebGL2RenderingContext, options: CustomRenderMethodInput) {
      if (!renderer || !scene || !camera || !mapRef || !isVisible()) {
        return;
      }
      const zoom = mapRef.getZoom();
      if (zoom < MIN_VISIBLE_ZOOM || truckEntries.length === 0) {
        return;
      }

      const m = new THREE.Matrix4().fromArray(options.modelViewProjectionMatrix);
      camera.projectionMatrix.copy(m);

      // Keep lights valid and place each truck stationary in world Mercator coordinates
      for (const entry of truckEntries) {
        const s = computeTruckMercatorScale(zoom, entry.meterScale);
        entry.group.position.set(entry.mercator.x, entry.mercator.y, entry.mercator.z);
        // Flip Y scale negatively because MapLibre Mercator Y grows southward
        entry.group.scale.set(s, -s, s);
        entry.group.rotation.set(0, 0, -entry.yawRad);
      }

      renderer.resetState();
      renderer.render(scene, camera);
    },

    onRemove() {
      for (const entry of truckEntries) {
        disposeObject3D(entry.group);
        scene?.remove(entry.group);
      }
      truckEntries.length = 0;
      renderer?.renderLists.dispose();
      renderer = null;
      scene = null;
      camera = null;
      mapRef = null;
    },
  };
}
