import styles from '@/styles/LandingPage.module.css';

export interface FleetLogoProps {
  className?: string;
}

export function FleetLogo({ className }: FleetLogoProps) {
  return (
    <div className={`${styles.logoRow} ${className ?? ''}`}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={styles.logoIcon}
      >
        <rect x="2" y="2" width="24" height="24" rx="7" fill="#F97316" />
        <path
          d="M8.5 19.5L12.2 8.5H15.8L19.5 19.5"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14 11.2V13.8M14 16.4V19"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
      <span className={styles.logoWordmark}>
        <span className={styles.logoFleet}>fleet</span>
        <span className={styles.logoAi}>AI</span>
      </span>
    </div>
  );
}
