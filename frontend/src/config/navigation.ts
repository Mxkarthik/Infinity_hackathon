import type { NavItemConfig } from '@/types';

export const navigationItems: readonly NavItemConfig[] = [
  {
    id: 'overview',
    label: 'Overview',
    path: '/dashboard',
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
    label: 'Fleet Dispatch',
    path: '/decision-history',
    pageTitle: 'Fleet dispatch & history',
    pageSubtitle: 'Audit trail comparing previous and revised transportation strategies',
    iconName: 'history',
  },
] as const;

export function isNavItemActive(
  itemId: NavItemConfig['id'],
  pathname: string,
): boolean {
  const clean = pathname.split('?')[0]?.split('#')[0] ?? pathname;
  if (itemId === 'overview') {
    return clean === '/dashboard' || clean === '/dashboard/';
  }
  if (itemId === 'fleet-planning') {
    return (
      clean === '/fleet-planning' ||
      clean === '/fleet-planning/' ||
      clean === '/simulation' ||
      clean === '/return-journey'
    );
  }
  const matched = navigationItems.find((item) => item.id === itemId);
  return matched ? clean === matched.path : false;
}

export function findNavItemByPath(pathname: string): NavItemConfig {
  if (pathname === '/simulation') {
    return {
      id: 'fleet-planning',
      label: 'Simulation',
      path: '/simulation',
      pageTitle: 'Transportation Simulation',
      pageSubtitle:
        'Route optimization, financial decision intelligence, and adaptive reevaluation',
      iconName: 'truck',
    };
  }
  if (pathname === '/return-journey') {
    return {
      id: 'fleet-planning',
      label: 'Return Journey',
      path: '/return-journey',
      pageTitle: 'Return Journey Intelligence',
      pageSubtitle:
        'Return freight exploration, round-trip financial analysis, and owner-approved dispatch',
      iconName: 'truck',
    };
  }
  const matched = navigationItems.find((item) => item.path === pathname);
  return matched ?? (navigationItems[0] as NavItemConfig);
}
