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
import { Card } from '@/components/ui';
import type { SimulatedStrategy } from '@/types/optimization.types';
import { formatCurrencyInr } from '@/utils';

export interface ContributionSummaryProps {
  strategy: SimulatedStrategy;
}

export function ContributionSummary({ strategy }: ContributionSummaryProps) {
  const chartData = [
    { name: 'Revenue', amount: strategy.freightRevenueInr, color: '#059669' },
    { name: 'Expenditure', amount: strategy.modeledExpenditureInr, color: '#ea580c' },
    {
      name: 'Contribution',
      amount: Math.max(0, strategy.estimatedContributionInr),
      color: '#0f6b6b',
    },
  ];

  return (
    <Card className="flex h-full flex-col p-4">
      <div className="mb-3">
        <h3 className="text-xs font-semibold text-[var(--text-primary)]">
          Revenue vs. modeled expenditure
        </h3>
        <p className="text-[11px] text-[var(--text-muted)]">
          Estimated trip contribution (not final accounting profit)
        </p>
      </div>

      <div className="h-44 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
            <YAxis
              tick={{ fontSize: 10, fill: '#64748b' }}
              tickFormatter={(v: number) => `₹${v}`}
            />
            <Tooltip
              formatter={(value: unknown) => [
                formatCurrencyInr(typeof value === 'number' ? value : 0),
                'Amount',
              ]}
              contentStyle={{ fontSize: 11, borderRadius: 8 }}
            />
            <Bar dataKey="amount" radius={[4, 4, 0, 0]} maxBarSize={48}>
              {chartData.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2 text-[11px]">
        <div>
          <dt className="text-[10px] text-[var(--text-muted)]">Margin</dt>
          <dd className="font-semibold text-[var(--text-primary)]">
            {strategy.contributionMarginPercent.toFixed(2)}%
          </dd>
        </div>
        <div>
          <dt className="text-[10px] text-[var(--text-muted)]">Cost / tonne</dt>
          <dd className="font-semibold text-[var(--text-primary)]">
            {formatCurrencyInr(strategy.costPerTonneInr)}
          </dd>
        </div>
        <div>
          <dt className="text-[10px] text-[var(--text-muted)]">Time slack</dt>
          <dd
            className={
              strategy.deliveryTimeSlackMinutes < 0
                ? 'font-semibold text-red-600'
                : 'font-semibold text-[var(--color-emerald-700)]'
            }
          >
            {strategy.deliveryTimeSlackMinutes} min
          </dd>
        </div>
      </dl>
    </Card>
  );
}
