import { Loader2 } from 'lucide-react';

export interface MapLoadingStateProps {
  message?: string;
}

export function MapLoadingState({
  message = 'Loading OpenFreeMap vector tiles…',
}: MapLoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[var(--surface-canvas)]/90 backdrop-blur-[2px]"
    >
      <div className="flex items-center gap-2.5 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-3 shadow-[var(--shadow-card)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--color-teal-700)]" aria-hidden="true" />
        <span className="text-xs font-medium text-[var(--text-secondary)]">{message}</span>
      </div>
    </div>
  );
}
