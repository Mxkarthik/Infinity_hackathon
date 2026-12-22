import {
  Clock,
  IndianRupee,
  MapPin,
  Package,
  Truck,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type { FreightOpportunity } from '@/types';
import {
  formatCurrencyInr,
  formatWeightTonnes,
  PLACEHOLDER_VALUE,
} from '@/utils';

export interface FleetAllocationPlaceholderProps {
  selectedShipment?: FreightOpportunity | null;
}

/**
 * Left-hand fleet planning parameter sidebar.
 * Displays read-only shipment fields when a freight opportunity has been selected
 * via "Plan This Shipment". Actual fleet assignment & optimization arrive in Phase 03.
 */
export function FleetAllocationPlaceholder({
  selectedShipment = null,
}: FleetAllocationPlaceholderProps) {
  const planningParameterSlots = [
    {
      label: 'Origin hub',
      icon: MapPin,
      value: selectedShipment?.origin ?? null,
    },
    {
      label: 'Destination hub',
      icon: MapPin,
      value: selectedShipment?.destination ?? null,
    },
    {
      label: 'Cargo volume',
      icon: Package,
      value: selectedShipment
        ? `${formatWeightTonnes(selectedShipment.weightKg)} (${selectedShipment.cargoCategory})`
        : null,
    },
    {
      label: 'Required vehicle capacity',
      icon: Truck,
      value: selectedShipment?.requiredVehicleType ?? null,
    },
    {
      label: 'Quoted freight revenue',
      icon: IndianRupee,
      value: selectedShipment
        ? formatCurrencyInr(selectedShipment.quotedRevenueInr, selectedShipment.currency)
        : null,
    },
    {
      label: 'Initial delivery allowance',
      icon: Clock,
      value: selectedShipment
        ? `${selectedShipment.deliveryAllowanceMinutes} min`
        : null,
    },
  ] as const;

  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Fleet planning
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {selectedShipment ? `Pre-filled: ${selectedShipment.id}` : 'Trip input parameters'}
          </p>
        </div>
        <Badge variant={selectedShipment ? 'brand' : 'neutral'}>
          {selectedShipment ? 'Read-only' : 'Slot'}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <ul className="space-y-3" aria-label="Trip planning parameters">
          {planningParameterSlots.map(({ label, icon: Icon, value }) => (
            <li
              key={label}
              className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5"
            >
              <Icon
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-teal-700)]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">{label}</p>
                <p
                  className={
                    value
                      ? 'mt-1 text-sm font-semibold text-[var(--text-primary)]'
                      : 'mt-1 text-sm font-semibold text-[var(--text-subtle)]'
                  }
                >
                  {value ?? PLACEHOLDER_VALUE}
                </p>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-5 space-y-2">
          <Button
            variant="primary"
            className="w-full"
            disabled
            aria-describedby="simulate-phase-note"
          >
            Simulate strategy
          </Button>
          <p
            id="simulate-phase-note"
            className="text-center text-[11px] text-[var(--text-subtle)]"
          >
            Fleet assignment &amp; simulation connect in Phase 03
          </p>
        </div>
      </div>
    </Card>
  );
}
