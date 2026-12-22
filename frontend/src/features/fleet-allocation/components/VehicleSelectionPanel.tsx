import { useState } from 'react';
import { LayoutGrid, Table2 } from 'lucide-react';
import { cn } from '@/utils';
import type {
  VehicleEligibilityAssessment,
  VehicleSelectionMode,
} from '../types/planning.types';
import { FleetComparisonTable } from './FleetComparisonTable';
import { VehicleCard } from './VehicleCard';

export interface VehicleSelectionPanelProps {
  assessments: readonly VehicleEligibilityAssessment[];
  selectionMode: VehicleSelectionMode;
  pinnedVehicleId: string | null;
  focusedVehicleId: string | null;
  onChangeSelectionMode: (mode: VehicleSelectionMode) => void;
  onTogglePinVehicle: (vehicleId: string) => void;
  onFocusVehicle: (vehicleId: string) => void;
}

const MODE_OPTIONS: ReadonlyArray<{ value: VehicleSelectionMode; label: string }> = [
  { value: 'automatic', label: 'Hybrid (Auto)' },
  { value: 'leased_only', label: 'Leased only' },
  { value: 'spot_only', label: 'Spot only' },
];

export function VehicleSelectionPanel({
  assessments,
  selectionMode,
  pinnedVehicleId,
  focusedVehicleId,
  onChangeSelectionMode,
  onTogglePinVehicle,
  onFocusVehicle,
}: VehicleSelectionPanelProps) {
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  return (
    <div className="space-y-3 text-xs">
      {/* Selection mode buttons */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold text-[var(--text-muted)]">
            Candidate evaluation mode
          </span>
          <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-subtle)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-pressed={viewMode === 'cards'}
              title="Card view"
              className={cn(
                'rounded px-1.5 py-0.5',
                viewMode === 'cards'
                  ? 'bg-[var(--surface-card)] text-[var(--color-teal-700)] shadow-xs'
                  : 'text-[var(--text-muted)]',
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
              title="Comparison table"
              className={cn(
                'rounded px-1.5 py-0.5',
                viewMode === 'table'
                  ? 'bg-[var(--surface-card)] text-[var(--color-teal-700)] shadow-xs'
                  : 'text-[var(--text-muted)]',
              )}
            >
              <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          role="group"
          aria-label="Vehicle selection mode"
          className="grid grid-cols-3 gap-1 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-subtle)] p-0.5"
        >
          {MODE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onChangeSelectionMode(option.value)}
              aria-pressed={selectionMode === option.value}
              className={cn(
                'rounded-[var(--radius-sm)] px-2 py-1.5 text-[11px] font-medium transition-colors',
                selectionMode === option.value
                  ? 'bg-[var(--color-teal-700)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <p className="text-[10px] text-[var(--text-subtle)]">
          {selectionMode === 'automatic'
            ? 'Recommended: evaluate all eligible leased and spot candidates together to maximize modeled contribution.'
            : selectionMode === 'leased_only'
              ? 'Restricted to owner-leased vehicles only.'
              : 'Restricted to spot-market quotations only.'}
          {pinnedVehicleId ? ` · Hard pin: ${pinnedVehicleId}` : ''}
        </p>
      </div>

      {/* Cards or comparison table */}
      {viewMode === 'cards' ? (
        <div className="space-y-2">
          {assessments.map((assessment) => (
            <VehicleCard
              key={assessment.vehicle.id}
              assessment={assessment}
              isFocused={focusedVehicleId === assessment.vehicle.id}
              onFocus={onFocusVehicle}
              onTogglePin={onTogglePinVehicle}
            />
          ))}
        </div>
      ) : (
        <FleetComparisonTable
          assessments={assessments}
          onTogglePin={onTogglePinVehicle}
          onFocusVehicle={onFocusVehicle}
        />
      )}
    </div>
  );
}
