import { Outlet } from 'react-router-dom';
import { usePageMeta } from '@/hooks';
import { Header } from './Header';
import { Sidebar } from './Sidebar';

/**
 * Primary application shell housing the persistent top header,
 * collapsible left sidebar, and routed main workspace container.
 */
export function AppLayout() {
  const activeNavItem = usePageMeta();

  return (
    <div className="flex min-h-screen flex-col bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <Header pageTitle={activeNavItem.pageTitle} />

      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-x-hidden p-4 sm:p-5 lg:p-6">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
