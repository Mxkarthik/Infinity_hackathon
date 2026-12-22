import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import * as THREE from 'three';
import type { LngLatTuple } from '@/components/map/map.types';
import {
  createDepotPadGroup,
  createPortTerminalGroup,
  disposeObject3D,
} from './truckModels';
import { isPortDestination } from './truckPreviewSvg';

const MIN_VISIBLE_ZOOM = 8.4;

function computeTerminalMercatorScale(zoom: number, meterUnit: number): number {
  const referenceMeters = 1150;
  const zoomFactor = Math.pow(2, 10.6 - zoom);
  const clampedFactor = Math.max(0.28, Math.min(3.5, zoomFactor));
  return meterUnit * referenceMeters * clampedFactor;
}

/**
 * Renders an amber gantry-crane container port terminal STRICTLY for genuine port destinations
 * (Visakhapatnam, Vizag, Kakinada, Chennai). Inland destinations receive a neutral depot pad.
 */
export function createDestinationTerminalLayer(
  id: string,
  destinationName: string,
  coordinates: LngLatTuple,
  isVisible: () => boolean,
): CustomLayerInterface {
  let mapRef: MapLibreMap | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.Camera | null = null;
  let terminalGroup: THREE.Group | null = null;
  let mercator: MercatorCoordinate | null = null;
  let meterScale = 0;

  return {
    id,
    type: 'custom',
    renderingMode: '3d',

    onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
      mapRef = map;
      const [lng, lat] = coordinates;
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
        return;
      }

      // Offset slightly northeast of endpoint marker so gantry crane frames the truck neatly
      mercator = MercatorCoordinate.fromLngLat([lng + 0.012, lat + 0.008], 0);
      meterScale = mercator.meterInMercatorCoordinateUnits();

      camera = new THREE.Camera();
      scene = new THREE.Scene();

      scene.add(new THREE.AmbientLight(0xffffff, 1.45));
      const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.5);
      keyLight.position.set(140, -120, 260);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xbfdbfe, 0.7);
      fillLight.position.set(-120, 120, 180);
      scene.add(fillLight);

      terminalGroup = isPortDestination(destinationName)
        ? createPortTerminalGroup()
        : createDepotPadGroup();
      scene.add(terminalGroup);

      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
    },

    render(_gl: WebGL2RenderingContext, options: CustomRenderMethodInput) {
      if (
        !renderer ||
        !scene ||
        !camera ||
        !mapRef ||
        !terminalGroup ||
        !mercator ||
        !isVisible()
      ) {
        return;
      }
      const zoom = mapRef.getZoom();
      if (zoom < MIN_VISIBLE_ZOOM) {
        return;
      }

      const m = new THREE.Matrix4().fromArray(options.modelViewProjectionMatrix);
      camera.projectionMatrix.copy(m);

      const s = computeTerminalMercatorScale(zoom, meterScale);
      terminalGroup.position.set(mercator.x, mercator.y, mercator.z);
      terminalGroup.scale.set(s, -s, s);
      // Slight gentle angle so crane boom faces coastal water edge naturally
      terminalGroup.rotation.set(0, 0, THREE.MathUtils.degToRad(-12));

      renderer.resetState();
      renderer.render(scene, camera);
    },

    onRemove() {
      if (terminalGroup) {
        disposeObject3D(terminalGroup);
        scene?.remove(terminalGroup);
        terminalGroup = null;
      }
      renderer?.renderLists.dispose();
      renderer = null;
      scene = null;
      camera = null;
      mapRef = null;
      mercator = null;
    },
  };
}
