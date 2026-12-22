import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui';
import type { MapErrorInfo } from './map.types';

export interface MapErrorStateProps {
  error: MapErrorInfo;
  onRetry?: () => void;
}

export function MapErrorState({ error, onRetry }: MapErrorStateProps) {
  return (
    <div
      role="alert"
      className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--surface-canvas)]/95 p-6"
    >
      <div className="w-full max-w-md rounded-[var(--radius-xl)] border border-[var(--border-default)] bg-[var(--surface-card)] p-5 text-center shadow-[var(--shadow-card)]">
        <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--color-orange-50)] text-[var(--color-orange-600)]">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
          Map unavailable
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
          {error.message}
        </p>
        {error.recoverable && onRetry ? (
          <Button variant="primary" size="sm" className="mt-4" onClick={onRetry}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry loading map
          </Button>
        ) : null}
      </div>
    </div>
  );
}
