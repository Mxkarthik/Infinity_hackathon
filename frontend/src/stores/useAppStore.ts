import { create } from 'zustand';
import { envConfig } from '@/config';
import type { CorridorHub, DataSourceMode } from '@/types';

export interface AppShellState {
  /** Whether the desktop left sidebar is collapsed to icon-only mode */
  isSidebarCollapsed: boolean;
  /** Whether the mobile slide-over sidebar drawer is open */
  isMobileNavOpen: boolean;
  /** Active data adapter mode read from environment configuration */
  dataMode: DataSourceMode;
  /** Reserved hub filter state for Phase 02+ freight & map integration */
  selectedCorridorHub: CorridorHub | null;

  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  setSelectedCorridorHub: (hub: CorridorHub | null) => void;
}

export const useAppStore = create<AppShellState>((set) => ({
  isSidebarCollapsed: false,
  isMobileNavOpen: false,
  dataMode: envConfig.dataMode,
  selectedCorridorHub: null,

  toggleSidebar: () =>
    set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ isSidebarCollapsed: collapsed }),
  setMobileNavOpen: (open) => set({ isMobileNavOpen: open }),
  setSelectedCorridorHub: (hub) => set({ selectedCorridorHub: hub }),
}));
