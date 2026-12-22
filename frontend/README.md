# VahaniQ — Frontend (Phase 01 Foundation)

Modular, production-oriented frontend foundation for an AI-powered freight transportation and fleet optimization platform covering the **Anakapalli**, **Visakhapatnam**, and **Hyderabad** logistics corridors.

> **Scope notice:** This repository is currently at **Phase 01: Frontend Foundation only**. Maps, live freight opportunities, route simulation, financial calculations, and voice AI integration are intentionally structural placeholders ready for backend integration in later phases.

## Technology Stack

- **React 19** & **TypeScript** (strict mode)
- **Vite** (build & dev server)
- **Tailwind CSS v4** with reusable CSS design tokens (`src/styles/tokens.css`)
- **React Router** (client-side routing)
- **Zustand** (shared UI / shell state)
- **MapLibre GL JS** (installed for Phase 02+ corridor mapping)
- **Recharts** (installed for Phase 02+ financial visualization)
- **Lucide React** (UI iconography)

## Environment Configuration

Copy `.env.example` to `.env` when configuring local overrides:

```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
VITE_DATA_MODE=mock
VITE_APP_NAME=VahaniQ
```

- `VITE_API_BASE_URL` is a configurable placeholder endpoint for the future backend API.
- `VITE_DATA_MODE` toggles between `mock` (default, displays **Demo Mode**) and `api`.

## Folder Structure & Module Responsibilities

```text
frontend/
├── public/                 # Static public assets
├── src/
│   ├── assets/             # Bundled media & graphics
│   ├── components/
│   │   ├── layout/         # Persistent AppLayout, collapsible Sidebar, and Header
│   │   ├── map/            # Map canvas placeholder (MapLibre GL JS ready)
│   │   └── ui/             # Reusable primitives (Button, Badge, Card, EmptyState, ErrorBoundary)
│   ├── config/             # Environment, brand, and navigation metadata
│   ├── features/           # Domain-isolated feature modules
│   │   ├── freight-demand/
│   │   ├── fleet-allocation/
│   │   ├── route-simulation/
│   │   ├── financial-analysis/
│   │   ├── return-loads/
│   │   └── voice-agent/
│   ├── hooks/              # Shared React hooks
│   ├── pages/              # Route-level page compositions
│   ├── services/
│   │   ├── api/            # HTTP transport client, contracts & adapter factory
│   │   └── mocks/          # Phase 01 empty mock adapter stub
│   ├── stores/             # Zustand application shell store
│   ├── styles/             # Design tokens and Tailwind v4 theme setup
│   ├── types/              # Shared strict TypeScript domain & API interfaces
│   └── utils/              # Class merging and neutral placeholder formatters
```

## Available Scripts

Run all commands from inside `frontend/`:

```bash
npm run dev        # Start the Vite development server
npm run typecheck  # Run strict TypeScript type checks
npm run build      # Type-check and create production bundle in dist/
npm run lint       # Run ESLint across the codebase
npm run preview    # Preview the production build locally
```
