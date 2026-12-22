import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  AttributionControl,
  Map as MapLibreMap,
  type ErrorEvent,
} from 'maplibre-gl';
import { ensureMapLibreWorkerConfigured } from '../map.worker';
import type { LngLatTuple, MapErrorInfo } from '../map.types';

export interface UseMapOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  initialCenter: LngLatTuple;
  initialZoom: number;
  styleUrl: string;
  retryKey: number;
  onMapReady?: () => void;
  onMapError?: (error: MapErrorInfo) => void;
}

export interface UseMapResult {
  map: MapLibreMap | null;
  isLoaded: boolean;
  error: MapErrorInfo | null;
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
 * Manages the lifecycle of a single MapLibre GL JS instance.
 * - Initializes exactly once per mount (or explicit retryKey increment)
 * - Compatible with React Strict Mode double-invocation
 * - Keeps AttributionControl always enabled for OpenFreeMap / OpenStreetMap
 * - Attaches ResizeObserver so sidebar collapse/expand resizes cleanly
 * - Distinguishes fatal style-load failures from transient tile warnings
 */
export function useMap({
  containerRef,
  initialCenter,
  initialZoom,
  styleUrl,
  retryKey,
  onMapReady,
  onMapError,
}: UseMapOptions): UseMapResult {
  const [mapInstance, setMapInstance] = useState<MapLibreMap | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [error, setError] = useState<MapErrorInfo | null>(null);
  const [tileWarningCount, setTileWarningCount] = useState(0);

  // Store latest callbacks and initial viewport in refs so map is never recreated on re-render
  const onMapReadyRef = useRef(onMapReady);
  const onMapErrorRef = useRef(onMapError);
  const initialCenterRef = useRef(initialCenter);
  const initialZoomRef = useRef(initialZoom);

  useEffect(() => {
    onMapReadyRef.current = onMapReady;
    onMapErrorRef.current = onMapError;
  }, [onMapReady, onMapError]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let disposed = false;
    let hasStyleLoaded = false;

    setIsLoaded(false);
    setError(null);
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
    try {
      ensureMapLibreWorkerConfigured();
      instance = new MapLibreMap({
        container,
        style: styleUrl,
        center: [initialCenterRef.current[0], initialCenterRef.current[1]],
        zoom: initialZoomRef.current,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        maxZoom: 18,
        minZoom: 4,
      });

      // Preserve OpenFreeMap / OpenStreetMap attribution visibly at all times
      instance.addControl(
        new AttributionControl({
          compact: false,
          customAttribution: 'OpenFreeMap · © OpenStreetMap contributors',
        }),
        'bottom-right',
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
      hasStyleLoaded = true;
      setIsLoaded(true);
      setError(null);
      onMapReadyRef.current?.();
    };

    const handleError = (event: ErrorEvent) => {
      if (disposed) {
        return;
      }

      const rawMessage =
        event.error instanceof Error
          ? event.error.message
          : 'Unable to load map tiles or style resources.';

      // Fatal error if the base style itself has not loaded yet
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

      // Transient tile warning once the basemap is already active
      setTileWarningCount((count) => count + 1);
      onMapErrorRef.current?.({
        code: 'TILE_LOAD_WARNING',
        message: rawMessage,
        recoverable: true,
      });
    };

    instance.on('load', handleLoad);
    instance.on('error', handleError);

    // Style load timeout safety guard (in case a remote tile server hangs silently)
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

    // Observe container size changes (sidebar collapse/expand, responsive breakpoints)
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
  }, [containerRef, styleUrl, retryKey]);

  return {
    map: mapInstance,
    isLoaded,
    error,
    tileWarningCount,
  };
}
