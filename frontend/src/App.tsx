import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout';
import { ErrorBoundary } from '@/components/ui';
import { Dashboard } from '@/pages/Dashboard';
import { DecisionHistory } from '@/pages/DecisionHistory';
import { FleetPlanning } from '@/pages/FleetPlanning';
import { FreightDemand } from '@/pages/FreightDemand';
import { ReturnJourney } from '@/pages/ReturnJourney';
import { Simulation } from '@/pages/Simulation';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="freight-demand" element={<FreightDemand />} />
            <Route path="fleet-planning" element={<FleetPlanning />} />
            <Route path="simulation" element={<Simulation />} />
            <Route path="return-journey" element={<ReturnJourney />} />
            <Route path="decision-history" element={<DecisionHistory />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
