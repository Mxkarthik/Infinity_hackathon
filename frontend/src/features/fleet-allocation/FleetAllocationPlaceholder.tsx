import {
  Clock,
  IndianRupee,
  MapPin,
  Package,
  Truck,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { PLACEHOLDER_VALUE } from '@/utils';

const planningParameterSlots = [
  { label: 'Origin hub', icon: MapPin },
  { label: 'Destination hub', icon: MapPin },
  { label: 'Cargo volume', icon: Package },
  { label: 'Assigned vehicle capacity', icon: Truck },
  { label: 'Quoted freight revenue', icon: IndianRupee },
  { label: 'Delivery window', icon: Clock },
] as const;

/**
 * Tall left-hand fleet planning parameter sidebar inspired by the dashboard layout.
 * Strictly a structural placeholder with disabled simulation action in Phase 01.
 */
export function FleetAllocationPlaceholder() {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Fleet planning
          </h2>
          <p className="text-xs text-[var(--text-muted)]">Trip input parameters</p>
        </div>
        <Badge variant="neutral">Slot</Badge>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <ul className="space-y-3" aria-label="Future trip planning parameters">
          {planningParameterSlots.map(({ label, icon: Icon }) => (
            <li
              key={label}
              className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5"
            >
              <Icon
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-slate-400)]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">{label}</p>
                <p className="mt-1 text-sm font-semibold text-[var(--text-subtle)]">
                  {PLACEHOLDER_VALUE}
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
            Simulation engine connects in Phase 02
          </p>
        </div>
      </div>
    </Card>
  );
}
