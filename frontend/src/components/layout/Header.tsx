import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { appConfig, isNavItemActive, navigationItems } from '@/config';
import { BrandLogo } from '@/components/ui';
import { useAuthStore } from '@/stores';
import { cn } from '@/utils';

const SHORT_LABELS: Record<string, string> = {
  overview: 'Overview',
  'freight-demand': 'Demand',
  'fleet-planning': 'Planning',
  'decision-history': 'Dispatch',
};

/**
 * True Floating Glassmorphic Capsule Navbar:
 * - Zero full-width header background, border, or wrapper
 * - Fixed at top: 16px, centered, constant dimensions throughout scrolling
 * - Content visibly moves & blurs behind rgba(255,255,255,0.44) + blur(24px)
 * - Contains ONLY: compact Fleet AI brand icon | Overview | Freight Demand | Fleet Planning | Fleet Dispatch
 * - Separate subtle top-left brand wordmark and top-right Fleet Owner chip + Logout
 */
export function Header() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const logout = useAuthStore((state) => state.logout);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      await logout();
      navigate('/', { replace: true });
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : 'Unable to end the session.');
    }
  };

  return (
    <>
      {/* Separate floating top-left Fleet AI wordmark (desktop lg+ only; no header bar behind it) */}
      <NavLink
        to="/dashboard"
        title={`${appConfig.name} — ${appConfig.tagline}`}
        className="fixed top-[26px] left-6 z-[950] hidden items-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e] lg:inline-flex"
      >
        <BrandLogo />
      </NavLink>

      {/* Center: Single Independent Fixed Glassmorphic Capsule */}
      <nav
        aria-label="Primary navigation"
        className="fleet-floating-nav"
      >
        <NavLink
          to="/dashboard"
          title={`${appConfig.name} — ${appConfig.tagline}`}
          aria-label="Fleet AI home"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
        >
          <BrandLogo compact className="[&_svg]:h-7 [&_svg]:w-7" />
        </NavLink>

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px shrink-0 bg-[#0f172a]/12"
        />

        {navigationItems.map((item) => {
          const active = isNavItemActive(item.id, pathname);
          const shortLabel = SHORT_LABELS[item.id] ?? item.label;
          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.path === '/dashboard'}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'fleet-nav-item h-9 px-2.5 text-[12px] sm:h-10 sm:px-4 sm:text-[13.5px]',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]',
                active && 'fleet-nav-item-active',
              )}
            >
              <span className="hidden md:inline">{item.label}</span>
              <span className="md:hidden">{shortLabel}</span>
            </NavLink>
          );
        })}

        {/* Mobile logout button */}
        <button
          type="button"
          onClick={() => { void handleLogout(); }}
          aria-label="Log out"
          title="Log out"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#475569] transition-colors hover:bg-[#0f172a]/5 hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e] lg:hidden"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </button>
      </nav>

      {/* Separate floating top-right Owner Profile & Logout */}
      <div className="fixed top-[20px] right-6 z-[950] hidden items-center gap-2 lg:flex">
        <div
          className="fleet-float-chip flex h-10 items-center gap-2 rounded-full py-1 pr-3 pl-1.5"
          aria-label="User profile placeholder"
        >
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e8f5f1] text-[11px] font-bold text-[#0f766e] ring-1 ring-[#99f6e4]"
            aria-hidden="true"
          >
            {appConfig.userPlaceholder.initials}
          </div>
          <div className="hidden leading-tight xl:block">
            <p className="text-[11.5px] font-semibold text-[#0f172a]">
              {appConfig.userPlaceholder.displayName}
            </p>
            <p className="text-[10px] text-[#475569]">
              {appConfig.userPlaceholder.role}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => { void handleLogout(); }}
          aria-label="Log out"
          title="Log out"
          className="fleet-float-chip inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-[#475569] transition-colors hover:text-[#0f172a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f766e]"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden xl:inline">Log out</span>
        </button>
      </div>
      {logoutError ? (
        <p
          role="alert"
          className="fixed right-4 bottom-4 z-[1100] rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 shadow-lg"
        >
          {logoutError}
        </p>
      ) : null}
    </>
  );
}
