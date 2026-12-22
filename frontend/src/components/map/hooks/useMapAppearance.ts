import { useCallback, useEffect, useState } from 'react';
import type { MapAppearance } from '../theme/mapTheme.tokens';

export const MAP_APPEARANCE_STORAGE_KEY = 'fleetai.map.appearance';

export function isValidMapAppearance(value: unknown): value is MapAppearance {
  return value === 'light' || value === 'dark';
}

export function readStoredMapAppearance(): MapAppearance {
  if (typeof window === 'undefined') {
    return 'light';
  }
  try {
    const raw = window.localStorage.getItem(MAP_APPEARANCE_STORAGE_KEY);
    return isValidMapAppearance(raw) ? raw : 'light';
  } catch {
    return 'light';
  }
}

export function persistMapAppearance(value: MapAppearance): void {
  if (typeof window === 'undefined' || !isValidMapAppearance(value)) {
    return;
  }
  try {
    window.localStorage.setItem(MAP_APPEARANCE_STORAGE_KEY, value);
  } catch {
    // Ignore storage quota or private-mode access errors
  }
}

/**
 * Independent Light/Dark map appearance state persisted in localStorage.
 * Supports controlled (`controlledTheme` + `onChange`) and uncontrolled usage.
 */
export function useMapAppearance(
  controlledTheme?: MapAppearance,
  onChange?: (theme: MapAppearance) => void,
): {
  appearance: MapAppearance;
  setAppearance: (next: MapAppearance) => void;
  toggleAppearance: () => void;
} {
  const [internalAppearance, setInternalAppearance] = useState<MapAppearance>(() =>
    readStoredMapAppearance(),
  );

  const appearance: MapAppearance = controlledTheme ?? internalAppearance;

  const setAppearance = useCallback(
    (next: MapAppearance) => {
      if (!isValidMapAppearance(next)) {
        return;
      }
      persistMapAppearance(next);
      if (onChange) {
        onChange(next);
      } else {
        setInternalAppearance(next);
      }
    },
    [onChange],
  );

  const toggleAppearance = useCallback(() => {
    setAppearance(appearance === 'light' ? 'dark' : 'light');
  }, [appearance, setAppearance]);

  useEffect(() => {
    if (controlledTheme || typeof window === 'undefined') {
      return;
    }
    const handleStorage = (event: StorageEvent) => {
      if (event.key === MAP_APPEARANCE_STORAGE_KEY && isValidMapAppearance(event.newValue)) {
        setInternalAppearance(event.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [controlledTheme]);

  return { appearance, setAppearance, toggleAppearance };
}
