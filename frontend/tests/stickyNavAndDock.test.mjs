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
  const { isNavItemActive } = await server.ssrLoadModule('/src/config/navigation.ts');
  const { isFleetPlanningPath } = await server.ssrLoadModule('/src/stores/useAppStore.ts');
  const { INITIAL_FREIGHT_FILTERS, useFreightStore } = await server.ssrLoadModule(
    '/src/stores/freight.store.ts',
  );
  const { isValidMapAppearance } = await server.ssrLoadModule(
    '/src/components/map/hooks/useMapAppearance.ts',
  );

  console.log('Running sticky horizontal nav & MapControlDock tests...');

  // 1. Active navigation highlighting (incl. Fleet Planning parent workflow on /simulation & /return-journey)
  assert.equal(isNavItemActive('overview', '/dashboard'), true);
  assert.equal(isNavItemActive('overview', '/freight-demand'), false);
  assert.equal(isNavItemActive('freight-demand', '/freight-demand'), true);
  assert.equal(isNavItemActive('fleet-planning', '/fleet-planning'), true);
  assert.equal(isNavItemActive('fleet-planning', '/simulation'), true);
  assert.equal(isNavItemActive('fleet-planning', '/return-journey'), true);
  assert.equal(isNavItemActive('decision-history', '/decision-history'), true);
  assert.equal(isNavItemActive('decision-history', '/simulation'), false);
  console.log('  PASS  1. Active nav highlights Fleet Planning on /fleet-planning, /simulation, and /return-journey');

  // 2. Region focus changes camera request without silently mutating freight filters
  const store = useFreightStore.getState();
  store.resetFilters();
  store.selectFreight('FR-001', false);
  store.setExplorerOpen(true);
  const beforeReqId = useFreightStore.getState().focusRequestId;
  store.setSelectedRegion('Anakapalli');
  let state = useFreightStore.getState();
  assert.equal(state.selectedRegion, 'Anakapalli');
  assert.equal(state.focusKind, 'region');
  assert.equal(state.focusRequestId, beforeReqId + 1);
  assert.deepEqual(state.filters, INITIAL_FREIGHT_FILTERS);
  assert.equal(state.selectedFreightId, 'FR-001');
  assert.equal(state.isExplorerOpen, true);
  console.log('  PASS  2. Dock region selection focuses map without altering freight filters or selection');

  // 3. Layer toggles remain independent of region, selection, and explorer state
  const demandBefore = state.layerVisibility.demand;
  state.toggleLayerVisibility('demand');
  state = useFreightStore.getState();
  assert.equal(state.layerVisibility.demand, !demandBefore);
  assert.equal(state.selectedRegion, 'Anakapalli');
  assert.equal(state.selectedFreightId, 'FR-001');
  assert.equal(state.isExplorerOpen, true);
  console.log('  PASS  3. Layer visibility toggles preserve region, selection, and Freight Explorer state');

  // 4. Map appearance validator strictly accepts 'light' | 'dark'
  assert.equal(isValidMapAppearance('light'), true);
  assert.equal(isValidMapAppearance('dark'), true);
  assert.equal(isValidMapAppearance('invalid'), false);
  console.log('  PASS  4. Map appearance validation restricts values safely to light/dark');

  // 5. AI Advisor remains restricted solely to /fleet-planning
  assert.equal(isFleetPlanningPath('/fleet-planning'), true);
  assert.equal(isFleetPlanningPath('/'), false);
  assert.equal(isFleetPlanningPath('/freight-demand'), false);
  assert.equal(isFleetPlanningPath('/simulation'), false);
  assert.equal(isFleetPlanningPath('/return-journey'), false);
  assert.equal(isFleetPlanningPath('/decision-history'), false);
  console.log('  PASS  5. AI Advisor route restriction remains strictly enforced');

  console.log('\nSticky nav & MapControlDock tests complete: 5/5 passed.');
} finally {
  await server.close();
}
