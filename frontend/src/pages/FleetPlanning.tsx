import { FleetAllocationPlaceholder } from '@/features/fleet-allocation';
import { RouteSimulationPlaceholder } from '@/features/route-simulation';
import { FinancialAnalysisPlaceholder } from '@/features/financial-analysis';

export function FleetPlanning() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="xl:col-span-4">
        <FleetAllocationPlaceholder />
      </div>
      <div className="flex flex-col gap-4 xl:col-span-8">
        <RouteSimulationPlaceholder />
        <FinancialAnalysisPlaceholder />
      </div>
    </div>
  );
}
