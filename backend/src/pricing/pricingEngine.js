const {
  BENCHMARK_UPDATED_AT,
  VEHICLE_CLASSES,
  findPublishedCorridorBenchmark,
  getDieselPriceInr,
} = require('./benchmarks');

const OSRM_TIMEOUT_MS = 10_000;
const CACHE_TTL_MS = 15 * 60 * 1000;
const routeCache = new Map();

function isValidLngLat(lng, lat) {
  return (
    typeof lng === 'number' &&
    typeof lat === 'number' &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

async function fetchOsrmRoadRoute(originCoords, destinationCoords, fetchImpl = fetch) {
  if (
    !originCoords ||
    !destinationCoords ||
    !isValidLngLat(originCoords.longitude, originCoords.latitude) ||
    !isValidLngLat(destinationCoords.longitude, destinationCoords.latitude)
  ) {
    const err = new Error('Invalid origin or destination coordinates for road routing.');
    err.code = 'INVALID_COORDINATES';
    err.status = 400;
    throw err;
  }

  const baseUrl = (process.env.OSRM_BASE_URL || 'https://router.project-osrm.org').replace(
    /\/$/,
    '',
  );
  const key = `${originCoords.longitude.toFixed(4)},${originCoords.latitude.toFixed(4)};${destinationCoords.longitude.toFixed(4)},${destinationCoords.latitude.toFixed(4)}`;

  const cached = routeCache.get(key);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return { ...cached.route, fromCache: true };
  }

  const url =
    `${baseUrl}/route/v1/driving/${originCoords.longitude},${originCoords.latitude};` +
    `${destinationCoords.longitude},${destinationCoords.latitude}` +
    '?overview=full&geometries=geojson&alternatives=false&steps=false';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OSRM_TIMEOUT_MS);

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      const err = new Error(`OSRM routing service returned HTTP ${response.status}.`);
      err.code = 'ROUTING_UNAVAILABLE';
      err.status = 503;
      throw err;
    }

    const payload = await response.json();
    const first = Array.isArray(payload?.routes) ? payload.routes[0] : null;
    if (
      payload?.code !== 'Ok' ||
      !first ||
      typeof first.distance !== 'number' ||
      typeof first.duration !== 'number' ||
      !first.geometry ||
      !Array.isArray(first.geometry.coordinates) ||
      first.geometry.coordinates.length < 2
    ) {
      const err = new Error('OSRM routing response did not include a valid road route.');
      err.code = 'ROUTING_UNAVAILABLE';
      err.status = 503;
      throw err;
    }

    const route = {
      distanceKm: Math.round((first.distance / 1000) * 10) / 10,
      durationMinutes: Math.max(1, Math.round(first.duration / 60)),
      geometry: first.geometry,
      providerUrl: baseUrl,
      fetchedAt: new Date().toISOString(),
    };
    routeCache.set(key, { route, cachedAt: Date.now() });
    return { ...route, fromCache: false };
  } catch (err) {
    if (err && err.code) throw err;
    const wrapped = new Error(
      err?.name === 'AbortError'
        ? 'Road routing request timed out.'
        : 'Unable to reach OSRM road routing service.',
    );
    wrapped.code = 'ROUTING_UNAVAILABLE';
    wrapped.status = 503;
    throw wrapped;
  } finally {
    clearTimeout(timer);
  }
}

function roundInr(value) {
  return Math.round(value);
}

/**
 * Computes source-backed Indian road freight operating costs and market prices
 * separately, avoiding any double counting and distinguishing one-way vs round-trip.
 */
