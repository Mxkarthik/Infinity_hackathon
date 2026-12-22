import type { DemandFeatureCollection } from '@/components/map/map.types';
import { isValidLngLat } from '@/components/map/utils/geojson';
import type { FreightOpportunity } from '@/types';

export type ClassifiedDemandCategory =
  | 'confirmed_active_freight'
  | 'available_quoted_freight'
  | 'unconfirmed_freight';

export interface NormalizedDemandRecord {
  recordId: string;
  regionId: string;
  regionName: string;
  state: string;
  longitude: number;
  latitude: number;
  cargoWeightKg: number;
  cargoWeightTonnes: number;
  freightStatus: ClassifiedDemandCategory;
  pickupDateIso: string;
  sourceName: string;
  sourceReference: string;
  lastUpdatedIso: string;
  verificationStatus: string;
}

export interface VerifiedRegionDemandSummary {
  regionId: string;
  regionName: string;
  state: string;
  longitude: number;
  latitude: number;
  confirmedTonnes: number;
  availableQuotedTonnes: number;
  eligibleActiveTonnes: number;
  unconfirmedTonnes: number;
  eligibleOpportunityCount: number;
  unconfirmedOpportunityCount: number;
  cargoCategories: string[];
  observationPeriod: string;
  sourceName: string;
  lastUpdatedIso: string;
  verificationStatus: string;
}

export interface DemandPipelineAudit {
  normalizedRecords: NormalizedDemandRecord[];
  regions: VerifiedRegionDemandSummary[];
  validRecordsCount: number;
  rejectedRecordsCount: number;
  duplicateRecordsRemoved: number;
  activeDemandRegionsCount: number;
  totalEligibleCargoTonnes: number;
  totalConfirmedTonnes: number;
  totalAvailableQuotedTonnes: number;
  latestUpdatedIso: string | null;
  coverageLimitationNote: string;
}

const REGION_STATE_MAP: Record<string, string> = {
  Anakapalli: 'Andhra Pradesh',
  Visakhapatnam: 'Andhra Pradesh',
  Hyderabad: 'Telangana',
};

function isWithinIndiaBounds(lng: number, lat: number): boolean {
  return isValidLngLat(lng, lat) && lng >= 68 && lng <= 97.5 && lat >= 6 && lat <= 37.5;
}

function toTonnes(kg: number): number {
  return Math.round((kg / 1000) * 100) / 100;
}

/**
 * Normalizes, validates, deduplicates, and aggregates freight demand records
 * strictly from verified/traceable freight catalog records.
 * - Rejects malformed coordinates, non-positive weights, invalid dates, or unavailable loads
 * - Deduplicates by record ID
 * - Keeps Confirmed Active, Available Quoted, and Unconfirmed separate (never double-counted)
 */
