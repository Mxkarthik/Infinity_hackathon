import {
  ArrowRight,
  BarChart3,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/utils';

export type WorkflowStepId = 'demand' | 'allocate' | 'simulate' | 'approve';

export interface WorkflowPipelineBannerProps {
  activeStep: WorkflowStepId;
}

const STEPS: ReadonlyArray<{
  id: WorkflowStepId;
  num: string;
  title: string;
  subtitle: string;
  to: string;
  icon: typeof BarChart3;
}> = [
  {
    id: 'demand',
    num: '01',
    title: 'Demand forecast',
    subtitle: 'Understand expected cargo demand',
    to: '/freight-demand',
    icon: BarChart3,
  },
  {
    id: 'allocate',
    num: '02',
    title: 'Fleet allocation',
    subtitle: 'Optimize leased and spot trucks',
    to: '/fleet-planning',
    icon: Truck,
  },
  {
    id: 'simulate',
    num: '03',
    title: 'Simulation & Thresholds',
    subtitle: 'Evaluate costs and constraints',
    to: '/simulation',
    icon: SlidersHorizontal,
  },
  {
    id: 'approve',
    num: '04',
    title: 'Audit & approval',
    subtitle: 'Review and approve plans',
    to: '/decision-history',
    icon: ShieldCheck,
  },
];

/**
 * Transportation Workflow card strip modeled after the approved reference layout
 * (placed below the map on Overview, never above the map).
 */
export function WorkflowPipelineBanner({ activeStep }: WorkflowPipelineBannerProps) {
  return (
    <section aria-label="Transportation workflow" className="space-y-2.5">
      <h2 className="font-display text-base font-bold text-[#0f172a]">
        Transportation workflow
      </h2>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] lg:items-center lg:gap-2">
        {STEPS.map((step, idx) => {
          const isActive = step.id === activeStep;
          const Icon = step.icon;
          return (
            <div key={step.id} className="contents">
              <Link
                to={step.to}
                aria-current={isActive ? 'step' : undefined}
                className={cn(
                  'v27-interactive-card flex items-center gap-3 rounded-[16px] border px-4 py-3.5 transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]',
                  isActive
                    ? 'border-[#0f766e]/35 bg-white shadow-[0_2px_10px_-4px_rgba(15,118,110,0.18)]'
                    : 'border-[#e2e8f0] bg-white hover:border-[#cbd5e1]',
                )}
              >
                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]',
                    isActive
                      ? 'bg-[#e8f5f1] text-[#0f766e]'
                      : 'bg-[#f1f5f9] text-[#0f766e]',
                  )}
                >
                  <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                </div>
                <div className="min-w-0 leading-tight">
                  <p className="truncate text-[13px] font-bold text-[#0f172a]">
                    <span className="mr-1.5 font-mono text-[11.5px] font-semibold text-[#0f766e]">
                      {step.num}
                    </span>
                    {step.title}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[#64748b]">
                    {step.subtitle}
                  </p>
                </div>
              </Link>

              {idx < STEPS.length - 1 ? (
                <ArrowRight
                  className="hidden h-4 w-4 shrink-0 text-[#94a3b8] lg:block"
                  aria-hidden="true"
                />
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
