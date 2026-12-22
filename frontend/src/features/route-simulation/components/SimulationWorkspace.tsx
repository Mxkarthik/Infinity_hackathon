import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  RefreshCw,
  Repeat2,
  Route as RouteIcon,
} from 'lucide-react';
import {
  DEFAULT_OVERVIEW_CENTER,
  DEFAULT_OVERVIEW_ZOOM,
  MapView,
  type MapLayerVisibility,
} from '@/components/map';
import { Badge, Button, Card, EmptyState, WorkflowPipelineBanner } from '@/components/ui';
import {
  ContributionSummary,
  CostBreakdownChart,
  FinancialComparison,
  FinancialOverview,
} from '@/features/financial-analysis';
import {
  shipmentToDestinationGeoJson,
  shipmentToFreightMarkerGeoJson,
} from '@/features/fleet-allocation/utils/shipmentAdapters';
import { AlternativeStrategyCard } from './AlternativeStrategyCard';
import { ConstraintValidationPanel } from './ConstraintValidationPanel';
import { DecisionExplanationPanel } from './DecisionExplanationPanel';
import { DecisionThresholdPanel } from './DecisionThresholdPanel';
import { FleetAllocationIntelligenceCard } from './FleetAllocationIntelligenceCard';
import { RecommendedStrategyCard } from './RecommendedStrategyCard';
import { ReturnJourneySection } from './ReturnJourneyPlaceholderModal';
import { RevisionComparison } from './RevisionComparison';
import { SimulationHeader } from './SimulationHeader';
import { StrategyComparisonTable } from './StrategyComparisonTable';
import { WhatIfControls } from './WhatIfControls';
import { useSimulation } from '../hooks/useSimulation';

