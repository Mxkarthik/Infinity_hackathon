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

export interface CostBreakdownChartProps {
  strategy: SimulatedStrategy;
}

export function CostBreakdownChart({ strategy }: CostBreakdownChartProps) {
  const { costBreakdown } = strategy;

  const data = costBreakdown.isAllInclusiveSpotQuote
    ? [
        {
          name: 'Spot quote',
          value: costBreakdown.spotQuotationInr ?? 0,
          color: '#2563eb',
        },
      ]
    : [
        { name: 'Fuel', value: costBreakdown.fuelInr ?? 0, color: '#0f6b6b' },
        { name: 'Driver', value: costBreakdown.driverInr ?? 0, color: '#14948f' },
        { name: 'Handling', value: costBreakdown.handlingInr ?? 0, color: '#334155' },
        { name: 'Toll', value: costBreakdown.tollInr ?? 0, color: '#d97706' },
        ...(costBreakdown.otherIncludedInr > 0
          ? [{ name: 'Maint.', value: costBreakdown.otherIncludedInr, color: '#64748b' }]
          : []),
      ];

  return (
    <Card className="flex h-full flex-col p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            Cost breakdown — {strategy.label.split(' — ')[0]}
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            {costBreakdown.isAllInclusiveSpotQuote
              ? 'All-inclusive spot quotation (no double counting)'
              : 'Modeled incremental trip expenditure (INR)'}
          </p>
        </div>
        <span className="text-sm font-bold text-[var(--text-primary)]">
          {formatCurrencyInr(costBreakdown.totalModeledIncrementalInr)}
        </span>
      </div>

      <div className="h-44 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
            <XAxis
              type="number"
              tick={{ fontSize: 10, fill: '#64748b' }}
              tickFormatter={(v: number) => `₹${v}`}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={66}
              tick={{ fontSize: 11, fill: '#334155' }}
            />
            <Tooltip
              formatter={(value: unknown) => [
                formatCurrencyInr(typeof value === 'number' ? value : 0),
                'Expenditure',
              ]}
              contentStyle={{ fontSize: 11, borderRadius: 8 }}
            />
            <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={24}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {costBreakdown.excludedOrUnknownExpenses.length > 0 ? (
        <ul className="mt-2 space-y-0.5 border-t border-[var(--border-subtle)] pt-2 text-[10px] text-[var(--text-muted)]">
          {costBreakdown.excludedOrUnknownExpenses.map((item) => (
            <li key={item}>• {item}</li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
