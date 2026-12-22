import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type CustomRenderMethodInput,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { LngLatTuple } from '@/components/map/map.types';
import {
  createDepotPadGroup,
  createFleetTruckGroup,
  createPortTerminalGroup,
  disposeObject3D,
} from './truckModels';
import { isPortDestination } from './truckPreviewSvg';

export interface StaticTruckPlacement {
  id: string;
  coordinates: LngLatTuple;
  /** Compass heading clockwise from North (0 = North, 90 = East, 180 = South) */
  headingDeg?: number;
  /** Target rendered screen width in CSS pixels at corridor zoom */
  targetWidthPx?: number;
}

export interface DestinationTerminalPlacement {
  destinationName: string;
  coordinates: LngLatTuple;
  targetWidthPx?: number;
}

export interface Fleet3DLayerOptions {
  id: string;
  trucks: readonly StaticTruckPlacement[];
  terminal: DestinationTerminalPlacement | null;
  isVisible: () => boolean;
  onError?: (message: string) => void;
}

const MIN_VISIBLE_ZOOM = 7.8;
/** Model local spans matching new beveled truckModels.ts geometry so map sizes remain unchanged */
const TRUCK_LOCAL_LENGTH = 4.9;
const TERMINAL_LOCAL_SPAN = 5.4;

const effectiveZoomCap = 11.4;

function computeBoundedMercatorScale(
  latDeg: number,
  zoom: number,
  localSpan: number,
  targetWidthPx: number,
  meterInMercator: number,
): number {
  const effectiveZoom = Math.min(zoom, effectiveZoomCap);
  const cosLat = Math.max(0.2, Math.cos((latDeg * Math.PI) / 180));
  const metersPerCssPixel = (156543.03392 * cosLat) / (2 * Math.pow(2, effectiveZoom));
  const targetMeters = targetWidthPx * metersPerCssPixel;
  return (targetMeters / localSpan) * meterInMercator;
}

interface PlacedSceneObject {
  id: string;
  group: THREE.Group;
  scene: THREE.Scene;
  mercator: MercatorCoordinate;
  latDeg: number;
  meterInMercator: number;
  localSpan: number;
  targetWidthPx: number;
  zRotationRad: number;
  zOffsetUnits: number;
}

/**
 * Balanced industrial-miniature studio rig in Y-up model space (+Y UP, +Z South/viewer facing).
 * Shared `RoomEnvironment` provides crisp clearcoat, glass, and metallic reflections without washed-out brightness.
 */
function createLitScene(envTexture: THREE.Texture | null): THREE.Scene {
  const scene = new THREE.Scene();
  if (envTexture) {
    scene.environment = envTexture;
    scene.environmentIntensity = 0.25;
  }

  scene.add(new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.58));

  const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
  keyLight.position.set(8, 12, 10);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xcbd5e1, 0.42);
  rimLight.position.set(-8, 6, -5);
  scene.add(rimLight);

  return scene;
}

/**
 * Unified MapLibre GL JS v6 + Three.js 3D Custom Layer rendering:
 * - Strictly the supplied stationary origin truck(s) + destination terminal
 * - Uses `options.defaultProjectionData.mainMatrix` (0..1 normalized Mercator clip space)
 * - Cancels `mainMatrix` Y-reflection via `scale(s, -s, s)` + `makeRotationX(Math.PI / 2)`
 *   converting Y-up studio models cleanly into Z-up MapLibre space (`det > 0` solid CCW faces!).
 * - Zero animation loops, zero fake vehicle motion, explicit error surfacing.
 */