export function SimulationWorkspace() {
  const navigate = useNavigate();
  const [layerVisibility, setLayerVisibility] = useState<MapLayerVisibility>({
    freight: true,
    demand: false,
    vehicles: true,
    routes: true,
  });

  const {
    currentRequest,
    previousResponse,
    currentResponse,
    inspectedStrategy,
    inspectedStrategyId,
    allStrategies,
    status,
    error,
    routingStatus,
    routingResult,
    selectedOsrmRouteId,
    isOutdated,
    revisions,
    fleetAllocationDemo,
    whatIfDraft,
    routeGeoJson,
    vehicleGeoJson,
    focusTarget,
    selectInspectedStrategy,
    selectOsrmRouteId,
    updateWhatIf,
    recalculateFromWhatIf,
    resetToInitialScenario,
    retryRouting,
  } = useSimulation();

  const freightGeoJson = useMemo(
    () =>
      currentRequest
        ? shipmentToFreightMarkerGeoJson(currentRequest.shipment)
        : { type: 'FeatureCollection' as const, features: [] },
    [currentRequest],
  );
  const destinationGeoJson = useMemo(
    () =>
      currentRequest
        ? shipmentToDestinationGeoJson(currentRequest.shipment)
        : { type: 'FeatureCollection' as const, features: [] },
    [currentRequest],
  );

  if (!currentRequest || !currentResponse) {
    return (
      <Card className="p-8">
        <EmptyState
          icon={RouteIcon}
          title="No transportation simulation active"
          description="Select a freight opportunity and click Simulate Transportation Plan inside Fleet Planning to evaluate candidate strategies."
        />
        <div className="mt-4 flex justify-center">
          <Link to="/fleet-planning">
            <Button variant="primary" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Open Fleet Planning
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  const latestRevision = revisions[0] ?? null;

  return (
    <div className="flex flex-col gap-3.5">
      <WorkflowPipelineBanner activeStep="simulate" />

      {/* Header */}
      <SimulationHeader
        request={currentRequest}
        response={currentResponse}
        isOutdated={isOutdated}
        onEditInputs={() => navigate('/fleet-planning')}
      />

      {/* API error banner */}
      {status === 'error' && error ? (
        <Card className="flex flex-wrap items-center justify-between gap-2 border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Simulation error: {error.message}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void recalculateFromWhatIf()}
          >
            Retry
          </Button>
        </Card>
      ) : null}

      {/* Non-success status banner (no_feasible_plan / insufficient_data) */}
      {currentResponse.status !== 'success' ? (
        <Card className="border-[var(--color-orange-200)] bg-[var(--color-orange-50)] px-4 py-3 text-xs text-[var(--color-orange-700)]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold uppercase">
                {currentResponse.status === 'no_feasible_plan'
                  ? 'No feasible transportation strategy'
                  : 'Insufficient simulation data'}
              </p>
              <p className="mt-0.5 text-[var(--text-secondary)]">
                {currentResponse.statusMessage}
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {/* Primary KPI row */}
      {inspectedStrategy ? (
        <FinancialOverview strategy={inspectedStrategy} isOutdated={isOutdated} />
      ) : null}

      {/* Central workspace: ~67% interactive route map / ~33% strategies */}
      <div className="grid grid-cols-1 gap-3.5 xl:h-[520px] xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="flex h-[460px] flex-col gap-2 xl:h-full">
          <MapView
            initialCenter={DEFAULT_OVERVIEW_CENTER}
            initialZoom={DEFAULT_OVERVIEW_ZOOM}
            freightGeoJson={freightGeoJson}
            selectedDestinationGeoJson={destinationGeoJson}
            selectedFreightId={currentRequest.shipment.shipmentId}
            vehicleGeoJson={vehicleGeoJson}
            routeGeoJson={routeGeoJson}
            routeSummaryOverlay={
              inspectedStrategy
                ? {
                    strategyLabel: inspectedStrategy.strategyId,
                    distanceKm: inspectedStrategy.distanceKm,
                    durationMinutes: inspectedStrategy.travelDurationMinutes,
                    expenditureInr: inspectedStrategy.modeledExpenditureInr,
                    contributionInr: inspectedStrategy.estimatedContributionInr,
                    provenanceLabel: inspectedStrategy.isSyntheticMetrics
                      ? 'Synthetic fixture · Not live'
                      : inspectedStrategy.dataProvenance,
                    comparison:
                      previousResponse?.recommendedStrategy &&
                      previousResponse.recommendedStrategy.strategyId !==
                        inspectedStrategy.strategyId
                        ? {
                            previousLabel:
                              previousResponse.recommendedStrategy.strategyId,
                            previousCostInr:
                              previousResponse.recommendedStrategy
                                .modeledExpenditureInr,
                            costDeltaInr:
                              inspectedStrategy.modeledExpenditureInr -
                              previousResponse.recommendedStrategy
                                .modeledExpenditureInr,
                            durationDeltaMinutes:
                              inspectedStrategy.travelDurationMinutes -
                              previousResponse.recommendedStrategy
                                .travelDurationMinutes,
                          }
                        : null,
                  }
                : null
            }
            layerVisibility={layerVisibility}
            focusTarget={focusTarget}
            onToggleLayer={(key) =>
              setLayerVisibility((prev) => ({ ...prev, [key]: !prev[key] }))
            }
            className="flex-1"
          />

          {/* Compact route source status bar separating road geometry from financial fixtures */}
          <Card className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-[11px]">
            {routingStatus === 'loading' ? (
              <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-teal-700)]" aria-hidden="true" />
                Fetching reference driving geometry from OSRM…
              </span>
            ) : routingResult?.status === 'available' ? (
              <div className="flex flex-wrap items-center gap-2">
                {routingResult.routes.map((r) => (
                  <button
                    key={r.routeId}
                    type="button"
                    onClick={() => selectOsrmRouteId(r.routeId)}
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${
                      selectedOsrmRouteId === r.routeId
                        ? 'border-[var(--color-teal-700)] bg-[var(--color-teal-50)] text-[var(--color-teal-700)]'
                        : 'border-[var(--border-default)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {r.label}: {r.distanceKm} km · {r.durationMinutes} min
                  </button>
                ))}
                <Badge variant="warning" className="text-[10px]">
                  Driving profile only · Financial metrics use synthetic fixture
                </Badge>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <span className="text-[var(--color-amber-800)]">
                  {routingResult?.message ??
                    'Verified road geometry unavailable. Displaying origin & destination markers only (no fabricated lines).'}
                </span>
                <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px]" onClick={retryRouting}>
                  Retry routing
                </Button>
              </div>
            )}
          </Card>
        </div>

        {/* Right strategy panel */}
        <div className="flex flex-col gap-2.5 overflow-y-auto pr-0.5 xl:h-full">
          {currentResponse.recommendedStrategy ? (
            <RecommendedStrategyCard
              strategy={currentResponse.recommendedStrategy}
              isInspected={
                inspectedStrategyId === currentResponse.recommendedStrategy.strategyId
              }
              isOutdated={isOutdated}
              onInspect={selectInspectedStrategy}
            />
          ) : null}

          <div className="space-y-2">
            <p className="px-1 text-[11px] font-semibold text-[var(--text-muted)] uppercase">
              Alternative &amp; rejected strategies ({currentResponse.alternatives.length})
            </p>
            {currentResponse.alternatives.map((alt) => (
              <AlternativeStrategyCard
                key={alt.strategyId}
                strategy={alt}
                isInspected={inspectedStrategyId === alt.strategyId}
                onInspect={selectInspectedStrategy}
              />
            ))}
          </div>
        </div>
      </div>

      {/* V24-inspired exact algebraic switching-threshold analysis */}
      <DecisionThresholdPanel
        request={currentRequest}
        response={currentResponse}
      />

      {/* What-if controls */}
      {whatIfDraft ? (
        <WhatIfControls
          values={whatIfDraft}
          isOutdated={isOutdated}
          hasPrevious={Boolean(previousResponse)}
          isRunning={status === 'loading'}
          onChange={updateWhatIf}
          onRecalculate={() => void recalculateFromWhatIf()}
          onResetInitial={() => void resetToInitialScenario()}
          onJumpToComparison={() => {
            document
              .getElementById('revision-comparison')
              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }}
        />
      ) : null}

      {/* Previous vs Revised comparison (shown once a revision exists) */}
      {latestRevision && previousResponse ? (
        <div className="space-y-3.5">
          <RevisionComparison revision={latestRevision} />
          <FinancialComparison previous={previousResponse} revised={currentResponse} />
        </div>
      ) : null}

      {/* Lower financial & explainability analytics */}
      {inspectedStrategy ? (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          <CostBreakdownChart strategy={inspectedStrategy} />
          <ContributionSummary strategy={inspectedStrategy} />
        </div>
      ) : null}

      <StrategyComparisonTable
        strategies={allStrategies}
        recommendedStrategyId={currentResponse.recommendedStrategy?.strategyId ?? null}
        inspectedStrategyId={inspectedStrategyId}
        rejectedCandidates={currentResponse.rejectedCandidates}
        onInspect={selectInspectedStrategy}
      />

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <ConstraintValidationPanel results={currentResponse.constraintResults} />
        {currentResponse.decisionExplanation ? (
          <DecisionExplanationPanel explanation={currentResponse.decisionExplanation} />
        ) : null}
      </div>

      {/* Secondary demo: Multi-lane Fleet Allocation Intelligence */}
      <FleetAllocationIntelligenceCard demo={fleetAllocationDemo} />

      {/* Phase 05 Return Journey Intelligence trigger section */}
      <ReturnJourneySection onOpenModal={() => navigate('/return-journey')} />

      {/* Disclosures & assumptions */}
      <Card className="p-4 text-[11px] text-[var(--text-muted)]">
        <p className="font-semibold text-[var(--text-secondary)]">
          Simulation assumptions &amp; disclosures
        </p>
        <ul className="mt-1 space-y-0.5">
          {currentResponse.assumptions.map((a) => (
            <li key={a.id}>• {a.text}</li>
          ))}
          {currentResponse.warnings.map((w) => (
            <li
              key={w.id}
              className={
                w.severity === 'warning' ? 'text-[var(--color-amber-800)]' : undefined
              }
            >
              • {w.message}
            </li>
          ))}
        </ul>
      </Card>

      {/* Bottom action bar */}
      <Card className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 border-[var(--border-strong)] bg-[var(--surface-card)]/95 px-4 py-2.5 shadow-[var(--shadow-elevated)] backdrop-blur-xs">
        <Button variant="outline" size="sm" onClick={() => navigate('/fleet-planning')}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Edit Planning Inputs
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void recalculateFromWhatIf()}
            disabled={status === 'loading'}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Recalculate Strategy
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/return-journey')}
          >
            <Repeat2 className="h-3.5 w-3.5" aria-hidden="true" />
            Evaluate Return Journey
          </Button>
        </div>
      </Card>

    </div>
  );
}
