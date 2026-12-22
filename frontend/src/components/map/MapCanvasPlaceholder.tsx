import { Compass, MapPin } from 'lucide-react';
import { appConfig } from '@/config';
import { Badge, Card } from '@/components/ui';
import { FreightDemandIndicatorStrip } from '@/features/freight-demand';
import { cn } from '@/utils';

export interface MapCanvasPlaceholderProps {
  className?: string;
}

/**
 * Phase 01 structural placeholder for the future MapLibre GL JS corridor map.
 * No map tiles, coordinates, or simulated routes are rendered in this phase.
 */
export function MapCanvasPlaceholder({ className }: MapCanvasPlaceholderProps) {
  return (
    <Card className={cn('flex flex-col overflow-hidden', className)}>
      {/* Top demand indicators strip matching reference layout rhythm */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-3">
        <FreightDemandIndicatorStrip />
        <Badge variant="neutral">MapLibre GL JS · Phase 02</Badge>
      </div>

      {/* Central map container placeholder */}
      <div className="map-placeholder-grid relative flex min-h-[320px] flex-1 flex-col items-center justify-center p-6 sm:min-h-[360px]">
        <div className="max-w-md rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-card)]/95 px-6 py-5 text-center shadow-[var(--shadow-card)] backdrop-blur-xs">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--color-teal-50)] text-[var(--color-teal-700)]">
            <Compass className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Corridor map canvas
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            Interactive MapLibre GL JS view for routes, vehicle positions, and freight
            opportunities will be connected here in Phase 02.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {appConfig.corridorHubs.map((hub) => (
              <span
                key={hub}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]"
              >
                <MapPin className="h-3 w-3 text-[var(--color-teal-700)]" aria-hidden="true" />
                {hub}
              </span>
            ))}
          </div>
        </div>

        {/* Subtle bottom-left scale placeholder */}
        <div
          aria-hidden="true"
          className="mt-4 flex items-center gap-2 self-start rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-card)]/85 px-2.5 py-1 text-[11px] text-[var(--text-subtle)] sm:absolute sm:bottom-4 sm:left-4 sm:mt-0"
        >
          <span>Map viewport inactive</span>
        </div>

        {/* Subtle bottom-right legend placeholder */}
        <div
          aria-hidden="true"
          className="mt-2 flex items-center gap-3 self-end rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)]/85 px-3 py-1.5 text-[11px] text-[var(--text-muted)] sm:absolute sm:right-4 sm:bottom-4 sm:mt-0"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-[var(--color-teal-600)]" />
            Primary route slot
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t border-dashed border-[var(--color-orange-600)]" />
            Alternate slot
          </span>
        </div>
      </div>
    </Card>
  );
}
