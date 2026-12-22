import type { CorridorHub } from '@/types';
import { envConfig } from './env';

export interface AppBrandConfig {
  name: string;
  namePrefix: string;
  nameAccent: string;
  tagline: string;
  secondaryTagline: string;
  phaseLabel: string;
  corridorHubs: readonly CorridorHub[];
  userPlaceholder: {
    displayName: string;
    role: string;
    initials: string;
  };
}

export const appConfig: AppBrandConfig = {
  name: envConfig.appName,
  namePrefix: 'Fleet ',
  nameAccent: 'AI',
  tagline: 'Every Mile. Optimized.',
  secondaryTagline: 'Human Expertise. AI Intelligence. Mathematical Precision.',
  phaseLabel: 'Enterprise Logistics Platform',
  corridorHubs: ['Anakapalli', 'Visakhapatnam', 'Hyderabad'] as const,
  userPlaceholder: {
    displayName: 'Fleet Owner',
    role: 'Workspace Operator',
    initials: 'FO',
  },
};
