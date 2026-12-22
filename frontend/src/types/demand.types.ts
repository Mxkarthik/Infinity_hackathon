export interface Lane {
  originHub: string;
  destinationHub: string;
  cargoCategory: string;
  predictionDate: string;
}
export interface ScenarioInputs {
  confirmedCargoKg: number;
  availableLeasedCapacityKg: number;
  securedSpotCapacityKg: number;
}
export const models = {
  seasonalNaive: 'Seasonal naïve',
  movingAverage7: 'Seven-day moving average',
  ridge: 'Ridge regression',
};
type Model = keyof typeof models;
interface Score { maeKg: number; rmseKg: number; wapePercent: number | null }
interface Period { start: string | null; end: string | null; count: number }
export interface Metrics extends Lane {
  status: 'success' | 'insufficient_data';
  reason?: string;
  generatedAtIso: string;
  isSynthetic: boolean | null;
  provenance: Period & { sources: string[] };
  selectedModel: Model | null;
  partitions?: Record<'train' | 'validation' | 'test', Period>;
  performance: Record<Model, {validation: Score; test: Score}> | null;
  warnings: string[];
}
export interface Forecast extends Metrics {
  predictedDemandKg: number | null;
  forecastRange: { lowerKg: number; upperKg: number; validationCount: number } | null;
  scenario: {
    demand: {confirmedCargoKg: number; unconfirmedForecastRemainderKg: number; forecastLaneDemandKg: number};
    potentialCapacityShortageKg: number | null;
    additionalSpotCapacityRequiredKg: number | null;
  } | null;
}
