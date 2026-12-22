import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const viteEntry = pathToFileURL(
  path.join(frontendDir, 'node_modules/vite/dist/node/index.js'),
).href;

const { createServer } = await import(viteEntry);
const server = await createServer({
  root: frontendDir,
  logLevel: 'error',
  server: { middlewareMode: true },
  appType: 'custom',
});

try {
  const { isPortDestination } = await server.ssrLoadModule(
    '/src/features/fleet-planning/visualization/truckPreviewSvg.ts',
  );
  const {
    buildStationaryTruckPlacements,
    isAssistantVisibleForSimulation,
    resolveActiveDistanceKm,
    shouldBlockDuplicateSimulation,
  } = await server.ssrLoadModule(
    '/src/features/fleet-planning/planningWorkspace.utils.ts',
  );
  const { MOCK_FREIGHT_OPPORTUNITIES } = await server.ssrLoadModule(
    '/src/services/mocks/freight.mock.ts',
  );

  console.log('Running Fleet Planning workspace verification tests...');

  // 1. Genuine port detection (Visakhapatnam/Vizag/Kakinada/Chennai only)
  assert.equal(isPortDestination('Visakhapatnam'), true);
  assert.equal(isPortDestination('Vizag Port'), true);
  assert.equal(isPortDestination('Kakinada'), true);
  assert.equal(isPortDestination('Chennai'), true);
  assert.equal(isPortDestination('Anakapalli'), false);
  assert.equal(isPortDestination('Hyderabad'), false);
  console.log('  PASS  1. Port destination detection restricts gantry crane to genuine ports');

  // 2. Contextual Assistant visibility strictly post-simulation success
  assert.equal(
    isAssistantVisibleForSimulation({
      simulationStatus: 'idle',
      responseStatus: null,
      isDismissed: false,
    }),
    false,
  );
  assert.equal(
    isAssistantVisibleForSimulation({
      simulationStatus: 'loading',
      responseStatus: null,
      isDismissed: false,
    }),
    false,
  );
  assert.equal(
    isAssistantVisibleForSimulation({
      simulationStatus: 'error',
      responseStatus: null,
      isDismissed: false,
    }),
    false,
  );
  assert.equal(
    isAssistantVisibleForSimulation({
      simulationStatus: 'success',
      responseStatus: 'no_feasible_plan',
      isDismissed: false,
    }),
    false,
  );
  assert.equal(
    isAssistantVisibleForSimulation({
      simulationStatus: 'success',
      responseStatus: 'success',
      isDismissed: false,
    }),
    true,
  );
  assert.equal(
    isAssistantVisibleForSimulation({
      simulationStatus: 'success',
      responseStatus: 'success',
      isDismissed: true,
    }),
    false,
  );
  console.log('  PASS  2. Fleet Assistant opens strictly after valid successful simulation unless dismissed');

  // 3. Duplicate submission guard
  assert.equal(shouldBlockDuplicateSimulation('loading'), true);
  assert.equal(shouldBlockDuplicateSimulation('idle'), false);
  assert.equal(shouldBlockDuplicateSimulation('success'), false);
  assert.equal(shouldBlockDuplicateSimulation('error'), false);
  console.log('  PASS  3. Duplicate simulation submission guard blocks overlapping runs');

  // 4. Stationary 3D truck count strictly equals 1 (origin only — never duplicate destination truck)
  const fr001 = MOCK_FREIGHT_OPPORTUNITIES.find((f) => f.id === 'FR-001');
  assert.ok(fr001, 'FR-001 fixture must exist');
  const origin = [fr001.originCoordinates.longitude, fr001.originCoordinates.latitude];
  const dest = [fr001.destinationCoordinates.longitude, fr001.destinationCoordinates.latitude];
  const placements = buildStationaryTruckPlacements(origin, dest);
  assert.equal(placements.length, 1, 'Selected-trip map must render strictly ONE origin truck');
  assert.equal(placements[0].id, 'truck-origin');
  assert.deepEqual(placements[0].coordinates, origin);
  assert.ok(placements[0].headingDeg > 0 && placements[0].headingDeg < 180);
  assert.equal(buildStationaryTruckPlacements(null, dest).length, 0);
  console.log('  PASS  4. Exactly ONE stationary 3D truck renders at real FR-001 origin (no destination duplicate)');

  // 5. Real distance resolution never fabricates values when no simulation/OSRM exists
  assert.equal(resolveActiveDistanceKm(null, null, null), null);
  assert.equal(
    resolveActiveDistanceKm(
      { distanceKm: 40 },
      { status: 'available', routes: [{ routeId: 'OSRM-1', distanceKm: 42.3 }] },
      'OSRM-1',
    ),
    40,
  );
  assert.equal(
    resolveActiveDistanceKm(
      null,
      { status: 'available', routes: [{ routeId: 'OSRM-1', distanceKm: 42.3 }] },
      'OSRM-1',
    ),
    42.3,
  );
  console.log('  PASS  5. Corridor distance strictly sources from evaluator or genuine OSRM response');

  // 6. Verify zero hardcoded reference figures inside new Fleet Planning components
  const componentDir = path.join(frontendDir, 'src/features/fleet-planning/components');
  const files = fs.readdirSync(componentDir).filter((f) => f.endsWith('.tsx'));
  const forbidden = ['48 km', '₹8,800', '28°C', '₹45,000', '₹22,000', '₹23,000', '51.11%'];
  for (const file of files) {
    const content = fs.readFileSync(path.join(componentDir, file), 'utf8');
    for (const token of forbidden) {
      assert.equal(
        content.includes(token),
        false,
        `${file} must not contain hardcoded reference value "${token}"`,
      );
    }
  }
  console.log('  PASS  6. Zero hardcoded reference numbers across Fleet Planning components');

  console.log('\nFleet Planning workspace tests complete: 6/6 passed.');
} finally {
  await server.close();
}
