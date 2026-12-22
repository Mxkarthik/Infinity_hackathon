import { cn } from '@/utils';

export interface BrandLogoProps {
  /** 'light' renders midnight navy wordmark for light surfaces; 'dark' renders white wordmark. */
  variant?: 'light' | 'dark';
  /** Compact mode shows only the geometric F monogram icon. */
  compact?: boolean;
  /** Optional subtitle tagline below wordmark. */
  showTagline?: boolean;
  className?: string;
}

/**
 * Official Fleet AI geometric brand mark:
 * Abstract F monogram with a diagonal forward-motion route-optimization stroke.
 */
export function BrandLogo({
  variant = 'light',
  compact = false,
  showTagline = false,
  className,
}: BrandLogoProps) {
  const isDark = variant === 'dark';

  return (
    <span
      className={cn('inline-flex items-center gap-2.5 select-none', className)}
      aria-label="Fleet AI"
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className="h-8 w-8 shrink-0"
        aria-hidden="true"
      >
        <rect
          width="40"
          height="40"
          rx="10"
          fill={isDark ? '#0D9488' : '#071827'}
        />
        <path
          d="M11 29.5V10.5H28.5L25 15.2H16.4V19H25.2L21.7 23.7H16.4V29.5H11Z"
          fill="#F8FAFC"
        />
        <path
          d="M22.5 29.5L29.6 18.2"
          stroke={isDark ? '#F8FAFC' : '#2DD4BF'}
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <circle
          cx="30.2"
          cy="17"
          r="2.2"
          fill={isDark ? '#071827' : '#0D9488'}
        />
      </svg>

      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              'text-[17px] font-bold tracking-tight',
              isDark ? 'text-white' : 'text-[#071827]',
            )}
          >
            Fleet{' '}
            <span className={isDark ? 'text-[#2DD4BF]' : 'text-[#0D9488]'}>
              AI
            </span>
          </span>
          {showTagline && (
            <span
              className={cn(
                'mt-0.5 text-[10px] font-medium tracking-wide',
                isDark ? 'text-slate-300' : 'text-[#64748B]',
              )}
            >
              Every Mile. Optimized.
            </span>
          )}
        </span>
      )}
    </span>
  );
}
