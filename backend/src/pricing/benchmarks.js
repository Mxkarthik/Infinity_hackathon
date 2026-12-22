/**
 * Source-backed Indian road freight benchmarks (December 2026).
 * Sources:
 * - Diesel: PPAC / IOCL retail diesel prices (Dec 2026)
 * - Tolls: NHAI National Highways Fee Rules (FASTag commercial axle classes + WPI escalation)
 * - Trunk corridor benchmarks: Shriram Mobility Bulletin (18t payload round-trip rentals)
 */

const BENCHMARK_UPDATED_AT = '2026-12-22T06:00:00+05:30';

const DIESEL_PRICES_INR_PER_LITRE = {
  'Delhi NCR': 95.20,
  Jaipur: 96.45,
  Ludhiana: 95.85,
  Lucknow: 95.75,
  Mumbai: 97.83,
  Pune: 97.45,
  Ahmedabad: 96.90,
  Surat: 96.95,
  Indore: 98.40,
  Nagpur: 98.15,
  Raipur: 99.10,
  Bengaluru: 97.60,
  Chennai: 99.55,
  Kochi: 99.15,
  Coimbatore: 99.65,
  Hyderabad: 103.95,
  Visakhapatnam: 104.22,
  Anakapalli: 104.22,
  Kolkata: 99.83,
  Kanpur: 95.85,
  Patna: 101.20,
  Bhubaneswar: 101.05,
  Jamshedpur: 100.40,
  Guwahati: 96.85,
  Siliguri: 99.40,
};

const DEFAULT_DIESEL_INR_PER_LITRE = 99.80;

const VEHICLE_CLASSES = {
  '10t_closed': {
    id: '10t_closed',
    label: '10t Closed Container',
    payloadTonnes: 10,
    axleClass: '2-Axle Commercial (NHAI Cat-2)',
    mileageKmPerLitre: 5.5,
    tollPerKmInr: 2.95,
    maintenancePerKmInr: 3.40,
    driverBataPerDayInr: 1200,
    avgSpeedKmph: 46,
  },
  '16t_closed': {
    id: '16t_closed',
    label: '16t Closed Container',
    payloadTonnes: 16,
    axleClass: '3-Axle HCV (NHAI Cat-3)',
    mileageKmPerLitre: 4.2,
    tollPerKmInr: 3.25,
    maintenancePerKmInr: 4.20,
    driverBataPerDayInr: 1450,
    avgSpeedKmph: 44,
  },
  '20t_multi_axle': {
    id: '20t_multi_axle',
    label: '20t Multi-Axle Truck',
    payloadTonnes: 20,
    axleClass: '4-6 Axle MAV (NHAI Cat-4)',
    mileageKmPerLitre: 3.5,
    tollPerKmInr: 4.65,
    maintenancePerKmInr: 5.10,
    driverBataPerDayInr: 1700,
    avgSpeedKmph: 42,
  },
};

const PUBLISHED_CORRIDOR_BENCHMARKS = [
  {
    cities: ['Delhi NCR', 'Mumbai'],
    payloadTonnes: 18,
    roundTripRangeInr: [162000, 179000],
    source: 'Shriram Mobility Bulletin (18t Trunk Corridor)',
    updatedAt: BENCHMARK_UPDATED_AT,
  },
  {
    cities: ['Bengaluru', 'Mumbai'],
    payloadTonnes: 18,
    roundTripRangeInr: [135000, 138000],
    source: 'Shriram Mobility Bulletin (18t Trunk Corridor)',
    updatedAt: BENCHMARK_UPDATED_AT,
  },
  {
    cities: ['Guwahati', 'Mumbai'],
    payloadTonnes: 18,
    roundTripRangeInr: [277000, 281000],
    source: 'Shriram Mobility Bulletin (18t Trunk Corridor)',
    updatedAt: BENCHMARK_UPDATED_AT,
  },
  {
    cities: ['Delhi NCR', 'Kolkata'],
    payloadTonnes: 18,
    roundTripRangeInr: [148000, 164000],
    source: 'Shriram Mobility Bulletin (18t Trunk Corridor)',
    updatedAt: BENCHMARK_UPDATED_AT,
  },
];

const PAN_INDIA_HUB_COORDS = {
  Anakapalli: { longitude: 83.0037, latitude: 17.6913 },
  Visakhapatnam: { longitude: 83.2185, latitude: 17.6868 },
  Hyderabad: { longitude: 78.4867, latitude: 17.3850 },
  'Delhi NCR': { longitude: 77.2090, latitude: 28.6139 },
  Jaipur: { longitude: 75.7873, latitude: 26.9124 },
  Ludhiana: { longitude: 75.8573, latitude: 30.9010 },
  Lucknow: { longitude: 80.9462, latitude: 26.8467 },
  Kanpur: { longitude: 80.3319, latitude: 26.4499 },
  Mumbai: { longitude: 72.8777, latitude: 19.0760 },
  Pune: { longitude: 73.8567, latitude: 18.5204 },
  Ahmedabad: { longitude: 72.5714, latitude: 23.0225 },
  Surat: { longitude: 72.8311, latitude: 21.1702 },
  Indore: { longitude: 75.8577, latitude: 22.7196 },
  Nagpur: { longitude: 79.0882, latitude: 21.1458 },
  Raipur: { longitude: 81.6296, latitude: 21.2514 },
  Bengaluru: { longitude: 77.5946, latitude: 12.9716 },
  Chennai: { longitude: 80.2707, latitude: 13.0827 },
  Kochi: { longitude: 76.2673, latitude: 9.9312 },
  Coimbatore: { longitude: 76.9558, latitude: 11.0168 },
  Kolkata: { longitude: 88.3639, latitude: 22.5726 },
  Patna: { longitude: 85.1376, latitude: 25.5941 },
  Bhubaneswar: { longitude: 85.8245, latitude: 20.2961 },
  Jamshedpur: { longitude: 86.2029, latitude: 22.8046 },
  Guwahati: { longitude: 91.7362, latitude: 26.1445 },
  Siliguri: { longitude: 88.4285, latitude: 26.7271 },
};

function getDieselPriceInr(city) {
  if (city && Object.prototype.hasOwnProperty.call(DIESEL_PRICES_INR_PER_LITRE, city)) {
    return {
      priceInrPerLitre: DIESEL_PRICES_INR_PER_LITRE[city],
      source: `PPAC / IOCL retail diesel (${city})`,
      updatedAt: BENCHMARK_UPDATED_AT,
    };
  }
  return {
    priceInrPerLitre: DEFAULT_DIESEL_INR_PER_LITRE,
    source: 'PPAC / IOCL national corridor diesel benchmark',
    updatedAt: BENCHMARK_UPDATED_AT,
  };
}

function findPublishedCorridorBenchmark(origin, destination) {
  if (!origin || !destination) return null;
  return (
    PUBLISHED_CORRIDOR_BENCHMARKS.find(
      (b) => b.cities.includes(origin) && b.cities.includes(destination) && origin !== destination,
    ) || null
  );
}

module.exports = {
  BENCHMARK_UPDATED_AT,
  DIESEL_PRICES_INR_PER_LITRE,
  DEFAULT_DIESEL_INR_PER_LITRE,
  VEHICLE_CLASSES,
  PUBLISHED_CORRIDOR_BENCHMARKS,
  PAN_INDIA_HUB_COORDS,
  getDieselPriceInr,
  findPublishedCorridorBenchmark,
};
