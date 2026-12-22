import type { ReturnHistoricalObservation } from '@/types/returnJourney.types';

export const RETURN_PROBABILITY_DISCLAIMER =
  'Synthetic historical match rate used for demonstration. Not a calibrated ML prediction or a guarantee of booking.';

/**
 * Deterministic synthetic historical observations.
 * Primary FR-003 scenario: 30 matched / 40 comparable synthetic journeys = 75%.
 * Unsupported lanes return null (insufficient historical data) — never invented.
 */
export const MOCK_RETURN_HISTORY: readonly ReturnHistoricalObservation[] = [
  {
    laneKey: 'Visakhapatnam->Anakapalli',
    returnFreightId: 'FR-003',
    origin: 'Visakhapatnam',
    destination: 'Anakapalli',
    comparableJourneys: 40,
    matchedJourneys: 30,
    emptyJourneys: 10,
    isSynthetic: true,
    disclaimer: RETURN_PROBABILITY_DISCLAIMER,
  },
];

export function findReturnHistoryObservation(
  origin: string,
  destination: string,
  returnFreightId: string | null,
): ReturnHistoricalObservation | null {
  if (!returnFreightId) {
    return null;
  }
  const byFreight = MOCK_RETURN_HISTORY.find(
    (h) =>
      h.returnFreightId === returnFreightId &&
      h.origin.toLowerCase() === origin.toLowerCase() &&
      h.destination.toLowerCase() === destination.toLowerCase(),
  );
  if (byFreight) {
    return byFreight;
  }
  // Only return the controlled synthetic match rate for the exact FR-003 scenario
  return null;
}