function calculateMarketPricing({
  origin,
  destination,
  distanceKm,
  durationMinutes,
  vehicleClassId = '16t_closed',
  cargoWeightKg = null,
  gstMode = 'rcm_5',
  routeFromCache = false,
  fetchedAt = new Date().toISOString(),
}) {
  const vehicle = VEHICLE_CLASSES[vehicleClassId] || VEHICLE_CLASSES['16t_closed'];
  const diesel = getDieselPriceInr(origin);

  const operatingDaysOneWay = Math.max(1, Math.ceil(durationMinutes / (10 * 60)));
  const fuelCostOneWayInr = roundInr((distanceKm / vehicle.mileageKmPerLitre) * diesel.priceInrPerLitre);
  const tollCostOneWayInr = roundInr(distanceKm * vehicle.tollPerKmInr);
  const driverOperatingOneWayInr = operatingDaysOneWay * vehicle.driverBataPerDayInr;
  const maintenanceOneWayInr = roundInr(distanceKm * vehicle.maintenancePerKmInr);

  const oneWayOperatingCostInr =
    fuelCostOneWayInr + tollCostOneWayInr + driverOperatingOneWayInr + maintenanceOneWayInr;

  // Market margin + one-way empty-return repositioning allocation (never applied on round-trip)
  const carrierMarginRate = 0.14;
  const emptyReturnAllocationRate = distanceKm > 150 ? 0.16 : 0.10;
  const gstRate = gstMode === 'fcm_12' ? 0.12 : 0.05;

  const oneWayRepositioningInr = roundInr(oneWayOperatingCostInr * emptyReturnAllocationRate);
  const oneWayCarrierMarginInr = roundInr(oneWayOperatingCostInr * carrierMarginRate);
  const oneWayMarketPreGstInr =
    oneWayOperatingCostInr + oneWayRepositioningInr + oneWayCarrierMarginInr;
  const oneWayGstInr = roundInr(oneWayMarketPreGstInr * gstRate);
  const oneWayTotalInr = oneWayMarketPreGstInr + oneWayGstInr;

  const roundTripOperatingCostInr = oneWayOperatingCostInr * 2;
  const roundTripCarrierMarginInr = roundInr(roundTripOperatingCostInr * carrierMarginRate);
  const roundTripMarketPreGstInr = roundTripOperatingCostInr + roundTripCarrierMarginInr;
  const roundTripGstInr = roundInr(roundTripMarketPreGstInr * gstRate);
  const roundTripTotalInr = roundTripMarketPreGstInr + roundTripGstInr;

  const benchmark = findPublishedCorridorBenchmark(origin, destination);
  const sourceClassification = benchmark
    ? 'published_market_benchmark'
    : 'calculated_market_estimate';

  const capacityKg = vehicle.payloadTonnes * 1000;
  const capacityExceeded = typeof cargoWeightKg === 'number' && cargoWeightKg > capacityKg;

  return {
    origin,
    destination,
    distanceKm,
    durationMinutes,
    vehicleClass: {
      id: vehicle.id,
      label: vehicle.label,
      payloadTonnes: vehicle.payloadTonnes,
      axleClass: vehicle.axleClass,
      mileageKmPerLitre: vehicle.mileageKmPerLitre,
    },
    capacityExceeded,
    gstMode: gstMode === 'fcm_12' ? 'FCM 12%' : 'GTA RCM 5%',
    gstRate,
    sourceClassification,
    pricingSourceLabel: benchmark
      ? `${benchmark.source} + PPAC/NHAI cost model`
      : 'PPAC Diesel + NHAI FASTag + OSRM Road Model',
    publishedBenchmark: benchmark
      ? {
          corridor: `${origin} ↔ ${destination}`,
          payloadTonnes: benchmark.payloadTonnes,
          roundTripRangeInr: benchmark.roundTripRangeInr,
          source: benchmark.source,
          updatedAt: benchmark.updatedAt,
        }
      : null,
    oneWay: {
      operatingCostInr: oneWayOperatingCostInr,
      marketPricePreGstInr: oneWayMarketPreGstInr,
      gstInr: oneWayGstInr,
      totalMarketPriceInr: oneWayTotalInr,
      pricePerKmInr: distanceKm > 0 ? Math.round((oneWayMarketPreGstInr / distanceKm) * 10) / 10 : 0,
    },
    roundTrip: {
      operatingCostInr: roundTripOperatingCostInr,
      marketPricePreGstInr: roundTripMarketPreGstInr,
      gstInr: roundTripGstInr,
      totalMarketPriceInr: roundTripTotalInr,
      pricePerKmInr:
        distanceKm > 0 ? Math.round((roundTripMarketPreGstInr / (distanceKm * 2)) * 10) / 10 : 0,
    },
    costBreakdownOneWay: {
      fuelCostInr: fuelCostOneWayInr,
      tollCostInr: tollCostOneWayInr,
      driverOperatingInr: driverOperatingOneWayInr,
      maintenanceInr: maintenanceOneWayInr,
      repositioningInr: oneWayRepositioningInr,
      carrierMarginInr: oneWayCarrierMarginInr,
      dieselPriceInrPerL: diesel.priceInrPerLitre,
      dieselSource: diesel.source,
      tollPerKmInr: vehicle.tollPerKmInr,
    },
    benchmarkUpdatedAt: BENCHMARK_UPDATED_AT,
    calculatedAt: fetchedAt,
    isCached: routeFromCache,
  };
}

module.exports = {
  fetchOsrmRoadRoute,
  calculateMarketPricing,
  isValidLngLat,
};
