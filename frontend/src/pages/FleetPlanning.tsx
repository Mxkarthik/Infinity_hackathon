import { Link } from 'react-router-dom';
import { ArrowLeft, Info, Package } from 'lucide-react';
import { Badge, Button, EmptyState, PlaceholderPanel } from '@/components/ui';
import { FinancialAnalysisPlaceholder } from '@/features/financial-analysis';
import { FleetAllocationPlaceholder } from '@/features/fleet-allocation';
import { FreightDetailsCard } from '@/features/freight-demand';
import { RouteSimulationPlaceholder } from '@/features/route-simulation';
import { useFreightStore } from '@/stores';

/**
 * Fleet Planning page.
 * In Phase 02, preserves the selected shipment passed from "Plan This Shipment"
 * as a read-only summary while keeping fleet assignment & simulation pending Phase 03.
 */
export function FleetPlanning() {
  const selectedShipment = useFreightStore((state) => state.selectedShipmentForPlanning);
  const clearShipment = useFreightStore((state) => state.clearShipmentForPlanning);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="xl:col-span-4">
        <FleetAllocationPlaceholder selectedShipment={selectedShipment} />
      </div>

      <div className="flex flex-col gap-4 xl:col-span-8">
        <PlaceholderPanel
          title="Selected shipment for planning"
          subtitle="Saved in shared application state for upcoming fleet assignment"
          badgeText="Phase 03 pending"
          badgeVariant={selectedShipment ? 'brand' : 'neutral'}
          action={
            selectedShipment ? (
              <div className="flex items-center gap-2">
                <Link to="/">
                  <Button variant="outline" size="sm">
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Change shipment
                  </Button>
                </Link>
                <Button variant="ghost" size="sm" onClick={clearShipment}>
                  Clear
                </Button>
              </div>
            ) : (
              <Link to="/">
                <Button variant="outline" size="sm">
                  Explore freight map
                </Button>
              </Link>
            )
          }
        >
          {selectedShipment ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-teal-100)] bg-[var(--color-teal-50)] px-3 py-2 text-xs text-[var(--color-teal-800)]">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Read-only summary preserved for Phase 03. Leased vs. spot fleet
                  assignment and route optimization are not active yet.
                </span>
                {selectedShipment.demoTag ? (
                  <Badge variant="positive" className="ml-auto shrink-0">
                    {selectedShipment.demoTag}
                  </Badge>
                ) : null}
              </div>
              <FreightDetailsCard freight={selectedShipment} readOnly />
            </div>
          ) : (
            <EmptyState
              icon={Package}
              title="No shipment selected yet"
              description="Select a freight marker or listing on the Overview or Freight Demand map and click Plan This Shipment to pass it here for Phase 03 planning."
              phaseTag="Awaiting selection"
            />
          )}
        </PlaceholderPanel>

        <RouteSimulationPlaceholder />
        <FinancialAnalysisPlaceholder />
      </div>
    </div>
  );
}
