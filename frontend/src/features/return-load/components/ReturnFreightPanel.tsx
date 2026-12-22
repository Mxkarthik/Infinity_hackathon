import { useState } from 'react';
import { PackageSearch, SlidersHorizontal } from 'lucide-react';
import { Badge, Button, Card, EmptyState } from '@/components/ui';
import type { ReturnLoadFiltersState } from '@/stores/returnJourney.store';
import type { ReturnCompatibilityResult } from '@/types/returnJourney.types';
import { ReturnFreightCard } from './ReturnFreightCard';
import { ReturnLoadFilters } from './ReturnLoadFilters';

export interface ReturnFreightPanelProps {
  results: readonly ReturnCompatibilityResult[];
  totalCount: number;
  selectedFreightId: string | null;
  filters: ReturnLoadFiltersState;
  destinations: readonly string[];
  cargoCategories: readonly string[];
  onSelect: (freightId: string) => void;
  onEvaluate: (freightId: string) => void;
  onEvaluateEmptyReturn: () => void;
  onUpdateFilters: (partial: Partial<ReturnLoadFiltersState>) => void;
  onResetFilters: () => void;
}

export function ReturnFreightPanel({
  results,
  totalCount,
  selectedFreightId,
  filters,
  destinations,
  cargoCategories,
  onSelect,
  onEvaluate,
  onEvaluateEmptyReturn,
  onUpdateFilters,
  onResetFilters,
}: ReturnFreightPanelProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-xs font-semibold text-[var(--text-primary)]">
              Return freight opportunities
            </h2>
            <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
              {results.length}/{totalCount}
            </Badge>
          </div>
          <p className="text-[10px] text-[var(--text-muted)]">
            Near Visakhapatnam · Unbooked listings
          </p>
        </div>
        <Button
          variant={filtersOpen ? 'secondary' : 'outline'}
          size="sm"
          className="h-6 px-2 text-[10px]"
          onClick={() => setFiltersOpen((o) => !o)}
        >
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          Filter
        </Button>
      </div>

      {filtersOpen ? (
        <div className="border-b border-[var(--border-subtle)] p-2.5">
          <ReturnLoadFilters
            filters={filters}
            destinations={destinations}
            cargoCategories={cargoCategories}
            onChange={onUpdateFilters}
            onReset={onResetFilters}
          />
        </div>
      ) : null}

      <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
        {results.length === 0 ? (
          <EmptyState
            icon={PackageSearch}
            title="No matching return freight"
            description="Adjust filters or evaluate the empty-return baseline scenario below."
          />
        ) : (
          results.map((result) => (
            <ReturnFreightCard
              key={result.freight.id}
              result={result}
              isSelected={selectedFreightId === result.freight.id}
              onSelect={onSelect}
              onEvaluate={onEvaluate}
            />
          ))
        )}
      </div>

      <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
        <Button
          variant="outline"
          size="sm"
          className="w-full text-[11px]"
          onClick={onEvaluateEmptyReturn}
        >
          Evaluate Empty Return Only (no return load)
        </Button>
      </div>
    </Card>
  );
}
