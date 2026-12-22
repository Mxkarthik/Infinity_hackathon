export type MapAppearance = 'light' | 'dark';

export interface MapFoundationTokens {
  readonly land: string;
  readonly water: string;
  readonly waterway: string;
  readonly park: string;
  readonly residential: string;
  readonly building: string;
  readonly roadMinor: string;
  readonly roadMajor: string;
  readonly highwayCasing: string;
  readonly highwayInner: string;
  readonly secondaryDetail: string;
  readonly boundary: string;
  readonly primaryLabel: string;
  readonly secondaryLabel: string;
  readonly labelHalo: string;
  readonly clusterFill: string;
  readonly clusterRing: string;
  readonly clusterStroke: string;
}

/**
 * Centralized Fleet AI map foundation palette verified for contrast on
 * OpenFreeMap Positron (light) and Dark vector tiles.
 */
export const MAP_FOUNDATION_TOKENS: Record<MapAppearance, MapFoundationTokens> = {
  light: {
    land: '#F1F4F2',
    water: '#D6E7EF',
    waterway: '#C3D8E3',
    park: '#E5ECE7',
    residential: '#E8ECE9',
    building: '#DCE2E7',
    roadMinor: '#E2E8F0',
    roadMajor: '#FFFFFF',
    highwayCasing: '#CBD5E1',
    highwayInner: '#FFFFFF',
    secondaryDetail: '#CBD5E1',
    boundary: '#94A3B8',
    primaryLabel: '#334155',
    secondaryLabel: '#64748B',
    labelHalo: '#F8FAFC',
    clusterFill: '#071827',
    clusterRing: 'rgba(13, 148, 136, 0.24)',
    clusterStroke: '#FFFFFF',
  },
  dark: {
    land: '#111C2B',
    water: '#0B1422',
    waterway: '#132236',
    park: '#102029',
    residential: '#132030',
    building: '#1A293B',
    roadMinor: '#1D2D40',
    roadMajor: '#2C4157',
    highwayCasing: '#182738',
    highwayInner: '#39526D',
    secondaryDetail: '#334155',
    boundary: '#425973',
    primaryLabel: '#CBD5E1',
    secondaryLabel: '#94A3B8',
    labelHalo: '#0B1422',
    clusterFill: '#0D9488',
    clusterRing: 'rgba(45, 212, 191, 0.26)',
    clusterStroke: '#CCFBF1',
  },
};

/** Centralized operational data overlay palette */
export const MAP_OPERATIONAL_COLORS = {
  selectedRouteLight: '#0D9488',
  selectedRouteDark: '#2DD4BF',
  alternativeRoute: '#64748B',
  previousStrategyRoute: '#64748B',
  returnRoute: '#8B5CF6',
  attentionRisk: '#F59E0B',
  unavailableBlocked: '#DC2626',
  vehicleAvailable: '#16A34A',
  vehicleInTransit: '#2563EB',
  freightConfirmed: '#059669',
  freightAvailable: '#2563EB',
  freightUnconfirmed: '#D97706',
  freightUnavailable: '#64748B',
  freightSelected: '#0D9488',
} as const;
