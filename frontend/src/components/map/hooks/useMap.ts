import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  type ErrorEvent,
} from 'maplibre-gl';
import { ensureMapLibreWorkerConfigured } from '../map.worker';
import type { LngLatTuple, MapErrorInfo } from '../map.types';
import type { MapAppearance } from '../theme/mapTheme.tokens';
import { applyBasemapThemeOverrides } from '../utils/basemapStyle';
import { ensureMapMarkerIcons } from '../utils/markerIcons';

export interface UseMapOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  initialCenter: LngLatTuple;
  initialZoom: number;
  initialPitch?: number;
  initialBearing?: number;
  styleUrl: string;
  mapTheme: MapAppearance;
  retryKey: number;
  styleTransform?: (map: MapLibreMap, theme: MapAppearance) => void;
  onMapReady?: () => void;
  onMapError?: (error: MapErrorInfo) => void;
  onStyleSwitchRollback?: (restoredTheme: MapAppearance) => void;
}

export interface StyleSwitchErrorInfo {
  failedUrl: string;
  failedTheme: MapAppearance;
  message: string;
}

export interface UseMapResult {
  map: MapLibreMap | null;
  isLoaded: boolean;
  isSwitchingStyle: boolean;
  styleVersion: number;
  error: MapErrorInfo | null;
  styleSwitchError: StyleSwitchErrorInfo | null;
  retryStyleSwitch: () => void;
  tileWarningCount: number;
}

function isWebGlAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

/**
 * Manages a single MapLibre GL JS instance per mount with:
 * - Race-condition-safe Light/Dark style switching (`switchSeqRef`)
 * - Camera center, zoom, bearing, and pitch preservation across switches
 * - Subtle `isSwitchingStyle` indicator
 * - Automatic rollback to last working style if a switched style fails or times out
 * - Idempotent `styleVersion` increments so all operational layers re-register cleanly
 */
