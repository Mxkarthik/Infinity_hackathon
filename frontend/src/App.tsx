import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout';
import { ErrorBoundary } from '@/components/ui';
import { Dashboard } from '@/pages/Dashboard';
import { DecisionHistory } from '@/pages/DecisionHistory';
import { FleetPlanning } from '@/pages/FleetPlanning';
import { FreightDemand } from '@/pages/FreightDemand';
import { LandingPage } from '@/pages/LandingPage';
import { ReturnJourney } from '@/pages/ReturnJourney';
import { Simulation } from '@/pages/Simulation';
import { useAuthStore } from '@/stores';

function RequireDemoAuth({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function PublicLandingRoute() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  return <LandingPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<PublicLandingRoute />} />
          <Route path="/landing-preview" element={<Navigate to="/" replace />} />
          <Route
            element={
              <RequireDemoAuth>
                <AppLayout />
              </RequireDemoAuth>
            }
          >
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="freight-demand" element={<FreightDemand />} />
            <Route path="fleet-planning" element={<FleetPlanning />} />
            <Route path="simulation" element={<Simulation />} />
            <Route path="return-journey" element={<ReturnJourney />} />
            <Route path="decision-history" element={<DecisionHistory />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
