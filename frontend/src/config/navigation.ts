import type { NavItemConfig } from '@/types';

export const navigationItems: readonly NavItemConfig[] = [
  {
    id: 'overview',
    label: 'Overview',
    path: '/',
    pageTitle: 'Operations overview',
    pageSubtitle: 'Unified workspace for corridor demand, fleet allocation, and financial outcomes',
    iconName: 'home',
  },
  {
    id: 'freight-demand',
    label: 'Freight Demand',
    path: '/freight-demand',
    pageTitle: 'Freight demand',
    pageSubtitle: 'Corridor opportunities, demand forecasts, and cargo validation workspace',
    iconName: 'boxes',
  },
  {
    id: 'fleet-planning',
    label: 'Fleet Planning',
    path: '/fleet-planning',
    pageTitle: 'Fleet planning',
    pageSubtitle: 'Leased vs. spot allocation, route simulation, and return-load review',
    iconName: 'truck',
  },
  {
    id: 'decision-history',
    label: 'Decision History',
    path: '/decision-history',
    pageTitle: 'Decision history',
    pageSubtitle: 'Audit trail comparing previous and revised transportation strategies',
    iconName: 'history',
  },
] as const;

export function findNavItemByPath(pathname: string): NavItemConfig {
  const matched = navigationItems.find((item) => item.path === pathname);
  return matched ?? (navigationItems[0] as NavItemConfig);
}