export function useMap({
  containerRef,
  initialCenter,
  initialZoom,
  initialPitch = 0,
  initialBearing = 0,
  styleUrl,
  mapTheme,
  retryKey,
  styleTransform,
  onMapReady,
  onMapError,
  onStyleSwitchRollback,
}: UseMapOptions): UseMapResult {
  const [mapInstance, setMapInstance] = useState<MapLibreMap | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSwitchingStyle, setIsSwitchingStyle] = useState(false);
  const [styleVersion, setStyleVersion] = useState(0);
  const [error, setError] = useState<MapErrorInfo | null>(null);
  const [styleSwitchError, setStyleSwitchError] = useState<StyleSwitchErrorInfo | null>(null);
  const [tileWarningCount, setTileWarningCount] = useState(0);
  const [styleRetryCounter, setStyleRetryCounter] = useState(0);

  const onMapReadyRef = useRef(onMapReady);
  const onMapErrorRef = useRef(onMapError);
  const onRollbackRef = useRef(onStyleSwitchRollback);
  const styleTransformRef = useRef(styleTransform ?? applyBasemapThemeOverrides);
  const initialCenterRef = useRef(initialCenter);
  const initialZoomRef = useRef(initialZoom);
  const initialPitchRef = useRef(initialPitch);
  const initialBearingRef = useRef(initialBearing);
  const initialStyleUrlRef = useRef(styleUrl);
  const currentStyleUrlRef = useRef(styleUrl);
  const lastWorkingRef = useRef<{ url: string; theme: MapAppearance }>({
    url: styleUrl,
    theme: mapTheme,
  });
  const themeRef = useRef<MapAppearance>(mapTheme);
  const switchSeqRef = useRef(0);

  useEffect(() => {
    onMapReadyRef.current = onMapReady;
    onMapErrorRef.current = onMapError;
    onRollbackRef.current = onStyleSwitchRollback;
    styleTransformRef.current = styleTransform ?? applyBasemapThemeOverrides;
  }, [onMapReady, onMapError, onStyleSwitchRollback, styleTransform]);

  useEffect(() => {
    themeRef.current = mapTheme;
  }, [mapTheme]);

  // Primary map mount effect (does NOT depend on styleUrl so switches never recreate map)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let disposed = false;
    let hasStyleLoaded = false;

    setIsLoaded(false);
    setIsSwitchingStyle(false);
    setStyleVersion(0);
    setError(null);
    setStyleSwitchError(null);
    setTileWarningCount(0);

    if (!isWebGlAvailable()) {
      const webglError: MapErrorInfo = {
        code: 'WEBGL_UNSUPPORTED',
        message: 'WebGL is unavailable in this browser or device, so the interactive map cannot render.',
        recoverable: false,
      };
      setError(webglError);
      onMapErrorRef.current?.(webglError);
      return;
    }

    let instance: MapLibreMap;
    const mountStyleUrl = currentStyleUrlRef.current || initialStyleUrlRef.current;

    try {
      ensureMapLibreWorkerConfigured();
      instance = new MapLibreMap({
        container,
        style: mountStyleUrl,
        center: [initialCenterRef.current[0], initialCenterRef.current[1]],
        zoom: initialZoomRef.current,
        pitch: initialPitchRef.current,
        bearing: initialBearingRef.current,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        maxZoom: 18,
        minZoom: 4,
      });

      instance.addControl(
        new AttributionControl({
          compact: false,
          customAttribution: 'OpenFreeMap · © OpenStreetMap contributors',
        }),
        'bottom-left',
      );
    } catch (initErr) {
      const message =
        initErr instanceof Error
          ? initErr.message
          : 'Failed to initialize MapLibre GL JS.';
      const initError: MapErrorInfo = {
        code: 'INIT_ERROR',
        message,
        recoverable: true,
      };
      setError(initError);
      onMapErrorRef.current?.(initError);
      return;
    }

    const handleLoad = () => {
      if (disposed) {
        return;
      }
      styleTransformRef.current(instance, themeRef.current);
      ensureMapMarkerIcons(instance);
      lastWorkingRef.current = { url: mountStyleUrl, theme: themeRef.current };
      hasStyleLoaded = true;
      setIsLoaded(true);
      setStyleVersion((v) => v + 1);
      setError(null);
    };

    const handleError = (event: ErrorEvent) => {
      if (disposed) {
        return;
      }

      const rawMessage =
        event.error instanceof Error
          ? event.error.message
          : 'Unable to load map tiles or style resources.';

      if (!hasStyleLoaded) {
        const styleError: MapErrorInfo = {
          code: 'STYLE_LOAD_ERROR',
          message: `Could not load the vector basemap (${rawMessage}). Check network access or retry.`,
          recoverable: true,
        };
        setError(styleError);
        onMapErrorRef.current?.(styleError);
        return;
      }

      setTileWarningCount((count) => count + 1);
      onMapErrorRef.current?.({
        code: 'TILE_LOAD_WARNING',
        message: rawMessage,
        recoverable: true,
      });
    };

    instance.on('load', handleLoad);
    instance.on('error', handleError);

    const timeoutId = window.setTimeout(() => {
      if (disposed || hasStyleLoaded) {
        return;
      }
      const timeoutError: MapErrorInfo = {
        code: 'STYLE_LOAD_ERROR',
        message: 'Timed out while loading the OpenFreeMap basemap style. Please retry.',
        recoverable: true,
      };
      setError(timeoutError);
      onMapErrorRef.current?.(timeoutError);
    }, 15_000);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!disposed) {
          instance.resize();
        }
      });
      resizeObserver.observe(container);
    }

    setMapInstance(instance);

    return () => {
      disposed = true;
      window.clearTimeout(timeoutId);
      resizeObserver?.disconnect();
      instance.off('load', handleLoad);
      instance.off('error', handleError);
      setMapInstance(null);
      setIsLoaded(false);
      instance.remove();
    };
  }, [containerRef, retryKey]);

  // Race-condition-safe style switch effect with camera preservation & rollback
  useEffect(() => {
    if (!mapInstance || !isLoaded) {
      currentStyleUrlRef.current = styleUrl;
      return;
    }
    if (currentStyleUrlRef.current === styleUrl && styleRetryCounter === 0) {
      styleTransformRef.current(mapInstance, mapTheme);
      return;
    }

    const seq = switchSeqRef.current + 1;
    switchSeqRef.current = seq;

    const savedCenter = mapInstance.getCenter();
    const savedZoom = mapInstance.getZoom();
    const savedBearing = mapInstance.getBearing();
    const savedPitch = mapInstance.getPitch();
    const fallback = { ...lastWorkingRef.current };

    currentStyleUrlRef.current = styleUrl;
    setIsSwitchingStyle(true);
    setStyleSwitchError(null);

    const restoreCamera = () => {
      mapInstance.jumpTo({
        center: [savedCenter.lng, savedCenter.lat],
        zoom: savedZoom,
        bearing: savedBearing,
        pitch: savedPitch,
      });
    };

    const rollbackToWorking = (message: string) => {
      if (switchSeqRef.current !== seq) {
        return;
      }
      setIsSwitchingStyle(false);
      setStyleSwitchError({
        failedUrl: styleUrl,
        failedTheme: mapTheme,
        message,
      });
      currentStyleUrlRef.current = fallback.url;
      onRollbackRef.current?.(fallback.theme);
      try {
        mapInstance.once('style.load', () => {
          styleTransformRef.current(mapInstance, fallback.theme);
          ensureMapMarkerIcons(mapInstance);
          restoreCamera();
          setStyleVersion((v) => v + 1);
        });
        mapInstance.setStyle(fallback.url);
      } catch {
        // Keep existing state safely
      }
    };

    const handleStyleReload = () => {
      if (switchSeqRef.current !== seq) {
        return;
      }
      window.clearTimeout(switchTimeoutId);
      styleTransformRef.current(mapInstance, mapTheme);
      ensureMapMarkerIcons(mapInstance);
      restoreCamera();
      lastWorkingRef.current = { url: styleUrl, theme: mapTheme };
      setIsSwitchingStyle(false);
      setStyleSwitchError(null);
      setStyleVersion((v) => v + 1);
    };

    const switchTimeoutId = window.setTimeout(() => {
      rollbackToWorking(`Timed out switching to ${mapTheme} map style. Restored previous theme.`);
    }, 12_000);

    mapInstance.once('style.load', handleStyleReload);
    try {
      mapInstance.setStyle(styleUrl);
    } catch {
      window.clearTimeout(switchTimeoutId);
      rollbackToWorking(`Failed to load ${mapTheme} map style. Restored previous theme.`);
    }

    return () => {
      window.clearTimeout(switchTimeoutId);
      mapInstance.off('style.load', handleStyleReload);
    };
  }, [mapInstance, isLoaded, styleUrl, mapTheme, styleRetryCounter]);

  const retryStyleSwitch = useCallback(() => {
    setStyleRetryCounter((c) => c + 1);
  }, []);

  return {
    map: mapInstance,
    isLoaded,
    isSwitchingStyle,
    styleVersion,
    error,
    styleSwitchError,
    retryStyleSwitch,
    tileWarningCount,
  };
}
