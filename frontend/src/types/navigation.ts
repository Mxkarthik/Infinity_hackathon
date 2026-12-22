export type NavRouteId =
  | 'overview'
  | 'freight-demand'
  | 'fleet-planning'
  | 'decision-history';

export interface NavItemConfig {
  id: NavRouteId;
  label: string;
  path: string;
  pageTitle: string;
  pageSubtitle: string;
  iconName: 'home' | 'boxes' | 'truck' | 'history';
}
