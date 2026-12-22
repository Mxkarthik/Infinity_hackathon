const express = require('express');
const { z } = require('zod');
const {
  BENCHMARK_UPDATED_AT,
  PAN_INDIA_HUB_COORDS,
  VEHICLE_CLASSES,
  getDieselPriceInr,
} = require('./benchmarks');
const { calculateMarketPricing, fetchOsrmRoadRoute } = require('./pricingEngine');

const EstimateRequestSchema = z.object({
  origin: z.string().min(1),
  destination: z.string().min(1),
  originCoords: z
    .object({
      longitude: z.number().min(-180).max(180),
      latitude: z.number().min(-90).max(90),
    })
    .optional(),
  destinationCoords: z
    .object({
      longitude: z.number().min(-180).max(180),
      latitude: z.number().min(-90).max(90),
    })
    .optional(),
  vehicleClassId: z.enum(['10t_closed', '16t_closed', '20t_multi_axle']).optional(),
  cargoWeightKg: z.number().positive().optional(),
  gstMode: z.enum(['rcm_5', 'fcm_12']).optional(),
});

function createPricingRouter(deps = {}) {
  const router = express.Router();
  const routeFetcher = deps.fetchOsrmRoadRoute || fetchOsrmRoadRoute;

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      benchmarkUpdatedAt: BENCHMARK_UPDATED_AT,
      vehicleClasses: Object.values(VEHICLE_CLASSES).map((v) => ({
        id: v.id,
        label: v.label,
        payloadTonnes: v.payloadTonnes,
      })),
      routingProvider: process.env.OSRM_BASE_URL || 'https://router.project-osrm.org',
    });
  });

  router.get('/hubs', (_req, res) => {
    const hubs = Object.entries(PAN_INDIA_HUB_COORDS).map(([name, coords]) => {
      const diesel = getDieselPriceInr(name);
      return {
        name,
        coordinates: coords,
        dieselPriceInrPerL: diesel.priceInrPerLitre,
        dieselSource: diesel.source,
      };
    });
    res.json({
      status: 'ok',
      benchmarkUpdatedAt: BENCHMARK_UPDATED_AT,
      hubs,
      vehicleClasses: Object.values(VEHICLE_CLASSES),
    });
  });

  router.post('/estimate', async (req, res) => {
    const parsed = EstimateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        status: 'error',
        code: 'INVALID_REQUEST',
        message: 'Invalid pricing estimate request parameters.',
        details: parsed.error.flatten(),
      });
    }

    const data = parsed.data;
    const originCoords = data.originCoords || PAN_INDIA_HUB_COORDS[data.origin];
    const destinationCoords =
      data.destinationCoords || PAN_INDIA_HUB_COORDS[data.destination];

    if (!originCoords || !destinationCoords) {
      return res.status(400).json({
        status: 'error',
        code: 'UNKNOWN_HUB_COORDINATES',
        message: 'Origin or destination coordinates could not be resolved.',
      });
    }

    if (
      originCoords.longitude === destinationCoords.longitude &&
      originCoords.latitude === destinationCoords.latitude
    ) {
      return res.status(400).json({
        status: 'error',
        code: 'SAME_ORIGIN_DESTINATION',
        message: 'Origin and destination must be distinct locations.',
      });
    }

    try {
      const route = await routeFetcher(originCoords, destinationCoords);
      const pricing = calculateMarketPricing({
        origin: data.origin,
        destination: data.destination,
        distanceKm: route.distanceKm,
        durationMinutes: route.durationMinutes,
        vehicleClassId: data.vehicleClassId || '16t_closed',
        cargoWeightKg: data.cargoWeightKg,
        gstMode: data.gstMode || 'rcm_5',
        routeFromCache: route.fromCache,
        fetchedAt: route.fetchedAt,
      });

      return res.json({
        status: 'ok',
        route: {
          distanceKm: route.distanceKm,
          durationMinutes: route.durationMinutes,
          geometry: route.geometry,
          providerUrl: route.providerUrl,
          fromCache: route.fromCache,
        },
        pricing,
      });
    } catch (err) {
      const statusCode = err?.status || 503;
      return res.status(statusCode).json({
        status: 'error',
        code: err?.code || 'PRICING_UNAVAILABLE',
        sourceClassification: 'pricing_unavailable',
        message:
          err?.message ||
          'Road routing or market pricing benchmark is currently unavailable.',
      });
    }
  });

  return router;
}

module.exports = { createPricingRouter };
