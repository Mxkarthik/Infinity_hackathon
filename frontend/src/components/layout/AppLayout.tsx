import { Outlet, useLocation } from 'react-router-dom';
import '@/features/fleet-planning/styles/fleetPlanning.glass.css';
import { usePageMeta } from '@/hooks';
import { isFleetPlanningPath, useAppStore } from '@/stores';
import { cn } from '@/utils';
import { Header } from './Header';

/**
 * Full-width Fleet AI application shell:
 * - Independent fixed glassmorphic capsule navbar mounted at shell root
 *   (outside any scrolling or transformed container so fixed position never drifts)
 * - Soft luminous top aura behind the capsule for authentic frosted-glass blur
 * - Sufficient initial top padding so content never starts hidden under the capsule
 * - On /fleet-planning, renders full ambient glass backdrop without generic duplicate heading
 *   and defers the contextual Fleet Assistant strictly to post-simulation inside FleetPlanning.
 */
export function AppLayout() {
  const activeNavItem = usePageMeta();
  const { pathname } = useLocation();
  const dataMode = useAppStore((s) => s.dataMode);
  const isFleetPlanning = isFleetPlanningPath(pathname);

  return (
    <div
      className={cn(
        'flex min-h-screen flex-col text-[#0f172a]',
        isFleetPlanning ? 'fleet-planning-ambient' : 'fleet-top-aura bg-[#f4f6f8]',
      )}
    >
      <Header />

      <main
        className={cn(
          'w-full min-w-0 flex-1',
          isFleetPlanning
            ? 'px-3 pt-[82px] pb-5 sm:px-4 sm:pt-[84px] lg:px-5'
            : 'px-3 pt-[86px] pb-6 sm:px-5 sm:pt-[90px] lg:px-6',
        )}
      >
        <div
          className={cn(
            'mx-auto flex w-full flex-col gap-3',
            isFleetPlanning ? 'max-w-[1720px]' : 'max-w-[1680px]',
          )}
        >
          {isFleetPlanning ? (
            <h1 className="sr-only">{activeNavItem.pageTitle}</h1>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-lg font-bold tracking-tight text-[#0f172a] sm:text-xl">
                  {activeNavItem.pageTitle}
                </h1>
                {dataMode === 'mock' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#99f6e4] bg-[#f0fdfa] px-2.5 py-0.5 text-[11px] font-semibold text-[#0f766e]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0d9488]" aria-hidden="true" />
                    {activeNavItem.path === '/' ? 'Market-linked benchmarks' : 'Pilot baseline'}
                  </span>
                ) : null}
              </div>
              <p className="hidden text-[11.5px] text-[#64748b] md:block">
                {activeNavItem.pageSubtitle}
              </p>
            </div>
          )}

          <Outlet />
        </div>
      </main>
    </div>
  );
}
