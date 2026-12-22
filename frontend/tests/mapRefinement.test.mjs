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

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

try {
  const { appConfig } = await server.ssrLoadModule('/src/config/app.config.ts');
  const { envConfig } = await server.ssrLoadModule('/src/config/env.ts');
  const {
    DEFAULT_MAP_DARK_STYLE_URL,
    DEFAULT_MAP_STYLE_URL,
    FREIGHT_SELECTED_COLOR,
    FREIGHT_STATUS_COLORS,
    getMapStyleUrlForTheme,
    REGION_DEFINITIONS,
  } = await server.ssrLoadModule('/src/components/map/map.config.ts');
  const {
    MAP_FOUNDATION_TOKENS,
    MAP_OPERATIONAL_COLORS,
  } = await server.ssrLoadModule('/src/components/map/theme/mapTheme.tokens.ts');
  const {
    isValidMapAppearance,
    readStoredMapAppearance,
  } = await server.ssrLoadModule('/src/components/map/hooks/useMapAppearance.ts');
  const { applyBasemapThemeOverrides } = await server.ssrLoadModule(
    '/src/components/map/utils/basemapStyle.ts',
  );

  console.log('Running Fleet AI map refinement, tokens & appearance tests...');

  test('1. Official product name is exact "Fleet AI" with taglines', () => {
    assert.equal(envConfig.appName, 'Fleet AI');
    assert.equal(appConfig.name, 'Fleet AI');
    assert.equal(appConfig.tagline, 'Every Mile. Optimized.');
    assert.equal(
      appConfig.secondaryTagline,
      'Human Expertise. AI Intelligence. Mathematical Precision.',
    );
  });

  test('2. Map default is OpenFreeMap Positron light with Dark style toggle URL', () => {
    assert.equal(DEFAULT_MAP_STYLE_URL, 'https://tiles.openfreemap.org/styles/positron');
    assert.equal(DEFAULT_MAP_DARK_STYLE_URL, 'https://tiles.openfreemap.org/styles/dark');
    assert.equal(getMapStyleUrlForTheme('light'), DEFAULT_MAP_STYLE_URL);
    assert.equal(getMapStyleUrlForTheme('dark'), DEFAULT_MAP_DARK_STYLE_URL);
  });

  test('3. Centralized Fleet AI map foundation & operational color tokens match spec', () => {
    assert.equal(MAP_FOUNDATION_TOKENS.light.land, '#F1F4F2');
    assert.equal(MAP_FOUNDATION_TOKENS.light.water, '#D6E7EF');
    assert.equal(MAP_FOUNDATION_TOKENS.dark.land, '#111C2B');
    assert.equal(MAP_FOUNDATION_TOKENS.dark.water, '#0B1422');
    assert.equal(MAP_OPERATIONAL_COLORS.selectedRouteLight, '#0D9488');
    assert.equal(MAP_OPERATIONAL_COLORS.selectedRouteDark, '#2DD4BF');
    assert.equal(MAP_OPERATIONAL_COLORS.alternativeRoute, '#64748B');
    assert.equal(MAP_OPERATIONAL_COLORS.returnRoute, '#8B5CF6');
    assert.equal(MAP_OPERATIONAL_COLORS.vehicleAvailable, '#16A34A');
    assert.equal(MAP_OPERATIONAL_COLORS.vehicleInTransit, '#2563EB');
    assert.equal(FREIGHT_STATUS_COLORS.confirmed, '#059669');
    assert.equal(FREIGHT_STATUS_COLORS.available, '#2563eb');
    assert.equal(FREIGHT_STATUS_COLORS.unconfirmed, '#d97706');
    assert.equal(FREIGHT_STATUS_COLORS.unavailable, '#64748b');
    assert.equal(FREIGHT_SELECTED_COLOR, '#0d9488');
  });

  test('4. Map appearance validator rejects invalid values and defaults safely to light', () => {
    assert.equal(isValidMapAppearance('light'), true);
    assert.equal(isValidMapAppearance('dark'), true);
    assert.equal(isValidMapAppearance('neon'), false);
    assert.equal(isValidMapAppearance(null), false);
    assert.equal(isValidMapAppearance(undefined), false);
    assert.equal(readStoredMapAppearance(), 'light');
  });

  test('5. Operational regions include Anakapalli, Visakhapatnam (Vizag), Hyderabad', () => {
    const ids = REGION_DEFINITIONS.map((r) => r.id);
    assert.deepEqual(ids, ['all', 'Anakapalli', 'Visakhapatnam', 'Hyderabad']);
  });

  test('6. applyBasemapThemeOverrides applies Fleet AI tokens safely without blind layer IDs', () => {
    const paintCalls = [];
    const layoutCalls = [];
    const zoomCalls = [];
    const presentLayers = new Set([
      'background',
      'water',
      'highway_motorway_inner',
      'highway-name-minor',
      'label_other',
    ]);
    const mockMap = {
      getStyle: () => ({ layers: [] }),
      getLayer: (id) => (presentLayers.has(id) ? { id, maxzoom: 24 } : undefined),
      setPaintProperty: (id, prop, val) => paintCalls.push({ id, prop, val }),
      setLayoutProperty: (id, prop, val) => layoutCalls.push({ id, prop, val }),
      setLayerZoomRange: (id, min, max) => zoomCalls.push({ id, min, max }),
    };

    applyBasemapThemeOverrides(mockMap, 'light');
    assert.ok(paintCalls.some((c) => c.id === 'background' && c.val === '#F1F4F2'));
    assert.ok(paintCalls.some((c) => c.id === 'water' && c.val === '#D6E7EF'));
    assert.ok(paintCalls.some((c) => c.id === 'highway_motorway_inner' && c.val === '#FFFFFF'));
    assert.ok(layoutCalls.some((c) => c.id === 'highway-name-minor' && c.val === 'none'));
    assert.ok(zoomCalls.some((c) => c.id === 'label_other' && c.min === 12));
    assert.ok(!paintCalls.some((c) => c.id === 'nonexistent_layer'));
    assert.ok(!paintCalls.some((c) => c.id === 'place_city'));

    const darkPaintCalls = [];
    const darkLayers = new Set(['background', 'water', 'place_city']);
    applyBasemapThemeOverrides(
      {
        getStyle: () => ({ layers: [] }),
        getLayer: (id) => (darkLayers.has(id) ? { id, maxzoom: 24 } : undefined),
        setPaintProperty: (id, prop, val) => darkPaintCalls.push({ id, prop, val }),
        setLayoutProperty: () => {},
        setLayerZoomRange: () => {},
      },
      'dark',
    );
    assert.ok(darkPaintCalls.some((c) => c.id === 'background' && c.val === '#111C2B'));
    assert.ok(darkPaintCalls.some((c) => c.id === 'water' && c.val === '#0B1422'));
    assert.ok(darkPaintCalls.some((c) => c.id === 'place_city' && c.val === '#CBD5E1'));
  });

  console.log(`\nFleet AI map refinement tests complete: ${passed}/6 passed.`);
} finally {
  await server.close();
}
