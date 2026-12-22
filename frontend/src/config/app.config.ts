import type { CorridorHub } from '@/types';
import { envConfig } from './env';

export interface AppBrandConfig {
  name: string;
  /** Optional prefix/accent split so brand mark can highlight the final glyph */
  namePrefix: string;
  nameAccent: string;
  tagline: string;
  phaseLabel: string;
  corridorHubs: readonly CorridorHub[];
  userPlaceholder: {
    displayName: string;
    role: string;
    initials: string;
  };
}

function splitBrandName(name: string): { prefix: string; accent: string } {
  if (name.length <= 2) {
    return { prefix: '', accent: name };
  }
  if (name.endsWith('AI')) {
    return {
      prefix: name.slice(0, -2),
      accent: 'AI',
    };
  }
  return {
    prefix: name.slice(0, -1),
    accent: name.slice(-1),
  };
}

const brandParts = splitBrandName(envConfig.appName);

export const appConfig: AppBrandConfig = {
  name: envConfig.appName,
  namePrefix: brandParts.prefix,
  nameAccent: brandParts.accent,
  tagline: 'Freight & Fleet Optimization Platform',
  phaseLabel: 'Phase 01 Foundation',
  corridorHubs: ['Anakapalli', 'Visakhapatnam', 'Hyderabad'] as const,
  userPlaceholder: {
    displayName: 'Fleet Owner',
    role: 'Workspace Operator',
    initials: 'FO',
  },
};
