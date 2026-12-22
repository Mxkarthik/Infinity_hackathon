import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card } from '@/components/ui';
import type { RoundTripFinancialSummary } from '@/types/returnJourney.types';
import { formatCurrencyInr, PLACEHOLDER_VALUE } from '@/utils';

export interface ReturnScenarioComparisonProps {
  summary: RoundTripFinancialSummary;
  previousSummary?: RoundTripFinancialSummary | null;
}

export function ReturnScenarioComparison({
  summary,
  previousSummary = null,
}: ReturnScenarioComparisonProps) {
  const showExpected = summary.expectedRoundTripContributionInr !== null;

  const contribChartData = [
    {
      name: 'Loaded return',
      value: summary.loadedRoundTripContributionInr,
      color: '#059669',
    },
    ...(showExpected
      ? [
          {
            name: 'Expected value',
            value: summary.expectedRoundTripContributionInr ?? 0,
            color: '#0f6b6b',
          },
        ]
      : []),
    {
      name: 'Empty return',
      value: summary.emptyRoundTripContributionInr,
      color: '#ea580c',
    },
  ];

  const revCostChartData = [
    {
      name: 'Loaded',
      Revenue: summary.outboundRevenueInr + summary.returnRevenueIfSecuredInr,
      Expenditure: summary.totalRoundTripExpenditureLoadedInr,
    },
    {
      name: 'Empty',
      Revenue: summary.outboundRevenueInr,
      Expenditure: summary.totalRoundTripExpenditureEmptyInr,
    },
    ...(showExpected
      ? [
          {
            name: 'Expected',
            Revenue: summary.expectedTotalRevenueInr ?? 0,
            Expenditure: summary.totalRoundTripExpenditureExpectedInr ?? 0,
          },
        ]
      : []),
  ];

  const tableRows = [
    {
      metric: 'Outbound revenue',
      loaded: formatCurrencyInr(summary.outboundRevenueInr),
      empty: formatCurrencyInr(summary.outboundRevenueInr),
      expected: showExpected ? formatCurrencyInr(summary.outboundRevenueInr) : PLACEHOLDER_VALUE,
    },
    {
      metric: 'Return revenue',
      loaded: formatCurrencyInr(summary.returnRevenueIfSecuredInr),
      empty: formatCurrencyInr(0),
      expected:
        summary.expectedReturnRevenueInr !== null
          ? formatCurrencyInr(summary.expectedReturnRevenueInr)
          : PLACEHOLDER_VALUE,
    },
    {
      metric: 'Total revenue',
      loaded: formatCurrencyInr(
        summary.outboundRevenueInr + summary.returnRevenueIfSecuredInr,
      ),
      empty: formatCurrencyInr(summary.outboundRevenueInr),
      expected:
        summary.expectedTotalRevenueInr !== null
          ? formatCurrencyInr(summary.expectedTotalRevenueInr)
          : PLACEHOLDER_VALUE,
    },
    {
      metric: 'Outbound expenditure',
      loaded: formatCurrencyInr(summary.outboundExpenditureInr),
      empty: formatCurrencyInr(summary.outboundExpenditureInr),
      expected: showExpected
        ? formatCurrencyInr(summary.outboundExpenditureInr)
        : PLACEHOLDER_VALUE,
    },
    {
      metric: 'Return expenditure',
      loaded: formatCurrencyInr(summary.loadedReturnCost.totalReturnExpenditureInr),
      empty: formatCurrencyInr(summary.emptyReturnCost.totalReturnExpenditureInr),
      expected: showExpected
        ? formatCurrencyInr(summary.loadedReturnCost.totalReturnExpenditureInr)
        : PLACEHOLDER_VALUE,
    },
    {
      metric: 'Round-trip expenditure',
      loaded: formatCurrencyInr(summary.totalRoundTripExpenditureLoadedInr),
      empty: formatCurrencyInr(summary.totalRoundTripExpenditureEmptyInr),
      expected:
        summary.totalRoundTripExpenditureExpectedInr !== null
          ? formatCurrencyInr(summary.totalRoundTripExpenditureExpectedInr)
          : PLACEHOLDER_VALUE,
    },
    {
      metric: 'Estimated contribution',
      loaded: formatCurrencyInr(summary.loadedRoundTripContributionInr),
      empty: formatCurrencyInr(summary.emptyRoundTripContributionInr),
      expected:
        summary.expectedRoundTripContributionInr !== null
          ? formatCurrencyInr(summary.expectedRoundTripContributionInr)
          : PLACEHOLDER_VALUE,
    },
  ] as const;

  const hasRevisionDelta =
    previousSummary &&
    previousSummary.outboundSimulationId !== summary.outboundSimulationId &&
    previousSummary.expectedRoundTripContributionInr !== null &&
    summary.expectedRoundTripContributionInr !== null;

  return (
    <div className="space-y-3.5">
      {/* Previous vs Revised round-trip comparison when outbound simulation changes */}
      {hasRevisionDelta && previousSummary ? (
        <Card className="border-[var(--color-teal-100)] bg-[var(--color-teal-50)]/60 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[var(--color-teal-800)]">
              Outbound simulation updated ({previousSummary.outboundStrategyId} →{' '}
              {summary.outboundStrategyId})
            </span>
            <Badge variant="brand">Return leg revalidated</Badge>
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
            <div>
              <span className="text-[var(--text-muted)]">Round-trip expenditure: </span>
              <strong>
                {formatCurrencyInr(previousSummary.totalRoundTripExpenditureLoadedInr)} →{' '}
                {formatCurrencyInr(summary.totalRoundTripExpenditureLoadedInr)}
              </strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Expected contribution: </span>
              <strong>
                {formatCurrencyInr(previousSummary.expectedRoundTripContributionInr)} →{' '}
                {formatCurrencyInr(summary.expectedRoundTripContributionInr)}
              </strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">Delta: </span>
              <strong className="text-[var(--color-orange-700)]">
                {formatCurrencyInr(
                  (summary.expectedRoundTripContributionInr ?? 0) -
                    (previousSummary.expectedRoundTripContributionInr ?? 0),
                )}
              </strong>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Scenario Comparison Table */}
      <Card className="overflow-hidden text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
          <div>
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Loaded vs. empty vs. expected round-trip analysis
            </h3>
            <p className="text-[10px] text-[var(--text-muted)]">
              Return fuel ₹{summary.loadedReturnCost.fuelInr ?? '—'} · Driver ₹
              {summary.loadedReturnCost.driverInr ?? '—'} · Base return op. ₹
              {summary.loadedReturnCost.baseReturnOperationalInr}
            </p>
          </div>
          <Badge variant="warning">Expected ≠ guaranteed profit</Badge>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-[var(--border-default)] bg-[var(--surface-subtle)] text-[10px] font-semibold text-[var(--text-muted)] uppercase">
                <th className="px-4 py-2">Metric</th>
                <th className="px-4 py-2 text-right">Loaded return</th>
                <th className="px-4 py-2 text-right">Empty return</th>
                <th className="px-4 py-2 text-right">Expected value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {tableRows.map((row) => {
                const isTotal = row.metric === 'Estimated contribution';
                return (
                  <tr
                    key={row.metric}
                    className={isTotal ? 'bg-[var(--surface-subtle)] font-bold' : undefined}
                  >
                    <td className="px-4 py-2 text-[var(--text-secondary)]">
                      {row.metric}
                    </td>
                    <td className="px-4 py-2 text-right text-[var(--color-emerald-700)]">
                      {row.loaded}
                    </td>
                    <td className="px-4 py-2 text-right text-[var(--color-orange-700)]">
                      {row.empty}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold text-[var(--color-teal-700)]">
                      {row.expected}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <ul className="space-y-0.5 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2 text-[10px] text-[var(--text-muted)]">
          {summary.disclosures.map((d) => (
            <li key={d}>• {d}</li>
          ))}
        </ul>
      </Card>

      {/* Two compact Recharts visualizations */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <Card className="p-4">
          <h4 className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
            Horizontal contribution comparison
          </h4>
          <div className="h-44 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={contribChartData}
                layout="vertical"
                margin={{ left: 16, right: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  tickFormatter={(v: number) => `₹${v}`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={90}
                  tick={{ fontSize: 11, fill: '#334155' }}
                />
                <Tooltip
                  formatter={(v: unknown) => [
                    formatCurrencyInr(typeof v === 'number' ? v : 0),
                    'Contribution',
                  ]}
                  contentStyle={{ fontSize: 11, borderRadius: 8 }}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={26}>
                  {contribChartData.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-4">
          <h4 className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
            Revenue vs. round-trip expenditure
          </h4>
          <div className="h-44 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revCostChartData} margin={{ left: 0, right: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  tickFormatter={(v: number) => `₹${v}`}
                />
                <Tooltip
                  formatter={(v: unknown) =>
                    formatCurrencyInr(typeof v === 'number' ? v : 0)
                  }
                  contentStyle={{ fontSize: 11, borderRadius: 8 }}
                />
                <Bar dataKey="Revenue" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Expenditure" fill="#ea580c" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
