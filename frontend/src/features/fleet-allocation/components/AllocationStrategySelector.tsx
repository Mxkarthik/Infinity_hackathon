import {
  Building2,
  GitMerge,
  Hand,
  Sparkles,
  Target,
  Truck,
} from 'lucide-react';
import { Card } from '@/components/ui';
import { cn } from '@/utils';
import type { VehicleSelectionMode } from '../types/planning.types';

export type AllocationCardMode = VehicleSelectionMode | 'manual';

export interface AllocationStrategySelectorProps {
  activeMode: AllocationCardMode;
  pinnedVehicleId: string | null;
  eligibleLeasedCount: number;
  eligibleSpotCount: number;
  onSelectMode: (mode: AllocationCardMode) => void;
}

const STRATEGIES: ReadonlyArray<{
  id: AllocationCardMode;
  title: string;
  tag?: string;
  description: string;
  bullets: readonly string[];
  icon: typeof GitMerge;
  accentClass: string;
}> = [
  {
    id: 'automatic',
    title: 'Intelligent Hybrid Allocation',
    tag: 'Recommended default',
    description:
      'Evaluate leased and spot vehicles together under active constraints to maximize modeled contribution.',
    bullets: [
      'Evaluate both vehicle categories',
      'Compare feasible strategies',
      'Maximize modeled contribution',
    ],
    icon: GitMerge,
    accentClass: 'teal',
  },
  {
    id: 'leased_only',
    title: 'Leased Fleet Only',
    description:
      'Restrict the eligible candidate pool strictly to owner-leased vehicles.',
    bullets: [
      'Fixed lease tracked separately',
      'Uses modeled fuel, driver & toll',
    ],
    icon: Building2,
    accentClass: 'slate',
  },
  {
    id: 'spot_only',
    title: 'Spot Fleet Only',
    description:
      'Restrict the eligible candidate pool strictly to spot-market vehicles with valid quotes.',
    bullets: [
      'Quote validity enforced',
      'All-inclusive quotes not double-counted',
    ],
    icon: Truck,
    accentClass: 'blue',
  },
  {
    id: 'manual',
    title: 'Manual Allocation',
    description:
      'Pin a specific eligible vehicle below while enforcing all mandatory payload, driver, and quote constraints.',
    bullets: [
      'Maps to hard vehicle pin',
      'Feasibility still strictly verified',
    ],
    icon: Hand,
    accentClass: 'slate',
  },
];

export function AllocationStrategySelector({
  activeMode,
  pinnedVehicleId,
  eligibleLeasedCount,
  eligibleSpotCount,
  onSelectMode,
}: AllocationStrategySelectorProps) {
  return (
    <Card className="overflow-hidden">
      {/* Header + Optimization Objective Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/75 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] bg-[#e3f2ea] text-[#006452] ring-1 ring-inset ring-[#94cdb9]/60">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Allocation Strategy &amp; Objective
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Evaluate feasible leased and spot fleet combinations to identify the highest modeled financial outcome.
            </p>
          </div>
        </div>

        <div className="flex max-w-md items-start gap-2 rounded-[var(--radius-md)] border border-[#94cdb9]/70 bg-[#e3f2ea]/85 px-3 py-1.5 text-[11px]">
          <Target className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#006452]" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[#0b292c]">
              Objective: Maximize contribution
            </p>
            <p className="text-[10px] leading-snug text-[#2a4545]">
              Revenue − incremental trip expenditure (excludes fixed lease, maintenance, taxes &amp; overheads).
              For a fixed-revenue shipment, minimizing incremental cost (<code className="font-mono text-[9.5px]">minimize_incremental_cost</code>) is mathematically equivalent.
            </p>
          </div>
        </div>
      </div>

      {/* Accessible radio selection cards */}
      <div
        role="radiogroup"
        aria-label="Fleet allocation strategy"
        className="grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {STRATEGIES.map((opt) => {
          const isSelected = activeMode === opt.id;
          const Icon = opt.icon;
          const isSpotAccent = opt.accentClass === 'blue';

          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectMode(opt.id)}
              className={cn(
                'v27-interactive-card flex flex-col justify-between gap-2 rounded-[var(--radius-lg)] border p-3.5 text-left transition-all',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006452]',
                isSelected
                  ? isSpotAccent
                    ? 'border-[#2563eb] bg-[#eff6ff]/80 ring-1 ring-[#2563eb]/25'
                    : 'border-[#006452] bg-[#e3f2ea]/75 ring-1 ring-[#006452]/25'
                  : 'border-[var(--border-default)] bg-white/80 hover:bg-[var(--surface-subtle)]',
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-md)] ring-1 ring-inset',
                      isSelected
                        ? isSpotAccent
                          ? 'bg-[#2563eb] text-white ring-[#1d4ed8]'
                          : 'bg-[#006452] text-white ring-[#004e40]'
                        : isSpotAccent
                          ? 'bg-[#eff6ff] text-[#1d4ed8] ring-[#bfdbfe]'
                          : 'bg-[var(--surface-muted)] text-[var(--text-secondary)] ring-black/6',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>

                  {/* Radio visual indicator */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      'mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                      isSelected
                        ? isSpotAccent
                          ? 'border-[#2563eb]'
                          : 'border-[#006452]'
                        : 'border-[var(--border-strong)]',
                    )}
                  >
                    {isSelected ? (
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          isSpotAccent ? 'bg-[#2563eb]' : 'bg-[#006452]',
                        )}
                      />
                    ) : null}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="font-display text-[13px] font-bold text-[#0b292c]">
                    {opt.title}
                  </span>
                  {opt.tag ? (
                    <span className="rounded-full bg-[#0b292c] px-2 py-0.5 text-[9px] font-semibold text-[#9cebc6]">
                      {opt.tag}
                    </span>
                  ) : null}
                </div>

                <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
                  {opt.description}
                </p>

                <ul className="mt-2 space-y-0.5 text-[10px] text-[var(--text-muted)]">
                  {opt.bullets.map((b) => (
                    <li key={b} className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'h-1 w-1 shrink-0 rounded-full',
                          isSpotAccent ? 'bg-[#2563eb]' : 'bg-[#006452]',
                        )}
                      />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className="border-t border-[var(--border-subtle)]/80 pt-1.5 text-[10px] font-medium text-[var(--text-subtle)]">
                {opt.id === 'automatic'
                  ? `Pool: ${eligibleLeasedCount} leased · ${eligibleSpotCount} spot eligible`
                  : opt.id === 'leased_only'
                    ? `Eligible pool: ${eligibleLeasedCount} leased`
                    : opt.id === 'spot_only'
                      ? `Eligible pool: ${eligibleSpotCount} spot`
                      : pinnedVehicleId
                        ? `Pinned vehicle: ${pinnedVehicleId}`
                        : 'Select a vehicle below to pin'}
              </p>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
