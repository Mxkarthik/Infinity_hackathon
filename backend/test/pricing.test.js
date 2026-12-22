const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateMarketPricing } = require('../src/pricing/pricingEngine');
const { createPricingRouter } = require('../src/pricing/pricingRouter');
const express = require('express');
const http = require('node:http');

test('calculateMarketPricing separates operating cost from market price and one-way vs round-trip', () => {
  const result = calculateMarketPricing({
    origin: 'Anakapalli',
    destination: 'Visakhapatnam',
    distanceKm: 48,
    durationMinutes: 65,
    vehicleClassId: '16t_closed',
    cargoWeightKg: 8000,
    gstMode: 'rcm_5',
  });

  assert.equal(result.sourceClassification, 'calculated_market_estimate');
  assert.equal(result.capacityExceeded, false);
  assert.ok(result.oneWay.operatingCostInr > 0);
  assert.ok(result.oneWay.marketPricePreGstInr > result.oneWay.operatingCostInr);
  assert.ok(result.roundTrip.totalMarketPriceInr > result.oneWay.totalMarketPriceInr);
  // Round-trip operating cost is strictly 2x one-way operating cost (no double-counting repositioning)
  assert.equal(result.roundTrip.operatingCostInr, result.oneWay.operatingCostInr * 2);
  assert.equal(result.costBreakdownOneWay.dieselPriceInrPerL, 104.22);
});

test('calculateMarketPricing classifies Shriram Mobility Bulletin trunk corridor as published_market_benchmark', () => {
  const result = calculateMarketPricing({
    origin: 'Delhi NCR',
    destination: 'Mumbai',
    distanceKm: 1415,
    durationMinutes: 1440,
    vehicleClassId: '20t_multi_axle',
    cargoWeightKg: 18000,
    gstMode: 'rcm_5',
  });

  assert.equal(result.sourceClassification, 'published_market_benchmark');
  assert.ok(result.publishedBenchmark);
  assert.deepEqual(result.publishedBenchmark.roundTripRangeInr, [162000, 179000]);
});

test('POST /api/pricing/estimate returns 503 pricing_unavailable when OSRM fails (no fake values)', async () => {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/pricing',
    createPricingRouter({
      fetchOsrmRoadRoute: async () => {
        const err = new Error('Routing unavailable');
        err.code = 'ROUTING_UNAVAILABLE';
        err.status = 503;
        throw err;
      },
    }),
  );

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/pricing/estimate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: 'Mumbai',
        destination: 'Delhi NCR',
        vehicleClassId: '16t_closed',
      }),
    });
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.sourceClassification, 'pricing_unavailable');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