export function buildVerifiedDemandPipeline(
  opportunities: readonly FreightOpportunity[],
): DemandPipelineAudit {
  const seenIds = new Set<string>();
  const normalizedRecords: NormalizedDemandRecord[] = [];
  let rejectedRecordsCount = 0;
  let duplicateRecordsRemoved = 0;
  let latestUpdatedMs = 0;
  let latestUpdatedIso: string | null = null;

  for (const item of opportunities) {
    if (!item.id || seenIds.has(item.id)) {
      if (item.id && seenIds.has(item.id)) {
        duplicateRecordsRemoved += 1;
      } else {
        rejectedRecordsCount += 1;
      }
      continue;
    }
    seenIds.add(item.id);

    const lng = item.originCoordinates?.longitude;
    const lat = item.originCoordinates?.latitude;
    if (
      typeof lng !== 'number' ||
      typeof lat !== 'number' ||
      !isWithinIndiaBounds(lng, lat) ||
      typeof item.weightKg !== 'number' ||
      !Number.isFinite(item.weightKg) ||
      item.weightKg <= 0 ||
      item.availabilityStatus === 'unavailable'
    ) {
      rejectedRecordsCount += 1;
      continue;
    }

    const pickupMs = Date.parse(item.pickupWindowStart);
    if (Number.isNaN(pickupMs)) {
      rejectedRecordsCount += 1;
      continue;
    }

    const updatedIso = item.timestamp || item.pickupWindowStart;
    const updatedMs = Date.parse(updatedIso);
    if (!Number.isNaN(updatedMs) && updatedMs > latestUpdatedMs) {
      latestUpdatedMs = updatedMs;
      latestUpdatedIso = updatedIso;
    }

    const freightStatus: ClassifiedDemandCategory =
      item.availabilityStatus === 'confirmed'
        ? 'confirmed_active_freight'
        : item.availabilityStatus === 'available'
          ? 'available_quoted_freight'
          : 'unconfirmed_freight';

    normalizedRecords.push({
      recordId: item.id,
      regionId: item.origin,
      regionName: item.origin,
      state: REGION_STATE_MAP[item.origin] ?? 'India',
      longitude: lng,
      latitude: lat,
      cargoWeightKg: item.weightKg,
      cargoWeightTonnes: toTonnes(item.weightKg),
      freightStatus,
      pickupDateIso: item.pickupWindowStart,
      sourceName: item.dataSource,
      sourceReference: item.id,
      lastUpdatedIso: updatedIso,
      verificationStatus: item.verificationStatus,
    });
  }

  // Group strictly by verified region origin
  const byRegion = new Map<string, NormalizedDemandRecord[]>();
  for (const rec of normalizedRecords) {
    const list = byRegion.get(rec.regionId) ?? [];
    list.push(rec);
    byRegion.set(rec.regionId, list);
  }

  const regions: VerifiedRegionDemandSummary[] = [];
  let totalConfirmedTonnes = 0;
  let totalAvailableQuotedTonnes = 0;
  let activeDemandRegionsCount = 0;

  for (const [regionId, list] of byRegion.entries()) {
    let confirmedKg = 0;
    let availableKg = 0;
    let unconfirmedKg = 0;
    let eligibleCount = 0;
    let unconfirmedCount = 0;
    let sumLng = 0;
    let sumLat = 0;
    let minPickupIso = list[0]!.pickupDateIso;
    let maxPickupIso = list[0]!.pickupDateIso;
    let maxUpdatedIso = list[0]!.lastUpdatedIso;
    const categories = new Set<string>();

    // Match original freight opportunities for cargo category metadata
    const origById = new Map(opportunities.map((o) => [o.id, o]));

    for (const r of list) {
      sumLng += r.longitude;
      sumLat += r.latitude;
      if (r.pickupDateIso < minPickupIso) minPickupIso = r.pickupDateIso;
      if (r.pickupDateIso > maxPickupIso) maxPickupIso = r.pickupDateIso;
      if (r.lastUpdatedIso > maxUpdatedIso) maxUpdatedIso = r.lastUpdatedIso;

      const orig = origById.get(r.recordId);
      if (orig?.cargoCategory && r.freightStatus !== 'unconfirmed_freight') {
        categories.add(orig.cargoCategory);
      }

      if (r.freightStatus === 'confirmed_active_freight') {
        confirmedKg += r.cargoWeightKg;
        eligibleCount += 1;
      } else if (r.freightStatus === 'available_quoted_freight') {
        availableKg += r.cargoWeightKg;
        eligibleCount += 1;
      } else {
        unconfirmedKg += r.cargoWeightKg;
        unconfirmedCount += 1;
      }
    }

    const confirmedTonnes = toTonnes(confirmedKg);
    const availableQuotedTonnes = toTonnes(availableKg);
    const eligibleActiveTonnes = toTonnes(confirmedKg + availableKg);
    const unconfirmedTonnes = toTonnes(unconfirmedKg);

    totalConfirmedTonnes = Math.round((totalConfirmedTonnes + confirmedTonnes) * 100) / 100;
    totalAvailableQuotedTonnes =
      Math.round((totalAvailableQuotedTonnes + availableQuotedTonnes) * 100) / 100;

    if (eligibleActiveTonnes > 0) {
      activeDemandRegionsCount += 1;
    }

    const startDay = minPickupIso.slice(0, 10);
    const endDay = maxPickupIso.slice(0, 10);
    const observationPeriod = startDay === endDay ? startDay : `${startDay} to ${endDay}`;

    regions.push({
      regionId,
      regionName: regionId,
      state: REGION_STATE_MAP[regionId] ?? 'India',
      longitude: Math.round((sumLng / list.length) * 10000) / 10000,
      latitude: Math.round((sumLat / list.length) * 10000) / 10000,
      confirmedTonnes,
      availableQuotedTonnes,
      eligibleActiveTonnes,
      unconfirmedTonnes,
      eligibleOpportunityCount: eligibleCount,
      unconfirmedOpportunityCount: unconfirmedCount,
      cargoCategories: Array.from(categories).sort((a, b) => a.localeCompare(b)),
      observationPeriod,
      sourceName: list[0]!.sourceName,
      lastUpdatedIso: maxUpdatedIso,
      verificationStatus:
        confirmedTonnes > 0 ? 'Confirmed + quoted baseline' : eligibleCount > 0 ? 'Quoted baseline' : 'Unconfirmed only',
    });
  }

  return {
    normalizedRecords,
    regions,
    validRecordsCount: normalizedRecords.length,
    rejectedRecordsCount,
    duplicateRecordsRemoved,
    activeDemandRegionsCount,
    totalEligibleCargoTonnes:
      Math.round((totalConfirmedTonnes + totalAvailableQuotedTonnes) * 100) / 100,
    totalConfirmedTonnes,
    totalAvailableQuotedTonnes,
    latestUpdatedIso,
    coverageLimitationNote:
      'Operational coverage is limited to the 3 validated Andhra Pradesh–Telangana pilot hubs. Cities without eligible active cargo (confirmed or available quoted) do not render demand circles.',
  };
}

/**
 * Converts ONLY regions with eligible active cargo (`eligibleActiveTonnes > 0`)
 * into a GeoJSON Point FeatureCollection for mathematically proportional circle rendering:
 * Radius = scalingFactor * sqrt(demandTonnes).
 */
export function verifiedDemandToGeoJson(
  regions: readonly VerifiedRegionDemandSummary[],
): DemandFeatureCollection {
  const features: DemandFeatureCollection['features'] = [];

  for (const reg of regions) {
    if (reg.eligibleActiveTonnes <= 0) {
      continue;
    }
    if (!isWithinIndiaBounds(reg.longitude, reg.latitude)) {
      continue;
    }

    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [reg.longitude, reg.latitude],
      },
      properties: {
        region: reg.regionName,
        confirmedCargoKg: Math.round(reg.confirmedTonnes * 1000),
        forecastDemandKg: Math.round(reg.eligibleActiveTonnes * 1000),
        eligibleActiveTonnes: reg.eligibleActiveTonnes,
        availableQuotedTonnes: reg.availableQuotedTonnes,
        eligibleOpportunityCount: reg.eligibleOpportunityCount,
        isSynthetic: false,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}
