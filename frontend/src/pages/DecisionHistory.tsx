import { History } from 'lucide-react';
import { EmptyState, PlaceholderPanel } from '@/components/ui';
import { FinancialAnalysisPlaceholder } from '@/features/financial-analysis';

export function DecisionHistory() {
  return (
    <div className="space-y-4">
      <PlaceholderPanel
        title="Decision revision log"
        subtitle="Audit trail of confirmed operational updates and strategy comparisons"
        badgeText="Phase 02"
      >
        <EmptyState
          icon={History}
          title="No strategy revisions recorded"
          description="Confirmed changes triggered manually or via the AI voice advisor will be listed here alongside previous vs. revised financial deltas."
          phaseTag="Awaiting API"
        />
      </PlaceholderPanel>

      <FinancialAnalysisPlaceholder />
    </div>
  );
}
