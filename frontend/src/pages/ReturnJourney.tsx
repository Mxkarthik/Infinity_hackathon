import { envConfig } from '@/config';
import { ForecastPanel } from '@/features/fleet-planning/components/PlanningInsights';
import { ReturnJourneyWorkspace } from '@/features/return-load';

export function ReturnJourney() {
  if (envConfig.strategyExecution === "backend") return <ForecastPanel />;
  return <ReturnJourneyWorkspace />;
}
