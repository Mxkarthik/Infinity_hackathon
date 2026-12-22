import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

const read = (relPath) => fs.readFileSync(path.join(root, relPath), 'utf8');

// 1. Verify all 5 baked 3D truck WebP sprites exist and are non-empty
const truckAssets = [
  'public/assets/trucks/truck-confirmed.webp',
  'public/assets/trucks/truck-available.webp',
  'public/assets/trucks/truck-unconfirmed.webp',
  'public/assets/trucks/truck-selected.webp',
  'public/assets/trucks/truck-cluster.webp',
];
for (const asset of truckAssets) {
  const full = path.join(root, asset);
  assert.equal(fs.existsSync(full), true, `Missing 3D truck sprite: ${asset}`);
  const stat = fs.statSync(full);
  assert.ok(stat.size > 2000, `Truck sprite too small (${stat.size} B): ${asset}`);
}

// 2. Verify Pan-India simulated freight dataset covers all 6 regions & stays separate from pilot mock
const panIndiaMock = read('src/services/mocks/panIndiaFreight.mock.ts');
const pilotMock = read('src/services/mocks/freight.mock.ts');

assert.ok(
  panIndiaMock.includes('PAN_INDIA_SIMULATED_FREIGHTS'),
  'Expected PAN_INDIA_SIMULATED_FREIGHTS export',
);
assert.ok(
  !pilotMock.includes('IN-101'),
  'Pilot MOCK_FREIGHT_OPPORTUNITIES must not include nationwide simulated entries',
);

const expectedHubCities = [
  'Delhi NCR',
  'Jaipur',
  'Mumbai',
  'Ahmedabad',
  'Bengaluru',
  'Chennai',
  'Kolkata',
  'Bhubaneswar',
  'Nagpur',
  'Indore',
  'Guwahati',
  'Siliguri',
];
for (const city of expectedHubCities) {
  assert.ok(
    panIndiaMock.includes(city),
    `Expected nationwide hub city ${city} in panIndiaFreight.mock.ts`,
  );
}
assert.ok(
  panIndiaMock.includes('Market-Benchmarked Pan-India Network'),
  'Nationwide entries must be clearly labeled as market-benchmarked',
);

// 3. Verify Pan-India region definitions preserve pilot REGION_DEFINITIONS separately
const pilotConfig = read('src/components/map/map.config.ts');
assert.ok(
  pilotConfig.includes("label: 'All Regions'"),
  'Pilot REGION_DEFINITIONS must remain intact for mapRefinement.test.mjs',
);

const panIndiaRegions = read('src/components/map/panIndiaRegions.ts');
assert.ok(
  panIndiaRegions.includes("label: 'All India'"),
  'Pan-India region selector must replace All Regions with All India',
);
for (const group of [
  'National',
  'Pilot Corridor',
  'North India',
  'West India',
  'South India',
  'East India',
  'Central India',
  'Northeast India',
]) {
  assert.ok(
    panIndiaRegions.includes(group),
    `Expected geographical group "${group}" in panIndiaRegions.ts`,
  );
}
for (const pilotHub of ['Anakapalli', 'Visakhapatnam', 'Hyderabad']) {
  assert.ok(
    panIndiaRegions.includes(pilotHub),
    `Expected pilot hub "${pilotHub}" retained in panIndiaRegions.ts`,
  );
}

// 4. Verify FreightLayer supports truck3d + zoom-aware clustering + composite circular sprites
const freightLayer = read('src/components/map/layers/FreightLayer.tsx');
const truckIcons = read('src/components/map/utils/truckMarkerIcons.ts');
assert.ok(
  freightLayer.includes("markerVariant = 'badge'"),
  'FreightLayer should default to badge so other pages are preserved',
);
assert.ok(
  freightLayer.includes("markerVariant === 'truck3d' ? 9 : 12"),
  'FreightLayer should apply zoom-aware clustering for truck3d',
);
assert.ok(
  truckIcons.includes('fleetai-truck3d-confirmed') &&
    truckIcons.includes('fleetai-truck3d-available') &&
    truckIcons.includes('fleetai-truck3d-unconfirmed') &&
    truckIcons.includes('fleetai-truck3d-cluster') &&
    truckIcons.includes('fleetai-truck3d-count-badge'),
  'truckMarkerIcons.ts must register all 3D truck circular sprite IDs',
);

// 5. Verify Dashboard Overview wires Pan-India + truck3d + searchableRegions without touching KPI source
const dashboard = read('src/pages/Dashboard.tsx');
assert.ok(
  dashboard.includes("useFreightData('india')"),
  'Dashboard must pass india viewportMode to useFreightData',
);
assert.ok(
  dashboard.includes('freightMarkerVariant="truck3d"') &&
    dashboard.includes('searchableRegions') &&
    dashboard.includes('PAN_INDIA_REGION_DEFINITIONS'),
  'Dashboard MapView must opt into truck3d markers, searchableRegions, and PAN_INDIA_REGION_DEFINITIONS',
);
assert.ok(
  dashboard.includes('summary={kpiSummary}') &&
    dashboard.includes('filteredSummary={filteredKpiSummary}'),
  'FreightKpiStrip must remain bound strictly to pilot kpiSummary / filteredKpiSummary',
);

// 6. Verify MapControlDock supports searchable & grouped regions
const dock = read('src/components/map/MapControlDock.tsx');
assert.ok(
  dock.includes('searchableRegions = false') &&
    dock.includes('Search city or region...'),
  'MapControlDock must support opt-in searchable city/region selector',
);

console.log('panIndiaOverview.test.mjs: all assertions passed');
