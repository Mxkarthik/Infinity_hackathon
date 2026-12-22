/**
 * Formatting helpers reserved for Phase 02+ backend-provided values.
 * Returns a neutral placeholder when values are not yet loaded.
 */

export const PLACEHOLDER_VALUE = '—';

export function formatCurrencyPlaceholder(value: number | null | undefined, currency = 'INR'): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return PLACEHOLDER_VALUE;
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatTonnagePlaceholder(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return PLACEHOLDER_VALUE;
  }

  return `${value} t`;
}
