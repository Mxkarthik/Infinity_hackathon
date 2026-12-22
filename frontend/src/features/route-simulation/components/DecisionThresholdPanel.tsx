import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Scale } from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import type { SimulationResponse } from '@/types/optimization.types';
import { formatCurrencyInr } from '@/utils';

export interface DecisionThresholdPanelProps {
  request: PlanningRequest;
  response: SimulationResponse;
}

interface DieselPoint {
  dieselInr: number;
  [strategyKey: string]: number;
}

/**
 * MINDSTONE V24-inspired exact switching-threshold visualization:
 * Computes exact algebraic diesel-price crossover points between leased
 * strategies (fuel-sensitive sloped lines) and all-inclusive spot quotes
 * (horizontal dashed baseline) directly from the active `SimulationResponse`.
 * Never invents thresholds or financial outputs.
 */
export function DecisionThresholdPanel({
  request,
  response,
}: DecisionThresholdPanelProps) {
  const strategies = useMemo(() => {
    return [
      ...(response.recommendedStrategy ? [response.recommendedStrategy] : []),
      ...response.alternatives,
    ].sort((a, b) => a.strategyId.localeCompare(b.strategyId));
  }, [response]);

  const currentDiesel = request.operationalCosts.dieselPriceInrPerLitre ?? 95;
  const currentAllowance = request.constraints.hardConstraints.deliveryAllowanceMinutes;

  const { chartData, dieselCrossovers, spotStrategy, leasedWithFuel } = useMemo(() => {
    const spot = strategies.find((s) => s.costBreakdown.isAllInclusiveSpotQuote) ?? null;

    // Derive exact litres per trip directly from modeled fuel cost & active diesel price
    const leased = strategies
      .filter((s) => !s.costBreakdown.isAllInclusiveSpotQuote && s.costBreakdown.fuelInr !== null)
      .map((s) => {
        const fuel = s.costBreakdown.fuelInr ?? 0;
        const litres = currentDiesel > 0 ? fuel / currentDiesel : 0;
        const nonFuelCost = s.modeledExpenditureInr - fuel;
        return {
          strategy: s,
          litres,
          nonFuelCost,
        };
      });

    const points: DieselPoint[] = [];
    for (let p = 60; p <= 170; p += 10) {
      const row: DieselPoint = { dieselInr: p };
      for (const item of leased) {
        row[item.strategy.strategyId] = Math.round(item.nonFuelCost + item.litres * p);
      }
      if (spot) {
        row[spot.strategyId] = Math.round(spot.modeledExpenditureInr);
      }
      points.push(row);
    }

    const crossovers = spot
      ? leased
          .filter((item) => item.litres > 0)
          .map((item) => {
            const breakEvenDiesel =
              (spot.modeledExpenditureInr - item.nonFuelCost) / item.litres;
            return {
              strategyId: item.strategy.strategyId,
              label: item.strategy.label.split(' — ')[0] ?? item.strategy.strategyId,
              breakEvenDieselInr: Math.round(breakEvenDiesel * 100) / 100,
              litres: Math.round(item.litres * 100) / 100,
            };
          })
      : [];

    return {
      chartData: points,
      dieselCrossovers: crossovers,
      spotStrategy: spot,
      leasedWithFuel: leased,
    };
  }, [strategies, currentDiesel]);

  if (strategies.length < 2) {
    return null;
  }

  const maxDuration = Math.max(
    currentAllowance,
    ...strategies.map((s) => s.travelDurationMinutes),
    60,
  );
  const scaleMax = Math.ceil(maxDuration / 10) * 10 + 10;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/75 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#e3f2ea] text-[#006452]">
            <Scale className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Decision Switching Thresholds
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Exact algebraic sensitivity from active evaluator inputs (no invented forecasts)
            </p>
          </div>
        </div>
        <Badge variant="brand">Explainable what-if</Badge>
      </div>

      <div className="grid grid-cols-1 gap-5 p-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Left: Diesel price break-even crossover chart (V24 sloped vs horizontal line) */}
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              Leased vs. Spot cost by diesel price (₹/L)
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              Active diesel: <strong>₹{currentDiesel}/L</strong>
            </span>
          </div>

          <div className="h-[210px] w-full rounded-[10px] border border-[var(--border-subtle)] bg-[#f7f9f5] p-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d5e0db" />
                <XAxis
                  dataKey="dieselInr"
                  tick={{ fontSize: 10, fill: '#526863' }}
                  tickFormatter={(v) => `₹${v}`}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#526863' }}
                  tickFormatter={(v) => `₹${v}`}
                  width={54}
                />
                <Tooltip
                  formatter={(value) => formatCurrencyInr(Number(value))}
                  labelFormatter={(label) => `Diesel ₹${label}/L`}
                  contentStyle={{
                    backgroundColor: '#fffef9',
                    borderColor: '#d1ddd9',
                    borderRadius: 10,
                    fontSize: 11,
                  }}
                />
                <ReferenceLine
                  x={Math.round(currentDiesel / 10) * 10}
                  stroke="#0b292c"
                  strokeDasharray="4 3"
                  label={{ value: 'Now', position: 'top', fill: '#0b292c', fontSize: 10 }}
                />
                {leasedWithFuel.map((item, idx) => (
                  <Line
                    key={item.strategy.strategyId}
                    type="linear"
                    dataKey={item.strategy.strategyId}
                    name={item.strategy.label.split(' — ')[0] ?? item.strategy.strategyId}
                    stroke={idx === 0 ? '#006452' : '#0d8874'}
                    strokeWidth={idx === 0 ? 2.6 : 2}
                    dot={false}
                  />
                ))}
                {spotStrategy && (
                  <Line
                    type="linear"
                    dataKey={spotStrategy.strategyId}
                    name={spotStrategy.label.split(' — ')[0] ?? spotStrategy.strategyId}
                    stroke="#f66532"
                    strokeWidth={2.2}
                    strokeDasharray="6 4"
                    dot={false}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {dieselCrossovers.length > 0 && spotStrategy && (
            <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
              {dieselCrossovers.map((c) => (
                <span
                  key={c.strategyId}
                  className="rounded-full border border-[var(--border-default)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--text-secondary)]"
                >
                  <strong>{c.label}</strong> ties{' '}
                  <strong>{spotStrategy.vehicleId}</strong> at{' '}
                  <strong className="text-[#006452]">₹{c.breakEvenDieselInr}/L</strong>{' '}
                  <span className="text-[var(--text-subtle)]">({c.litres} L)</span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Right: V24 deadline strip showing travel durations vs active delivery allowance */}
        <div className="flex flex-col justify-between gap-3">
          <div>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Duration vs. delivery deadline
              </span>
              <span className="rounded bg-[#fff0e5] px-2 py-0.5 font-semibold text-[#b73716] text-[10px]">
                Allowance: {currentAllowance} min
              </span>
            </div>

            <div className="space-y-2.5 rounded-[10px] border border-[var(--border-subtle)] bg-[#f7f9f5] p-3">
              {strategies.map((s) => {
                const meets = s.travelDurationMinutes <= currentAllowance;
                const barPct = Math.min(100, (s.travelDurationMinutes / scaleMax) * 100);
                const linePct = Math.min(100, (currentAllowance / scaleMax) * 100);
                const isRec = response.recommendedStrategy?.strategyId === s.strategyId;
                return (
                  <div key={s.strategyId} className="space-y-1 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {s.label.split(' — ')[0] ?? s.strategyId}
                        {isRec ? (
                          <span className="ml-1.5 rounded bg-[#9cebc6] px-1.5 py-0.5 text-[9px] font-bold text-[#0a2428]">
                            Selected
                          </span>
                        ) : null}
                      </span>
                      <span
                        className={
                          meets
                            ? 'font-semibold text-[#006452]'
                            : 'font-semibold text-[#b73716]'
                        }
                      >
                        {s.travelDurationMinutes} min ·{' '}
                        {meets ? 'On time' : `+${s.travelDurationMinutes - currentAllowance}m late`}
                      </span>
                    </div>

                    <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-[#e2e9e2]">
                      <div
                        className={
                          meets
                            ? isRec
                              ? 'h-full rounded-full bg-[#006452]'
                              : 'h-full rounded-full bg-[#64827b]'
                            : 'h-full rounded-full bg-[#f66532]'
                        }
                        style={{ width: `${barPct}%` }}
                      />
                      <span
                        aria-hidden="true"
                        className="absolute top-0 bottom-0 w-0.5 bg-[#0b292c]"
                        style={{ left: `${linePct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <p className="pt-1 text-[10px] text-[var(--text-muted)]">
                Vertical line marks the active <strong>{currentAllowance}-minute</strong>{' '}
                deadline. Signal coral bars miss the deadline and become infeasible.
              </p>
            </div>
          </div>

          <p className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] leading-snug text-[var(--text-secondary)]">
            Adjust the <strong>delivery allowance</strong> or <strong>diesel price</strong> in the What-If Controls below to see the deadline line shift and compare feasible strategies dynamically.
          </p>
        </div>
      </div>
    </Card>
  );
}
