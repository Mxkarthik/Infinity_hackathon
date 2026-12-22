import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitMerge,
  Info,
  RotateCcw,
  Scale,
  Server,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import {
  evaluateSingleShipmentModeComparison,
  evaluateTwoLaneHybridAllocation,
} from '@/services/mocks/optimization.mock';
import { MULTI_LANE_ALLOCATION_FIXTURE } from '@/services/mocks/routeCandidates.mock';
import { cn, formatCurrencyInr, formatWeightTonnes } from '@/utils';
import { buildPlanningRequest, validatePlanningInputs } from '../schemas/planningValidation';
import type {
  OperationalCostInput,
  PlanningConstraints,
  ShipmentInput,
  VehicleEligibilityAssessment,
} from '../types/planning.types';

export interface HybridAllocationWorkspaceProps {
  shipment: ShipmentInput;
  forecastLaneDemandKg: number;
  assessments: readonly VehicleEligibilityAssessment[];
  operationalCosts: OperationalCostInput;
  constraints: PlanningConstraints;
  dataSourceLabel: string;
  hasActiveSimulation: boolean;
}

/**
 * Dual-scope contribution intelligence workspace:
 * 1) Live single-shipment strategy comparison (Leased-only vs Spot-only vs Hybrid)
 *    powered by `evaluateSimulationMock` — zero fake results, never shows ₹0 for
 *    infeasible or unsupported lanes.
 * 2) Controlled two-lane multi-shipment fixture demonstrating exact hybrid
 *    allocation (`evaluateTwoLaneHybridAllocation`) with editable Lane B spot quote.
 *    Clearly labels arbitrary multi-shipment global solving as pending Phase 07.
 */