export function createFleet3DLayer({
  id,
  trucks,
  terminal,
  isVisible,
  onError,
}: Fleet3DLayerOptions): CustomLayerInterface {
  let mapRef: MapLibreMap | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let camera: THREE.Camera | null = null;
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let hasReportedError = false;
  const entries: PlacedSceneObject[] = [];

  const reportError = (err: unknown) => {
    if (hasReportedError) return;
    hasReportedError = true;
    const msg = err instanceof Error ? err.message : String(err);
    onError?.(msg);
  };

  return {
    id,
    type: 'custom',
    renderingMode: '3d',

    onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
      mapRef = map;
      hasReportedError = false;
      camera = new THREE.Camera();
      camera.matrixAutoUpdate = false;

      try {
        renderer = new THREE.WebGLRenderer({
          canvas: map.getCanvas(),
          context: gl,
          antialias: true,
        });
        renderer.autoClear = false;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.92;

        // Shared lightweight RoomEnvironment for crisp automotive clearcoat, glass & steel hubs
        try {
          pmrem = new THREE.PMREMGenerator(renderer);
          envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
        } catch {
          envRT = null;
        }
        const envTex = envRT?.texture ?? null;

        for (const t of trucks) {
          const [lng, lat] = t.coordinates;
          if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;

          const scene = createLitScene(envTex);
          const group = createFleetTruckGroup();
          group.traverse((node) => {
            node.frustumCulled = false;
          });
          scene.add(group);

          const mercator = MercatorCoordinate.fromLngLat([lng, lat], 0);
          // After scale(s, -s, s), local +X=East (90°), local +Y=North (0°), local +Z=Up.
          const headingDeg = t.headingDeg ?? 90;
          const zRotationRad = THREE.MathUtils.degToRad(90 - headingDeg);

          entries.push({
            id: t.id,
            group,
            scene,
            mercator,
            latDeg: lat,
            meterInMercator: mercator.meterInMercatorCoordinateUnits(),
            localSpan: TRUCK_LOCAL_LENGTH,
            targetWidthPx: t.targetWidthPx ?? 80,
            zRotationRad,
            zOffsetUnits: 0.04,
          });
        }

        if (terminal) {
          const [lng, lat] = terminal.coordinates;
          if (Number.isFinite(lng) && Number.isFinite(lat)) {
            const scene = createLitScene(envTex);
            const isPort = isPortDestination(terminal.destinationName);
            const group = isPort ? createPortTerminalGroup() : createDepotPadGroup();
            group.traverse((node) => {
              node.frustumCulled = false;
            });
            scene.add(group);

            const mercator = MercatorCoordinate.fromLngLat([lng, lat], 0);
            entries.push({
              id: 'destination-terminal',
              group,
              scene,
              mercator,
              latDeg: lat,
              meterInMercator: mercator.meterInMercatorCoordinateUnits(),
              localSpan: TERMINAL_LOCAL_SPAN,
              targetWidthPx: terminal.targetWidthPx ?? 105,
              zRotationRad: THREE.MathUtils.degToRad(-8),
              zOffsetUnits: 0.02,
            });
          }
        }
      } catch (err) {
        reportError(err);
      }
    },

    render(gl: WebGL2RenderingContext, options: CustomRenderMethodInput) {
      if (!renderer || !camera || !mapRef || !isVisible() || entries.length === 0) {
        return;
      }

      const zoom = mapRef.getZoom();
      if (zoom < MIN_VISIBLE_ZOOM) {
        return;
      }

      try {
        const mainMatrixArray = options.defaultProjectionData?.mainMatrix;
        if (!mainMatrixArray) {
          reportError('MapLibre v6 defaultProjectionData.mainMatrix unavailable.');
          return;
        }

        const baseMatrix = new THREE.Matrix4().fromArray(mainMatrixArray);
        const yUpToZUp = new THREE.Matrix4().makeRotationX(Math.PI / 2);
        const rotZ = new THREE.Matrix4();
        const localMat = new THREE.Matrix4();
        const scaleVec = new THREE.Vector3();

        renderer.resetState();
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        renderer.state.viewport(
          new THREE.Vector4(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight),
        );
        renderer.setScissorTest(false);

        for (const entry of entries) {
          const s = computeBoundedMercatorScale(
            entry.latDeg,
            zoom,
            entry.localSpan,
            entry.targetWidthPx,
            entry.meterInMercator,
          );

          // `scale(s, -s, s)` cancels MapLibre mainMatrix Y-reflection (det > 0 solid CCW faces).
          // `yUpToZUp` maps our Y-up sculpted truck/port cleanly onto MapLibre's Z-up ground plane.
          scaleVec.set(s, -s, s);
          rotZ.makeRotationZ(entry.zRotationRad);
          localMat
            .makeTranslation(
              entry.mercator.x,
              entry.mercator.y,
              entry.mercator.z + s * entry.zOffsetUnits,
            )
            .scale(scaleVec)
            .multiply(rotZ)
            .multiply(yUpToZUp);

          camera.matrixWorld.identity();
          camera.matrixWorldInverse.identity();
          camera.projectionMatrix.copy(baseMatrix).multiply(localMat);
          camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

          renderer.render(entry.scene, camera);
        }

        renderer.resetState();
      } catch (err) {
        reportError(err);
      }
    },

    onRemove() {
      for (const entry of entries) {
        disposeObject3D(entry.group);
        entry.scene.remove(entry.group);
      }
      entries.length = 0;
      envRT?.dispose();
      envRT = null;
      pmrem?.dispose();
      pmrem = null;
      renderer?.renderLists.dispose();
      renderer = null;
      camera = null;
      mapRef = null;
    },
  };
}
