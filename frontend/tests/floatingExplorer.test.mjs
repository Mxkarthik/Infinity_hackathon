import assert from 'node:assert/strict';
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
  const {
    hasActiveFilters,
    INITIAL_FREIGHT_FILTERS,
    selectFilteredFreightOpportunities,
    useFreightStore,
  } = await server.ssrLoadModule('/src/stores/freight.store.ts');
  const { MOCK_FREIGHT_OPPORTUNITIES } = await server.ssrLoadModule(
    '/src/services/mocks/freight.mock.ts',
  );

  console.log('Running Floating Freight Explorer tests...');

  // 1. Search filters by ID, cargo category, origin, destination (case-insensitive)
  const byId = selectFilteredFreightOpportunities(MOCK_FREIGHT_OPPORTUNITIES, {
    ...INITIAL_FREIGHT_FILTERS,
    searchQuery: '  fr-003 ',
  });
  assert.deepEqual(byId.map((f) => f.id), ['FR-003']);

  const byCategory = selectFilteredFreightOpportunities(MOCK_FREIGHT_OPPORTUNITIES, {
    ...INITIAL_FREIGHT_FILTERS,
    searchQuery: 'industrial',
  });
  assert.ok(byCategory.length >= 1);
  assert.ok(byCategory.every((f) => f.cargoCategory.toLowerCase().includes('industrial')));

  const byCity = selectFilteredFreightOpportunities(MOCK_FREIGHT_OPPORTUNITIES, {
    ...INITIAL_FREIGHT_FILTERS,
    searchQuery: 'hyderabad',
  });
  assert.ok(byCity.length >= 1);
  assert.ok(byCity.every((f) => f.origin === 'Hyderabad' || f.destination === 'Hyderabad'));
  console.log('  PASS  1. Local search filters by ID, cargo category, origin, and destination');

  // 2. hasActiveFilters tracks searchQuery and ignores whitespace
  assert.equal(hasActiveFilters(INITIAL_FREIGHT_FILTERS), false);
  assert.equal(hasActiveFilters({ ...INITIAL_FREIGHT_FILTERS, searchQuery: '   ' }), false);
  assert.equal(hasActiveFilters({ ...INITIAL_FREIGHT_FILTERS, searchQuery: 'vizag' }), true);
  console.log('  PASS  2. hasActiveFilters accurately tracks non-empty search queries');

  // 3. Combined quick status pill + search returns disjoint empty list cleanly
  const combined = selectFilteredFreightOpportunities(MOCK_FREIGHT_OPPORTUNITIES, {
    ...INITIAL_FREIGHT_FILTERS,
    availabilityStatus: 'confirmed',
    searchQuery: 'FR-003',
  });
  assert.equal(combined.length, 0);
  console.log('  PASS  3. Disjoint status + search returns empty list without stale fallback');

  // 4. Collapsing and expanding Freight Explorer preserves selected freight, filters, and region
  const store = useFreightStore.getState();
  store.selectFreight('FR-001', false);
  store.updateFilters({ availabilityStatus: 'confirmed', searchQuery: 'anakapalli' });
  store.setSelectedRegion('Anakapalli');
  store.setExplorerOpen(false);
  let state = useFreightStore.getState();
  assert.equal(state.isExplorerOpen, false);
  assert.equal(state.selectedFreightId, 'FR-001');
  assert.equal(state.filters.availabilityStatus, 'confirmed');
  assert.equal(state.filters.searchQuery, 'anakapalli');
  assert.equal(state.selectedRegion, 'Anakapalli');

  state.toggleExplorerOpen();
  state = useFreightStore.getState();
  assert.equal(state.isExplorerOpen, true);
  assert.equal(state.selectedFreightId, 'FR-001');
  console.log('  PASS  4. Collapsing/expanding panel preserves selection, filters, and region');

  // 5. resetFilters clears searchQuery cleanly
  state.resetFilters();
  state = useFreightStore.getState();
  assert.equal(state.filters.searchQuery, '');
  assert.equal(hasActiveFilters(state.filters), false);
  console.log('  PASS  5. resetFilters clears searchQuery and all structured filters');

  console.log('\nFloating Freight Explorer tests complete: 5/5 passed.');
} finally {
  await server.close();
}