export function HybridAllocationWorkspace({
  shipment,
  forecastLaneDemandKg,
  assessments,
  operationalCosts,
  constraints,
  dataSourceLabel,
  hasActiveSimulation,
}: HybridAllocationWorkspaceProps) {
  const [laneBSpotQuote, setLaneBSpotQuote] = useState<number>(
    MULTI_LANE_ALLOCATION_FIXTURE.spotQuoteRouteBInr,
  );
  const [expandedLaneId, setExpandedLaneId] = useState<string | null>(null);

  // Live single-shipment strategy comparison using the existing deterministic evaluator
  const singleComparison = useMemo(() => {
    const validation = validatePlanningInputs(
      shipment,
      forecastLaneDemandKg,
      operationalCosts,
      constraints,
      assessments,
    );
    const request = buildPlanningRequest({
      dataMode: 'mock',
      dataSourceLabel,
      shipment,
      forecastLaneDemandKg,
      demandDisclaimer: 'Synthetic controlled demonstration.',
      assessments,
      operationalCosts,
      constraints,
      source: 'manual',
    });
    return {
      validationReady: validation.isValid,
      result: evaluateSingleShipmentModeComparison(request),
    };
  }, [
    shipment,
    forecastLaneDemandKg,
    assessments,
    operationalCosts,
    constraints,
    dataSourceLabel,
  ]);

  // Controlled two-lane hybrid contribution solver (never hardcoded in JSX)
  const twoLane = useMemo(
    () =>
      evaluateTwoLaneHybridAllocation({
        spotQuoteRouteBInr: Number.isFinite(laneBSpotQuote) && laneBSpotQuote >= 0
          ? laneBSpotQuote
          : MULTI_LANE_ALLOCATION_FIXTURE.spotQuoteRouteBInr,
      }),
    [laneBSpotQuote],
  );

  const recTwoLane = twoLane.recommendedStrategy;
  const leasedPct = Math.round(
    (recTwoLane.leasedTrucksAllocated /
      Math.max(1, recTwoLane.leasedTrucksAllocated + recTwoLane.spotTrucksAllocated)) *
      100,
  );
  const spotPct = 100 - leasedPct;

  return (
    <div className="space-y-3.5">
      {/* 1. Active Single-Shipment Strategy Comparison */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/75 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#e3f2ea] text-[#006452] ring-1 ring-inset ring-[#94cdb9]/60">
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Strategy Financial Comparison — Active Shipment ({shipment.shipmentId})
              </h3>
              <p className="text-[10px] text-[var(--text-muted)]">
                Single-shipment evaluation comparing Leased-only, Spot-only, and Hybrid (automatic) modes
              </p>
            </div>
          </div>
          <Badge variant={hasActiveSimulation ? 'positive' : 'warning'}>
            {hasActiveSimulation ? 'Evaluator active' : 'Live preview (not submitted)'}
          </Badge>
        </div>

        {!singleComparison.result.supported ? (
          <div className="flex items-start gap-2.5 px-4 py-4 text-xs text-[var(--color-amber-800)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Controlled fixture unavailable for {shipment.origin} → {shipment.destination}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {singleComparison.result.message} No fabricated expenditure or contribution values are shown.
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-[11px]">
              <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/55 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-4 py-2">Strategy</th>
                  <th className="px-2.5 py-2">Revenue</th>
                  <th className="px-2.5 py-2">Modeled Exp.</th>
                  <th className="px-2.5 py-2">Contribution</th>
                  <th className="px-2.5 py-2">Margin</th>
                  <th className="px-2.5 py-2">Cargo Served</th>
                  <th className="px-2.5 py-2">Utilization</th>
                  <th className="px-4 py-2 text-right">Constraint Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {singleComparison.result.rows.map((row) => (
                  <tr
                    key={row.mode}
                    className={cn(row.isRecommended && 'bg-[#e3f2ea]/55')}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#0b292c]">{row.label}</span>
                        {row.isRecommended ? (
                          <Badge variant="positive" className="px-1.5 py-0 text-[9.5px]">
                            Highest contribution
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        {row.strategyLabel && row.vehicleId
                          ? `${row.strategyLabel} · ${row.vehicleId} (${row.ownershipType})`
                          : row.reason ?? 'Infeasible under active constraints'}
                      </p>
                    </td>
                    <td className="px-2.5 py-2.5 font-medium">
                      {formatCurrencyInr(row.freightRevenueInr)}
                    </td>
                    <td className="px-2.5 py-2.5 font-semibold text-[#0b292c]">
                      {row.modeledExpenditureInr !== null
                        ? formatCurrencyInr(row.modeledExpenditureInr)
                        : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 font-bold text-[#006452]">
                      {row.estimatedContributionInr !== null
                        ? formatCurrencyInr(row.estimatedContributionInr)
                        : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 text-[var(--text-secondary)]">
                      {row.contributionMarginPercent !== null
                        ? `${row.contributionMarginPercent.toFixed(2)}%`
                        : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 text-[var(--text-secondary)]">
                      {row.cargoServedKg !== null ? formatWeightTonnes(row.cargoServedKg) : '—'}
                    </td>
                    <td className="px-2.5 py-2.5 text-[var(--text-secondary)]">
                      {row.utilizationPercent !== null ? `${row.utilizationPercent}%` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {row.status === 'feasible' ? (
                        <Badge variant="positive" className="text-[10px]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Feasible
                        </Badge>
                      ) : (
                        <Badge
                          variant="neutral"
                          className="border-red-200 bg-red-50 text-[10px] text-red-700"
                        >
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Infeasible
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 px-4 py-2 text-[10px] text-[var(--text-muted)]">
          Cost integrity: Fixed lease costs, depreciation, insurance, and taxes are tracked separately. Spot quotes marked all-inclusive do not add fuel, driver, or toll costs again. Unknown maintenance remains explicitly excluded (never ₹0).
        </p>
      </Card>

      {/* 2. Two-Lane Multi-Shipment Hybrid Allocation Fixture */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/75 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#0b292c] text-[#9cebc6]">
              <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Multi-Shipment Hybrid Allocation Studio (2-Lane Fixture)
              </h3>
              <p className="text-[10px] text-[var(--text-muted)]">
                Synthetic 2-lane optimization (1 leased truck, 2 mandatory 10 t lanes, eligible spot quotes)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="warning">Synthetic demo · Phase 07 solver pending</Badge>
          </div>
        </div>

        <div className="space-y-4 p-4">
          {/* Interactive Lane B Spot Quote sensitivity control */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-subtle)]/80 px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-[#0b292c]">
                Test adaptive reallocation: Lane B spot quote (INR)
              </p>
              <p className="text-[10px] text-[var(--text-muted)]">
                Lane A: ₹20,000 rev (₹8,000 leased / ₹12,000 spot) · Lane B: ₹25,000 rev (₹10,000 leased / ₹{laneBSpotQuote.toLocaleString('en-IN')} spot)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={0}
                step={500}
                aria-label="Lane B spot quote in INR"
                value={laneBSpotQuote}
                onChange={(e) => setLaneBSpotQuote(Number(e.target.value) || 0)}
                className="h-8 w-28 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-white px-2 text-xs font-semibold text-[#0b292c] focus:border-[#006452] focus:outline-none"
              />
              <Button
                variant={laneBSpotQuote === 13_000 ? 'primary' : 'outline'}
                size="sm"
                onClick={() => setLaneBSpotQuote(13_000)}
                className="h-8 text-[11px]"
              >
                Test ₹13,000
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setLaneBSpotQuote(MULTI_LANE_ALLOCATION_FIXTURE.spotQuoteRouteBInr)}
                className="h-8 text-[11px]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset ₹18,000
              </Button>
            </div>
          </div>

          {/* Allocation KPI Summary Row */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-white/85 px-3 py-2">
              <p className="text-[10px] text-[var(--text-muted)]">Leased trucks</p>
              <p className="font-display text-lg font-bold text-[#006452]">
                {recTwoLane.leasedTrucksAllocated}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-white/85 px-3 py-2">
              <p className="text-[10px] text-[var(--text-muted)]">Spot trucks</p>
              <p className="font-display text-lg font-bold text-[#1d4ed8]">
                {recTwoLane.spotTrucksAllocated}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-white/85 px-3 py-2">
              <p className="text-[10px] text-[var(--text-muted)]">Cargo assigned</p>
              <p className="font-display text-lg font-bold text-[#0b292c]">
                {formatWeightTonnes(recTwoLane.cargoServedKg)}
              </p>
              <p className="text-[9.5px] text-[var(--text-subtle)]">
                {formatWeightTonnes(recTwoLane.unassignedCargoKg)} unassigned
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-white/85 px-3 py-2">
              <p className="text-[10px] text-[var(--text-muted)]">Fleet utilization</p>
              <p className="font-display text-lg font-bold text-[#0b292c]">
                {recTwoLane.fleetUtilizationPercent !== null
                  ? `${recTwoLane.fleetUtilizationPercent}%`
                  : '—'}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-white/85 px-3 py-2">
              <p className="text-[10px] text-[var(--text-muted)]">Total expenditure</p>
              <p className="font-display text-lg font-bold text-[#0b292c]">
                {recTwoLane.totalExpenditureInr !== null
                  ? formatCurrencyInr(recTwoLane.totalExpenditureInr)
                  : '—'}
              </p>
              <p className="text-[9.5px] text-[var(--text-subtle)]">
                Rev {formatCurrencyInr(recTwoLane.totalRevenueInr)}
              </p>
            </div>
            <div className="rounded-[var(--radius-md)] border border-[#94cdb9] bg-[#e3f2ea]/85 px-3 py-2">
              <p className="text-[10px] text-[#065142]">Total contribution</p>
              <p className="font-display text-lg font-bold text-[#006452]">
                {recTwoLane.totalContributionInr !== null
                  ? formatCurrencyInr(recTwoLane.totalContributionInr)
                  : '—'}
              </p>
              <p className="text-[9.5px] text-[#065142]">
                {recTwoLane.contributionMarginPercent !== null
                  ? `${recTwoLane.contributionMarginPercent.toFixed(2)}% margin`
                  : '—'}
              </p>
            </div>
          </div>

          {/* Stacked Horizontal Allocation Bar — strictly vehicle count metric */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#0b292c]">
                Allocated vehicle count ({recTwoLane.leasedTrucksAllocated + recTwoLane.spotTrucksAllocated} trucks serving 2 shipments)
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">
                Metric: vehicle count (not cargo weight) ·{' '}
                {twoLane.contributionGainVsAlternativeInr > 0
                  ? `+${formatCurrencyInr(twoLane.contributionGainVsAlternativeInr)} contribution vs opposite hybrid`
                  : 'Tied with opposite hybrid'}
              </span>
            </div>
            <div
              role="img"
              aria-label={`Allocated vehicle count: ${recTwoLane.leasedTrucksAllocated} leased (${leasedPct}%), ${recTwoLane.spotTrucksAllocated} spot (${spotPct}%)`}
              className="flex h-4 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
            >
              <div
                className="flex items-center justify-center bg-[#006452] text-[9px] font-bold text-white transition-[width] duration-300"
                style={{ width: `${leasedPct}%` }}
              >
                {recTwoLane.leasedTrucksAllocated > 0 ? `${recTwoLane.leasedTrucksAllocated} Leased` : ''}
              </div>
              <div
                className="flex items-center justify-center bg-[#2563eb] text-[9px] font-bold text-white transition-[width] duration-300"
                style={{ width: `${spotPct}%` }}
              >
                {recTwoLane.spotTrucksAllocated > 0 ? `${recTwoLane.spotTrucksAllocated} Spot` : ''}
              </div>
            </div>
          </div>

          {/* Shipment-to-Vehicle Allocation Matrix (for the recommended 2-lane solution) */}
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-default)]">
            <table className="w-full min-w-[740px] border-collapse text-left text-[11px]">
              <thead className="border-b border-[var(--border-default)] bg-[var(--surface-subtle)] text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-3.5 py-2">Shipment ID</th>
                  <th className="px-2.5 py-2">Lane</th>
                  <th className="px-2.5 py-2">Cargo</th>
                  <th className="px-2.5 py-2">Assigned Vehicle</th>
                  <th className="px-2.5 py-2">Class</th>
                  <th className="px-2.5 py-2 text-right">Revenue</th>
                  <th className="px-2.5 py-2 text-right">Expenditure</th>
                  <th className="px-2.5 py-2 text-right">Contribution</th>
                  <th className="px-3.5 py-2 text-right">Constraint</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] bg-white/90">
                {recTwoLane.laneAssignments.map((lane) => {
                  const isOpen = expandedLaneId === lane.shipmentId;
                  return (
                    <tr
                      key={lane.shipmentId}
                      onClick={() =>
                        setExpandedLaneId(isOpen ? null : lane.shipmentId)
                      }
                      className="cursor-pointer transition-colors hover:bg-[var(--surface-subtle)]/75"
                    >
                      <td className="px-3.5 py-2.5 font-mono font-bold text-[#0b292c]">
                        {lane.shipmentId}
                      </td>
                      <td className="px-2.5 py-2.5">
                        <p className="font-medium text-[#0b292c]">{lane.laneLabel}</p>
                        {isOpen ? (
                          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                            {lane.reasoning}
                          </p>
                        ) : (
                          <p className="mt-0.5 text-[9.5px] text-[var(--text-subtle)]">
                            Click row for reasoning
                          </p>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5">{formatWeightTonnes(lane.cargoKg)}</td>
                      <td className="px-2.5 py-2.5 font-medium">{lane.assignedVehicleLabel}</td>
                      <td className="px-2.5 py-2.5">
                        {lane.vehicleClassification === 'spot' ? (
                          <span className="inline-flex rounded-full border border-[#bfdbfe] bg-[#eff6ff] px-2 py-0.5 text-[10px] font-semibold text-[#1d4ed8]">
                            Spot
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full border border-[var(--color-teal-100)] bg-[var(--color-teal-50)] px-2 py-0.5 text-[10px] font-semibold text-[#006452]">
                            Leased
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-right">{formatCurrencyInr(lane.freightRevenueInr)}</td>
                      <td className="px-2.5 py-2.5 text-right font-semibold">{formatCurrencyInr(lane.modeledExpenditureInr)}</td>
                      <td className="px-2.5 py-2.5 text-right font-bold text-[#006452]">
                        {formatCurrencyInr(lane.modeledContributionInr)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <Badge variant="positive" className="text-[9.5px]">
                          Satisfied
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 4-Strategy Financial Comparison (including infeasible Leased-only) */}
          <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-default)]">
            <table className="w-full min-w-[680px] border-collapse text-left text-[11px]">
              <thead className="border-b border-[var(--border-default)] bg-[var(--surface-subtle)] text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="px-3.5 py-2">Evaluated 2-Lane Strategy</th>
                  <th className="px-2.5 py-2 text-right">Revenue</th>
                  <th className="px-2.5 py-2 text-right">Expenditure</th>
                  <th className="px-2.5 py-2 text-right">Contribution</th>
                  <th className="px-2.5 py-2 text-right">Margin</th>
                  <th className="px-3.5 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] bg-white/90">
                {twoLane.strategies.map((s) => (
                  <tr
                    key={s.strategyId}
                    className={cn(
                      s.isRecommended && 'bg-[#e3f2ea]/55',
                      !s.feasible && 'bg-red-50/35',
                    )}
                  >
                    <td className="px-3.5 py-2">
                      <span className="font-semibold text-[#0b292c]">{s.label}</span>
                      {!s.feasible && s.infeasibilityReason ? (
                        <p className="mt-0.5 text-[10px] text-red-700">{s.infeasibilityReason}</p>
                      ) : null}
                    </td>
                    <td className="px-2.5 py-2 text-right">{formatCurrencyInr(s.totalRevenueInr)}</td>
                    <td className="px-2.5 py-2 text-right font-semibold">
                      {s.totalExpenditureInr !== null ? formatCurrencyInr(s.totalExpenditureInr) : '—'}
                    </td>
                    <td className="px-2.5 py-2 text-right font-bold text-[#006452]">
                      {s.totalContributionInr !== null ? formatCurrencyInr(s.totalContributionInr) : '—'}
                    </td>
                    <td className="px-2.5 py-2 text-right">
                      {s.contributionMarginPercent !== null
                        ? `${s.contributionMarginPercent.toFixed(2)}%`
                        : '—'}
                    </td>
                    <td className="px-3.5 py-2 text-right">
                      {s.isRecommended ? (
                        <Badge variant="positive" className="text-[9.5px]">Recommended</Badge>
                      ) : s.feasible ? (
                        <Badge variant="neutral" className="text-[9.5px]">Feasible</Badge>
                      ) : (
                        <Badge
                          variant="neutral"
                          className="border-red-200 bg-red-50 text-[9.5px] text-red-700"
                        >
                          Infeasible
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Honest Scope & Phase 07 Solver Contract Note */}
          <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-amber-200)] bg-[var(--color-amber-100)]/60 px-3 py-2 text-[10.5px] text-[var(--color-amber-800)]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5 leading-snug">
              <p>
                <strong>{twoLane.disclaimer}</strong> Return-load evaluation currently runs sequentially after outbound simulation; joint outbound + return optimization is not yet modeled.
              </p>
              <p className="inline-flex items-center gap-1">
                <Server className="h-3 w-3 shrink-0" aria-hidden="true" />
                Arbitrary multi-shipment global optimization across user-created lanes requires the Phase 07 backend MILP/solver endpoint.
              </p>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
