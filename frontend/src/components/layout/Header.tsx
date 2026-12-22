import { Menu, Phone } from 'lucide-react';
import { appConfig } from '@/config';
import { Badge, Button } from '@/components/ui';
import { useAppStore } from '@/stores';
import { cn } from '@/utils';

export interface HeaderProps {
  pageTitle: string;
}

export function Header({ pageTitle }: HeaderProps) {
  const isSidebarCollapsed = useAppStore((state) => state.isSidebarCollapsed);
  const dataMode = useAppStore((state) => state.dataMode);
  const setMobileNavOpen = useAppStore((state) => state.setMobileNavOpen);

  const isDemoMode = dataMode === 'mock';

  return (
    <header className="sticky top-0 z-30 flex h-[var(--header-height)] shrink-0 items-center border-b border-[var(--border-default)] bg-[var(--surface-header)]">
      {/* Brand cell aligned with left sidebar width on desktop */}
      <div
        className={cn(
          'flex h-full shrink-0 items-center border-r border-[var(--border-subtle)] px-4 transition-[width] duration-200',
          isSidebarCollapsed
            ? 'lg:w-[var(--sidebar-width-collapsed)] lg:justify-center lg:px-2'
            : 'lg:w-[var(--sidebar-width-expanded)] lg:px-5',
        )}
      >
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open navigation menu"
          className="mr-3 rounded-[var(--radius-md)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <span
          className="text-lg font-bold tracking-tight text-[var(--text-primary)] select-none"
          title={appConfig.tagline}
        >
          {isSidebarCollapsed ? (
            <span className="hidden lg:inline">
              {appConfig.name.slice(0, 1)}
              <span className="text-[var(--color-teal-700)]">{appConfig.nameAccent}</span>
            </span>
          ) : null}
          <span className={cn(isSidebarCollapsed && 'lg:hidden')}>
            {appConfig.namePrefix}
            <span className="text-[var(--color-teal-700)]">{appConfig.nameAccent}</span>
          </span>
        </span>
      </div>

      {/* Main header content */}
      <div className="flex min-w-0 flex-1 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="truncate text-base font-semibold tracking-tight text-[var(--text-primary)] sm:text-lg">
            {pageTitle}
          </h1>
          {isDemoMode ? (
            <Badge variant="warning" className="hidden sm:inline-flex">
              Demo Mode
            </Badge>
          ) : (
            <Badge variant="positive" className="hidden sm:inline-flex">
              Live API
            </Badge>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          <Button
            variant="primary"
            size="sm"
            disabled
            aria-label="Call AI Advisor (upcoming feature, unavailable in Phase 01)"
            title="Voice AI Advisor is scheduled for a future phase"
            className="gap-1.5"
          >
            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">AI Advisor</span>
            <span className="hidden rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-medium md:inline">
              Soon
            </span>
          </Button>

          {/* User profile placeholder */}
          <div
            className="flex items-center gap-2.5 border-l border-[var(--border-subtle)] pl-2.5 sm:pl-3"
            aria-label="User profile placeholder"
          >
            <div
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--color-navy-900)] text-xs font-semibold text-white"
              aria-hidden="true"
            >
              {appConfig.userPlaceholder.initials}
            </div>
            <div className="hidden leading-tight md:block">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {appConfig.userPlaceholder.displayName}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {appConfig.userPlaceholder.role}
              </p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
