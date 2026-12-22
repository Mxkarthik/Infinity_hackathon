# Fleet AI — Frontend

*Every Mile. Optimized.* — *Human Expertise. AI Intelligence. Mathematical Precision.*

Modular React + TypeScript frontend for **Fleet AI**, an AI-powered linehaul transportation and fleet optimization platform covering **Anakapalli**, **Visakhapatnam**, and **Hyderabad**.

> **Current phase:** **Phase 02 — Interactive Map & Freight Demand Visualization**. Fleet allocation optimization, route simulation, financial recalculation, and voice AI integration remain pending subsequent phases.

## Technology Stack

- **React 19** & **TypeScript** (strict mode)
- **Vite** & **Tailwind CSS v4** (reusable CSS tokens in `src/styles/tokens.css`)
- **MapLibre GL JS** (`openfreemap` Liberty vector basemap + OpenStreetMap attribution)
- **GeoJSON** sources & layers (with freight marker clustering & highlight layers)
- **React Router**, **Zustand**, **Lucide React**, **Recharts**

## Environment Configuration

Copy `.env.example` to `.env` for local overrides:

```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
VITE_DATA_MODE=mock
VITE_APP_NAME=Fleet AI
VITE_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/positron
VITE_MAP_DARK_STYLE_URL=https://tiles.openfreemap.org/styles/dark
```

- `VITE_DATA_MODE=mock` serves the deterministic synthetic freight dataset (`src/services/mocks/freight.mock.ts`).
- `VITE_DATA_MODE=api` calls `GET {VITE_API_BASE_URL}/freights` (provisional endpoint; never silently falls back to mock data on failure).
- `VITE_MAP_STYLE_URL` configures the MapLibre vector style URL.

## Key Phase 02 Modules

```text
frontend/src/
├── components/map/
│   ├── MapView.tsx            # Independent reusable MapLibre component
│   ├── MapControls.tsx        # Region pills, layer toggles, zoom/reset/fullscreen/legend
│   ├── MapLegend.tsx          # Marker status & illustrative demand legend
│   ├── MapLoadingState.tsx    # Async style load indicator
│   ├── MapErrorState.tsx      # Error overlay with retry action
│   ├── hooks/useMap.ts        # Single-init MapLibre lifecycle + ResizeObserver
│   ├── layers/                # FreightLayer, DemandLayer, VehicleLayer, RouteLayer
│   ├── utils/geojson.ts       # Validation, FeatureCollection builders & bounds
│   ├── map.config.ts          # Regions, color semantics, source/layer IDs
│   └── map.types.ts           # Strict TypeScript map contracts
├── features/freight-demand/
│   ├── components/            # KPI strip, filters, details card, panel, demand summary
│   └── hooks/useFreightData.ts
├── services/
│   ├── api/freight.api.ts     # Interchangeable mock/HTTP service (GET /api/v1/freights)
│   └── mocks/freight.mock.ts  # Deterministic 6-record demo dataset (FR-001 locked)
└── stores/freight.store.ts    # Zustand store + pure derived selectors
```

## Available Scripts

Run inside `frontend/`:

```bash
npm run dev        # Start Vite dev server
npm run typecheck  # Strict TypeScript check
npm run lint       # ESLint check
npm run build      # Type-check and production build
npm run preview    # Preview production bundle
```
