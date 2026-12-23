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

Copy `.env.example` to `.env` for local overrides. `VITE_API_BASE_URL` is the backend
origin (not an API path); local development can use `http://localhost:4000`. Vercel
builds should set it to `https://infinity-hackathon-1.onrender.com`.

```env
VITE_API_BASE_URL=https://infinity-hackathon-1.onrender.com
VITE_STRATEGY_EXECUTION=backend
VITE_DATA_MODE=mock
VITE_APP_NAME=Fleet AI
VITE_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/positron
VITE_MAP_DARK_STYLE_URL=https://tiles.openfreemap.org/styles/dark
```

- `VITE_DATA_MODE=mock` serves the deterministic synthetic freight dataset (`src/services/mocks/freight.mock.ts`).
- `VITE_DATA_MODE=api` calls `GET {VITE_API_BASE_URL}/api/v1/freights` (provisional endpoint; never silently falls back to mock data on failure).
- `VITE_MAP_STYLE_URL` configures the MapLibre vector style URL.
- Vercel server-side functions require `BACKEND_URL`, `DEMO_ACCESS_EMAIL`,
  `DEMO_ACCESS_PASSWORD`, `DEMO_SESSION_SECRET`, and `STRATEGY_PROXY_TOKEN` as
  server-only environment variables. `ENABLE_DEMO_LOGIN=true` enables the optional
  one-click demo button; leave it unset or false to disable that entry point. Never
  expose credentials or tokens through `VITE_` variables.
- Configure Render `ALLOWED_ORIGINS` with the exact deployed Vercel site origin and
  local development origins. The Vercel demo proxy uses `STRATEGY_PROXY_TOKEN` for
  protected strategy and live-routing endpoints; the browser receives only an
  HttpOnly demo-session cookie and a CSRF token.

In Vercel project settings, set the Root Directory to `frontend`. The
`frontend/vercel.json` file configures the Vite build, `dist` output, and SPA fallback;
the `frontend/api/` handlers provide the same-origin demo authentication and strategy
proxy endpoints.

Configure these Vercel environment variables for the Production environment:

```text
VITE_API_BASE_URL=https://infinity-hackathon-1.onrender.com
VITE_STRATEGY_EXECUTION=backend
VITE_DATA_MODE=mock
BACKEND_URL=https://infinity-hackathon-1.onrender.com
ENABLE_DEMO_LOGIN=true
DEMO_ACCESS_EMAIL=<restricted demo account>
DEMO_ACCESS_PASSWORD=<unique value, at least 16 characters>
DEMO_SESSION_SECRET=<random secret, at least 32 characters>
STRATEGY_PROXY_TOKEN=<random token, at least 32 characters>
```

The one-click option authenticates against the same server-configured restricted demo
account as email/password login. Its signed HttpOnly session and CSRF checks are
unchanged, and the Vercel proxy continues to allow only its existing planning and
voice routes; dispatch routes are not exposed.

Set `ALLOWED_ORIGINS=https://infinity-hackathon-ed1y.vercel.app` and the matching
`STRATEGY_PROXY_TOKEN` in Render. Set `TOMTOM_API_KEY` and `SARVAM_API_KEY` there if
live routing/traffic and voice services are enabled. These changes require a Vercel
redeploy (Vite variables are embedded at build time) and a Render redeploy/restart for
backend environment changes.

In Vercel Firewall, publish per-IP rate limits matching the previous function limits:
10 requests per 15 minutes for `/api/demo-auth` and 120 requests per minute for
`/api/demo-proxy`.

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
