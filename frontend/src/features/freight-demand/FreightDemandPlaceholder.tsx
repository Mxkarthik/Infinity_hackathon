import { Box, Gauge, PackageCheck, TrendingUp } from 'lucide-react';
import { EmptyState, PlaceholderPanel } from '@/components/ui';
import { PLACEHOLDER_VALUE } from '@/utils';

const indicatorSlots = [
  { label: 'Forecast demand', icon: TrendingUp },
  { label: 'Confirmed cargo', icon: PackageCheck },
  { label: 'Fleet utilization', icon: Gauge },
] as const;

/**
 * Compact header strip displayed above the central map canvas.
 * Values remain placeholders until backend cargo demand APIs are connected.
 */
export function FreightDemandIndicatorStrip() {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      {indicatorSlots.map(({ label, icon: Icon }) => (
        <div key={label} className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-md)] bg-[var(--surface-muted)] text-[var(--text-muted)]">
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="leading-tight">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">{label}</p>
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              {PLACEHOLDER_VALUE}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Full-panel structural placeholder for the Freight Demand feature module.
 */
export function FreightDemandPlaceholder() {
  return (
    <PlaceholderPanel
      title="Freight opportunities & demand forecast"
      subtitle="Anakapalli · Visakhapatnam · Hyderabad corridor intake"
      badgeText="Phase 02"
    >
      <EmptyState
        icon={Box}
        title="No freight data connected"
        description="Predicted cargo demand, confirmed bookings, and validation statuses will populate here from the backend demand service."
        phaseTag="Awaiting API"
      />
    </PlaceholderPanel>
  );
}
