import {
  Boxes,
  ChevronLeft,
  ChevronRight,
  History,
  Home,
  LogOut,
  Truck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { BrandLogo } from '@/components/ui';
import { navigationItems } from '@/config';
import { useAppStore, useAuthStore } from '@/stores';
import type { NavItemConfig } from '@/types';
import { cn } from '@/utils';

const iconMap: Record<NavItemConfig['iconName'], LucideIcon> = {
  home: Home,
  boxes: Boxes,
  truck: Truck,
  history: History,
};

export function Sidebar() {
  const navigate = useNavigate();
  const isCollapsed = useAppStore((state) => state.isSidebarCollapsed);
  const isMobileNavOpen = useAppStore((state) => state.isMobileNavOpen);
  const toggleSidebar = useAppStore((state) => state.toggleSidebar);
  const setMobileNavOpen = useAppStore((state) => state.setMobileNavOpen);
  const logout = useAuthStore((state) => state.logout);

  const handleLogout = () => {
    setMobileNavOpen(false);
    logout();
    navigate('/', { replace: true });
  };

  const renderNavLinks = (compact: boolean) => (
    <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-2.5 py-4">
      {navigationItems.map((item) => {
        const Icon = iconMap[item.iconName];
        return (
          <NavLink
            key={item.id}
            to={item.path}
            end={item.path === '/dashboard'}
            onClick={() => setMobileNavOpen(false)}
            title={compact ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                'group relative flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-sm font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-teal-700)]',
                compact && 'justify-center px-2',
                isActive
                  ? 'bg-[var(--color-teal-50)] text-[var(--color-teal-700)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r-full bg-[var(--color-teal-700)]"
                  />
                ) : null}
                <Icon
                  className={cn(
                    'h-[18px] w-[18px] shrink-0',
                    isActive
                      ? 'text-[var(--color-teal-700)]'
                      : 'text-[var(--color-slate-500)] group-hover:text-[var(--text-primary)]',
                  )}
                  aria-hidden="true"
                />
                {!compact ? <span className="truncate">{item.label}</span> : null}
              </>
            )}
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Sidebar"
        className={cn(
          'hidden shrink-0 flex-col border-r border-[var(--border-default)] bg-[var(--surface-sidebar)] transition-[width] duration-200 lg:flex',
          isCollapsed
            ? 'w-[var(--sidebar-width-collapsed)]'
            : 'w-[var(--sidebar-width-expanded)]',
        )}
      >
        {renderNavLinks(isCollapsed)}

        <div className="space-y-1 border-t border-[var(--border-subtle)] p-2.5">
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Log out"
            title={isCollapsed ? 'Log out' : undefined}
            className={cn(
              'flex w-full items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-teal-700)]',
              isCollapsed && 'justify-center px-2',
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!isCollapsed ? <span>Log out</span> : null}
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex w-full items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-teal-700)]',
              isCollapsed && 'justify-center px-2',
            )}
          >
            {isCollapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 bg-[var(--color-navy-950)]/30 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative flex w-64 max-w-[80vw] flex-col bg-[var(--surface-sidebar)] shadow-[var(--shadow-elevated)]">
            <div className="flex h-[var(--header-height)] items-center justify-between border-b border-[var(--border-subtle)] px-4">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-[var(--radius-md)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {renderNavLinks(false)}
          </aside>
        </div>
      ) : null}
    </>
  );
}
