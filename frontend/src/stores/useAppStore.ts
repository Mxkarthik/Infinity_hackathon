import { create } from 'zustand';
import { envConfig } from '@/config';
import type { CorridorHub, DataSourceMode } from '@/types';

const NAV_COLLAPSED_STORAGE_KEY = 'fleetai.nav.collapsed';

function readStoredNavCollapsed(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    const raw = window.localStorage.getItem(NAV_COLLAPSED_STORAGE_KEY);
    if (raw === 'false') return false;
    if (raw === 'true') return true;
  } catch {
    // Ignore storage access errors
  }
  // Default collapsed to keep full-width workspace and KPI cards 100% unobstructed on first load
  return true;
}

function writeStoredNavCollapsed(collapsed: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(
      NAV_COLLAPSED_STORAGE_KEY,
      collapsed ? 'true' : 'false',
    );
  } catch {
    // Non-fatal UI preference error
  }
}

/**
 * Single source of truth for the route-restricted AI Advisor requirement:
 * AI Advisor is visible and active exclusively on `/fleet-planning`.
 */
export function isFleetPlanningPath(pathname: string): boolean {
  const clean = pathname.split('?')[0]?.split('#')[0] ?? pathname;
  return clean === '/fleet-planning' || clean === '/fleet-planning/';
}

export interface AppShellState {
  /** Whether the floating desktop left navigation panel is collapsed to its compact launcher pill */
  isSidebarCollapsed: boolean;
  /** Whether the mobile slide-out navigation drawer is open */
  isMobileNavOpen: boolean;
  /** Active data adapter mode read from environment configuration */
  dataMode: DataSourceMode;
  /** Reserved hub filter state */
  selectedCorridorHub: CorridorHub | null;

  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  setSelectedCorridorHub: (hub: CorridorHub | null) => void;
}

export const useAppStore = create<AppShellState>((set) => ({
  isSidebarCollapsed: readStoredNavCollapsed(),
  isMobileNavOpen: false,
  dataMode: envConfig.dataMode,
  selectedCorridorHub: null,

  toggleSidebar: () =>
    set((state) => {
      const next = !state.isSidebarCollapsed;
      writeStoredNavCollapsed(next);
      return { isSidebarCollapsed: next };
    }),
  setSidebarCollapsed: (collapsed) => {
    writeStoredNavCollapsed(collapsed);
    set({ isSidebarCollapsed: collapsed });
  },
  setMobileNavOpen: (open) => set({ isMobileNavOpen: open }),
  setSelectedCorridorHub: (hub) => set({ selectedCorridorHub: hub }),
}));
