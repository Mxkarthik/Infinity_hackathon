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
  const { isFleetPlanningPath, useAppStore } = await server.ssrLoadModule(
    '/src/stores/useAppStore.ts',
  );
  const { useFreightStore } = await server.ssrLoadModule('/src/stores/freight.store.ts');
  const { useVoiceStore } = await server.ssrLoadModule('/src/stores/voice.store.ts');

  console.log('Running floating navigation & route-restricted AI Advisor tests...');

  // 1. Strict route guard for AI Advisor visibility
  assert.equal(isFleetPlanningPath('/fleet-planning'), true);
  assert.equal(isFleetPlanningPath('/fleet-planning/'), true);
  assert.equal(isFleetPlanningPath('/fleet-planning?tab=allocation'), true);
  assert.equal(isFleetPlanningPath('/'), false);
  assert.equal(isFleetPlanningPath('/freight-demand'), false);
  assert.equal(isFleetPlanningPath('/simulation'), false);
  assert.equal(isFleetPlanningPath('/return-journey'), false);
  assert.equal(isFleetPlanningPath('/decision-history'), false);
  assert.equal(isFleetPlanningPath('/fleet-planning-other'), false);
  console.log('  PASS  1. isFleetPlanningPath restricts AI Advisor strictly to /fleet-planning');

  // 2. All four independent panel state combinations (left nav vs right Freight Explorer)
  const combos = [
    { navCollapsed: false, explorerOpen: true },
    { navCollapsed: false, explorerOpen: false },
    { navCollapsed: true, explorerOpen: true },
    { navCollapsed: true, explorerOpen: false },
  ];
  useFreightStore.getState().selectFreight('FR-001', false);
  for (const combo of combos) {
    useAppStore.getState().setSidebarCollapsed(combo.navCollapsed);
    useFreightStore.getState().setExplorerOpen(combo.explorerOpen);
    assert.equal(useAppStore.getState().isSidebarCollapsed, combo.navCollapsed);
    assert.equal(useFreightStore.getState().isExplorerOpen, combo.explorerOpen);
    assert.equal(useFreightStore.getState().selectedFreightId, 'FR-001');
  }
  console.log('  PASS  2. Left navigation and right Freight Explorer support all 4 states independently');

  // 3. Toggling nav does not mutate Freight Explorer state or selection
  useFreightStore.getState().setExplorerOpen(true);
  useAppStore.getState().setSidebarCollapsed(true);
  useAppStore.getState().toggleSidebar();
  assert.equal(useAppStore.getState().isSidebarCollapsed, false);
  assert.equal(useFreightStore.getState().isExplorerOpen, true);
  assert.equal(useFreightStore.getState().selectedFreightId, 'FR-001');
  console.log('  PASS  3. Toggling floating navigation preserves Freight Explorer state and selection');

  // 4. Route-change suspension hides advisor, invalidates async generation, drops pending proposal, keeps transcript
  const voice = useVoiceStore.getState();
  voice.openDrawer();
  voice.startSession();
  voice.appendMessage({
    role: 'owner',
    text: 'Check diesel cost',
    languageCode: 'en-IN',
    source: 'text',
    audio: null,
    ttsStatus: 'none',
  });
  voice.setPendingProposalPreview({
    proposalId: 'VP-PENDING',
    sessionId: useVoiceStore.getState().sessionId ?? 's1',
    source: 'text',
    transcript: 'Update allowance to 80 min',
    baseSimulationId: 'SIM-1',
    basePlanningRevision: 0,
    shipmentId: 'FR-001',
    changes: [],
    rejectedFields: [],
    warnings: [],
    interpretationSource: 'deterministic',
    status: 'pending',
    confirmationRequired: true,
    createdAt: new Date().toISOString(),
  });
  useVoiceStore.setState({ status: 'listening', isMinimized: true, isExpanded: true });
  const genBefore = useVoiceStore.getState().sessionGeneration;

  useVoiceStore.getState().suspendForRouteChange();
  const after = useVoiceStore.getState();
  assert.equal(after.isOpen, false);
  assert.equal(after.isMinimized, false);
  assert.equal(after.isExpanded, false);
  assert.ok(after.sessionGeneration > genBefore, 'sessionGeneration must increment to discard stale responses');
  assert.equal(after.pendingProposalPreview, null, 'Unconfirmed pending proposal must clear on route exit');
  assert.equal(after.status, 'ready');
  assert.equal(after.messages.length, 1, 'Conversation transcript preserved in memory');
  console.log('  PASS  4. suspendForRouteChange hides drawer/pill, invalidates in-flight calls, clears pending proposal, keeps transcript');

  // Reset nav collapsed for clean default
  useAppStore.getState().setSidebarCollapsed(true);

  console.log('\nFloating navigation & AI Advisor route restriction tests complete: 4/4 passed.');
} finally {
  await server.close();
}
