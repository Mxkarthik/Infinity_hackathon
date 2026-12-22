import type { FreightOpportunity, GeoCoordinates, RegionalDemandRecord } from '@/types';
import type {
  DemandFeatureCollection,
  DestinationFeatureCollection,
  FreightFeatureCollection,
  LngLatTuple,
  RouteFeatureCollection,
  VehicleFeatureCollection,
} from '../map.types';

/**
 * Validates that a longitude/latitude pair is finite and within WGS84 bounds.
 */
export function isValidLngLat(longitude: number, latitude: number): boolean {
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  );
}

/**
 * Safely converts GeoCoordinates into GeoJSON [longitude, latitude] order.
 * Returns null if coordinates are missing or invalid.
 */
export function toValidLngLat(coords: GeoCoordinates | null | undefined): LngLatTuple | null {
  if (!coords) {
    return null;
  }
  if (!isValidLngLat(coords.longitude, coords.latitude)) {
    return null;
  }
  return [coords.longitude, coords.latitude];
}

export function createEmptyFreightGeoJson(): FreightFeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

export function createEmptyDestinationGeoJson(): DestinationFeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

export function createEmptyDemandGeoJson(): DemandFeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

export function createEmptyVehicleGeoJson(): VehicleFeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

export function createEmptyRouteGeoJson(): RouteFeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

/**
 * Converts freight opportunities into a GeoJSON Point FeatureCollection at pickup locations.
 * Invalid coordinates are silently skipped so malformed records never break map rendering.
 */
export function freightToGeoJson(
  freights: readonly FreightOpportunity[],
): FreightFeatureCollection {
  const features: FreightFeatureCollection['features'] = [];

  for (const freight of freights) {
    const coords = toValidLngLat(freight.originCoordinates);
    if (!coords) {
      continue;
    }

    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [coords[0], coords[1]],
      },
      properties: {
        id: freight.id,
        origin: freight.origin,
        destination: freight.destination,
        cargoCategory: freight.cargoCategory,
        weightKg: freight.weightKg,
        quotedRevenueInr: freight.quotedRevenueInr,
        availabilityStatus: freight.availabilityStatus,
        verificationStatus: freight.verificationStatus,
        isSynthetic: freight.isSynthetic,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

/**
 * Builds a single-feature GeoJSON collection for the selected freight's destination marker.
 * Does NOT generate fabricated routes between origin and destination.
 */
export function selectedDestinationToGeoJson(
  freight: FreightOpportunity | null,
): DestinationFeatureCollection {
  if (!freight) {
    return createEmptyDestinationGeoJson();
  }
  const coords = toValidLngLat(freight.destinationCoordinates);
  if (!coords) {
    return createEmptyDestinationGeoJson();
  }

  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [coords[0], coords[1]],
        },
        properties: {
          freightId: freight.id,
          destination: freight.destination,
          origin: freight.origin,
          availabilityStatus: freight.availabilityStatus,
        },
      },
    ],
  };
}

/**
 * Converts regional demand summary records into a GeoJSON Point FeatureCollection.
 */
export function demandToGeoJson(
  records: readonly RegionalDemandRecord[],
): DemandFeatureCollection {
  const features: DemandFeatureCollection['features'] = [];

  for (const record of records) {
    const coords = toValidLngLat(record.center);
    if (!coords) {
      continue;
    }

    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [coords[0], coords[1]],
      },
      properties: {
        region: record.region,
        confirmedCargoKg: record.confirmedCargoKg,
        forecastDemandKg: record.forecastDemandKg,
        isSynthetic: record.isSynthetic,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

/**
 * Computes southwest and northeast bounds covering a list of valid coordinates.
 * Returns null if no valid coordinates exist.
 */
export function computeBounds(
  points: readonly LngLatTuple[],
): readonly [LngLatTuple, LngLatTuple] | null {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let foundValid = false;

  for (const [lng, lat] of points) {
    if (!isValidLngLat(lng, lat)) {
      continue;
    }
    foundValid = true;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  if (!foundValid) {
    return null;
  }

  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

/**
 * Computes viewport bounds enclosing all pickup points of the provided freight opportunities.
 */
export function computeFreightBounds(
  freights: readonly FreightOpportunity[],
): readonly [LngLatTuple, LngLatTuple] | null {
  const points: LngLatTuple[] = [];
  for (const freight of freights) {
    const pickup = toValidLngLat(freight.originCoordinates);
    if (pickup) {
      points.push(pickup);
    }
  }
  return computeBounds(points);
}
