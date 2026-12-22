/**
 * Formatting helpers for weights, INR currency, and shipment timestamps.
 */

export const PLACEHOLDER_VALUE = '—';

export function formatCurrencyInr(value: number | null | undefined, currency = 'INR'): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return PLACEHOLDER_VALUE;
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

/** Alias retained for backward compatibility with Phase 01 components */
export const formatCurrencyPlaceholder = formatCurrencyInr;

export function kgToTonnes(weightKg: number): number {
  return weightKg / 1000;
}

export function formatWeightTonnes(weightKg: number | null | undefined): string {
  if (weightKg === null || weightKg === undefined || Number.isNaN(weightKg)) {
    return PLACEHOLDER_VALUE;
  }
  const tonnes = kgToTonnes(weightKg);
  const formatted = Number.isInteger(tonnes) ? tonnes.toString() : tonnes.toFixed(1);
  return `${formatted} t`;
}

export function formatWeightKg(weightKg: number | null | undefined): string {
  if (weightKg === null || weightKg === undefined || Number.isNaN(weightKg)) {
    return PLACEHOLDER_VALUE;
  }
  return `${new Intl.NumberFormat('en-IN').format(weightKg)} kg`;
}

export function formatTonnagePlaceholder(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return PLACEHOLDER_VALUE;
  }
  return `${value} t`;
}

export function formatDateTimeShort(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return PLACEHOLDER_VALUE;
  }
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

export function formatPickupWindow(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return PLACEHOLDER_VALUE;
  }

  const dayFormatter = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  });
  const timeFormatter = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  });

  const sameDay = dayFormatter.format(start) === dayFormatter.format(end);
  if (sameDay) {
    return `${dayFormatter.format(start)}, ${timeFormatter.format(start)}–${timeFormatter.format(end)} IST`;
  }
  return `${formatDateTimeShort(startIso)} – ${formatDateTimeShort(endIso)}`;
}
