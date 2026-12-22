import { Route } from 'lucide-react';
import { EmptyState, PlaceholderPanel } from '@/components/ui';

export function RouteSimulationPlaceholder() {
  return (
    <PlaceholderPanel
      title="Route simulation"
      subtitle="Candidate corridors, travel time, and delivery feasibility"
      badgeText="Phase 02"
    >
      <EmptyState
        icon={Route}
        title="Route simulation unavailable in Phase 01"
        description="Backend-computed route candidates, distance comparisons, and operational cost simulations will appear here once integrated."
        phaseTag="Upcoming"
      />
    </PlaceholderPanel>
  );
}
