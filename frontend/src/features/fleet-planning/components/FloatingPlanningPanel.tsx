import { PAN_INDIA_REGION_DEFINITIONS } from '@/components/map/panIndiaRegions';
import { useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react';
import { DemandValidationPanel } from '@/features/freight-demand';
import { DriverAvailabilityPanel } from '@/features/fleet-allocation/components/DriverAvailabilityPanel';
import { OperationalCostForm } from '@/features/fleet-allocation/components/OperationalCostForm';
import { PlanningConstraintsForm } from '@/features/fleet-allocation/components/PlanningConstraintsForm';
import { VehicleSelectionPanel } from '@/features/fleet-allocation/components/VehicleSelectionPanel';
import type {
  DriverRecord,
  OperationalCostInput,
  PlanningConstraints,
  PlanningUpdateProposal,
  PlanningValidationResult,
  ShipmentInput,
  ShipmentInputMode,
  VehicleEligibilityAssessment,
  VehicleSelectionMode,
} from '@/features/fleet-allocation/types/planning.types';
import type { FreightOpportunity } from '@/types';
import { cn } from '@/utils';

const CARGO_CATEGORIES = [
  'Industrial goods',
  'FMCG',
  'Pharmaceuticals',
  'Agricultural produce',
  'Auto components',
  'Steel & construction',
] as const;

export interface FloatingPlanningPanelProps {
  shipmentInputMode: ShipmentInputMode;
  shipment: ShipmentInput;
  availableFreights: readonly FreightOpportunity[];
  forecastLaneDemandKg: number;
  assessments: readonly VehicleEligibilityAssessment[];
  drivers: readonly DriverRecord[];
  selectedAssessmentForUtil: VehicleEligibilityAssessment | null;
  focusedVehicleId: string | null;
  operationalCosts: OperationalCostInput;
  constraints: PlanningConstraints;
  pendingProposals: readonly PlanningUpdateProposal[];
  pickingTarget: 'origin' | 'destination' | null;
  validation: PlanningValidationResult | null;
  isSimulating: boolean;
  fleetStatus: 'idle' | 'loading' | 'success' | 'error';
  onModeChange: (mode: ShipmentInputMode) => void;
  onSelectExistingFreight: (freight: FreightOpportunity) => void;
  onUpdateShipment: (partial: Partial<ShipmentInput>) => void;
  onToggleMapPicker: (target: 'origin' | 'destination' | null) => void;
  onForecastChange: (valueKg: number) => void;
  onChangeSelectionMode: (mode: VehicleSelectionMode) => void;
  onTogglePinVehicle: (vehicleId: string) => void;
  onFocusVehicle: (vehicleId: string) => void;
  onUpdateOperationalCosts: (partial: Partial<OperationalCostInput>) => void;
  onUpdateHardConstraints: (
    partial: Partial<PlanningConstraints['hardConstraints']>,
  ) => void;
  onUpdatePreferences: (partial: Partial<PlanningConstraints['preferences']>) => void;
  onConfirmProposal: (id: string) => void;
  onRejectProposal: (id: string) => void;
  onRunSimulation: () => void;
}

const fieldClass =
  'h-9 w-full rounded-[10px] border border-white/80 bg-white/80 px-2.5 text-[13px] font-medium text-[#10242d] shadow-[inset_0_1px_2px_rgba(15,49,58,0.04)] focus:border-[#087568] focus:bg-white focus:outline-none';

/**
 * Compact glassmorphic left Planning Workspace panel using progressive disclosure:
 * - Primary freight / shipment inputs + Run Simulation stay crisp & visible immediately
 * - Demand Validation, Vehicle Selection, Drivers, Costs, and Constraints live inside
 *   expandable "Advanced Constraints" drawers so zero Phase 03 capabilities are lost.
 */
export function FloatingPlanningPanel({
  shipmentInputMode,
  shipment,
  availableFreights,
  forecastLaneDemandKg,
  assessments,
  drivers,
  selectedAssessmentForUtil,
  focusedVehicleId,
  operationalCosts,
  constraints,
  pendingProposals,
  pickingTarget,
  validation,
  isSimulating,
  fleetStatus,
  onModeChange,
  onSelectExistingFreight,
  onUpdateShipment,
  onToggleMapPicker,
  onForecastChange,
  onChangeSelectionMode,
  onTogglePinVehicle,
  onFocusVehicle,
  onUpdateOperationalCosts,
  onUpdateHardConstraints,
  onUpdatePreferences,
  onConfirmProposal,
  onRejectProposal,
  onRunSimulation,
}: FloatingPlanningPanelProps) {
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const errorIssues = validation?.blockingErrors ?? [];
  const hubs = PAN_INDIA_REGION_DEFINITIONS.filter(h=>h.zoom>=9);
  function updateLocation(role:'origin'|'destination',name:string) {
    const match=hubs.find(h=>[h.id,h.label,h.shortLabel].some(v=>v.toLowerCase()===name.trim().toLowerCase()));
    const coordinates=match ? {longitude:match.center[0],latitude:match.center[1]} : {longitude:NaN,latitude:NaN};
    onUpdateShipment(role==='origin' ? {origin:match?.label ?? name,originCoordinates:coordinates} : {destination:match?.label ?? name,destinationCoordinates:coordinates});
  }

  if (panelCollapsed) {
    return (
      <aside className="fleet-planning-glass flex h-fit items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="font-display truncate text-xs font-bold text-[#10242d]">
            Planning Workspace
          </p>
          <p className="truncate text-[10px] text-[#647780]">{shipment.shipmentId}</p>
        </div>
        <button
          type="button"
          onClick={() => setPanelCollapsed(false)}
          aria-label="Expand planning workspace"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/70 text-[#087568] hover:bg-white"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </aside>
    );
  }

  const weightTonnes = Number((shipment.confirmedCargoKg / 1000).toFixed(2));
  const selectionMode = constraints.hardConstraints.vehicleSelectionMode;

  return (
    <aside
      aria-label="Planning workspace"
      className="fleet-planning-glass flex h-full max-h-full flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-white/60 px-4 pt-3.5 pb-2.5">
        <div className="min-w-0">
          <h2 className="font-display text-[17px] leading-tight font-bold text-[#10242d]">
            Planning Workspace
          </h2>
          <p className="mt-0.5 text-[11px] font-medium text-[#647780]">
            {shipment.shipmentId} · Fleet Planning
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPanelCollapsed(true)}
          aria-label="Collapse planning workspace"
          title="Collapse panel"
          className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#475569] hover:bg-white/65"
        >
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-2.5 overflow-y-auto px-4 py-3 text-xs">
        {/* Existing Freight / Manual Shipment segmented switch */}
        <div
          role="tablist"
          aria-label="Shipment source"
          className="grid grid-cols-2 rounded-full border border-white/75 bg-white/50 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={shipmentInputMode === 'existing_freight'}
            onClick={() => onModeChange('existing_freight')}
            className={cn(
              'rounded-full py-1.5 text-[11.5px] font-semibold transition-colors',
              shipmentInputMode === 'existing_freight'
                ? 'bg-[#087568] text-white shadow-xs'
                : 'text-[#475569] hover:text-[#10242d]',
            )}
          >
            Existing Freight
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={shipmentInputMode === 'manual'}
            onClick={() => onModeChange('manual')}
            className={cn(
              'rounded-full py-1.5 text-[11.5px] font-semibold transition-colors',
              shipmentInputMode === 'manual'
                ? 'bg-[#087568] text-white shadow-xs'
                : 'text-[#475569] hover:text-[#10242d]',
            )}
          >
            Manual Shipment
          </button>
        </div>

        {/* Opportunity selector */}
        {shipmentInputMode === 'existing_freight' ? (
          <label className="block space-y-1">
            <span className="text-[12px] font-semibold text-[#475569]">
              Freight Opportunity
            </span>
            <select
              value={shipment.shipmentId}
              onChange={(e) => {
                const match = availableFreights.find((f) => f.id === e.target.value);
                if (match) onSelectExistingFreight(match);
              }}
              className={fieldClass}
            >
              {availableFreights.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.id} · {f.origin} → {f.destination}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="block space-y-1">
            <span className="text-[12px] font-semibold text-[#475569]">
              Shipment ID
            </span>
            <input
              type="text"
              value={shipment.shipmentId}
              onChange={(e) => onUpdateShipment({ shipmentId: e.target.value })}
              className={fieldClass}
            />
          </label>
        )}

        {/* Category & Weight */}
        <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(0,0.85fr)] gap-2">
          <label className="space-y-1">
            <span className="text-[12px] font-semibold text-[#475569]">
              Cargo Category
            </span>
            <select
              value={shipment.cargoCategory}
              onChange={(e) => onUpdateShipment({ cargoCategory: e.target.value })}
              className={fieldClass}
            >
              {!CARGO_CATEGORIES.includes(
                shipment.cargoCategory as (typeof CARGO_CATEGORIES)[number],
              ) ? (
                <option value={shipment.cargoCategory}>{shipment.cargoCategory}</option>
              ) : null}
              {CARGO_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[12px] font-semibold text-[#475569]">
              Weight (t)
            </span>
            <input
              type="number"
              min={0.5}
              max={60}
              step={0.5}
              value={Number.isFinite(weightTonnes) ? weightTonnes : ''}
              onChange={(e) => {
                const t = Number(e.target.value);
                if (Number.isFinite(t)) {
                  onUpdateShipment({ confirmedCargoKg: Math.round(t * 1000) });
                }
              }}
              className={fieldClass}
            />
          </label>
        </div>

        {/* Delivery allowance */}
        <label className="block space-y-1">
          <span className="flex items-center gap-1 text-[12px] font-semibold text-[#475569]">
            <Clock className="h-3.5 w-3.5 text-[#087568]" aria-hidden="true" />
            Delivery Allowance (min)
          </span>
          <input
            type="number"
            min={15}
            step={5}
            value={constraints.hardConstraints.deliveryAllowanceMinutes}
            onChange={(e) => {
              const v = Number(e.target.value);
              onUpdateHardConstraints({
                deliveryAllowanceMinutes: Number.isFinite(v) ? v : 0,
              });
            }}
            className={fieldClass}
          />
        </label>

        {/* Origin & Destination */}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#475569]">Origin</span>
              <button
                type="button"
                onClick={() =>
                  onToggleMapPicker(pickingTarget === 'origin' ? null : 'origin')
                }
                title="Pick origin on map"
                className={cn(
                  'inline-flex items-center gap-0.5 text-[9.5px] font-semibold',
                  pickingTarget === 'origin' ? 'text-[#087568]' : 'text-[#647780] hover:text-[#087568]',
                )}
              >
                <Crosshair className="h-2.5 w-2.5" aria-hidden="true" />
                Map
              </button>
            </div>
            <input
              type="text"
              value={shipment.origin}
              list="fp-hub-options"
              onChange={(e) => updateLocation('origin',e.target.value)}
              className={fieldClass}
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#475569]">
                Destination
              </span>
              <button
                type="button"
                onClick={() =>
                  onToggleMapPicker(
                    pickingTarget === 'destination' ? null : 'destination',
                  )
                }
                title="Pick destination on map"
                className={cn(
                  'inline-flex items-center gap-0.5 text-[9.5px] font-semibold',
                  pickingTarget === 'destination'
                    ? 'text-[#087568]'
                    : 'text-[#647780] hover:text-[#087568]',
                )}
              >
                <Crosshair className="h-2.5 w-2.5" aria-hidden="true" />
                Map
              </button>
            </div>
            <input
              type="text"
              value={shipment.destination}
              list="fp-hub-options"
              onChange={(e) => updateLocation('destination',e.target.value)}
              className={fieldClass}
            />
          </div>
        </div>

        <datalist id="fp-hub-options">{hubs.map(h=><option key={h.id} value={h.label}/>)}</datalist>
        <p className="text-[10px] text-[#647780]">Select a hub or pick exact coordinates on the map.</p>
        {/* Compact Allocation Strategy Switch */}
        <div className="space-y-1">
          <span className="text-[12px] font-semibold text-[#475569]">
            Fleet Strategy
          </span>
          <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-white/75 bg-white/55 p-0.5">
            {(
              [
                { value: 'automatic', label: 'Hybrid' },
                { value: 'leased_only', label: 'Leased' },
                { value: 'spot_only', label: 'Spot' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={selectionMode === opt.value}
                onClick={() => onChangeSelectionMode(opt.value)}
                className={cn(
                  'rounded-[8px] py-1 text-[10.5px] font-semibold transition-colors',
                  selectionMode === opt.value
                    ? 'bg-[#087568] text-white'
                    : 'text-[#475569] hover:bg-white/70',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Expandable Advanced Constraints wrapping existing Phase 03 modules */}
        <div className="rounded-[12px] border border-white/75 bg-white/55">
          <button
            type="button"
            onClick={() => setAdvancedOpen((prev) => !prev)}
            aria-expanded={advancedOpen}
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11.5px] font-semibold text-[#10242d] hover:bg-white/60"
          >
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#087568]" aria-hidden="true" />
              Advanced Constraints
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#647780]">
              {advancedOpen ? 'Hide' : 'Costs · Fleet'}
              {advancedOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </span>
          </button>

          {advancedOpen ? (
            <div className="space-y-4 border-t border-white/70 bg-white/45 p-3">
              <div>
                <p className="mb-1.5 flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wide text-[#087568]">
                  <Activity className="h-3 w-3" aria-hidden="true" />
                  Catalog scenario · Manual demand (illustrative)
                </p>
                <DemandValidationPanel
                  origin={shipment.origin}
                  destination={shipment.destination}
                  confirmedCargoKg={shipment.confirmedCargoKg}
                  forecastLaneDemandKg={forecastLaneDemandKg}
                  selectedAssessment={selectedAssessmentForUtil}
                  onForecastChange={onForecastChange}
                />
              </div>

              <div className="border-t border-[#cbd5e1]/60 pt-3">
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-[#087568]">
                  Vehicle Selection
                </p>
                <VehicleSelectionPanel
                  assessments={assessments}
                  selectionMode={selectionMode}
                  pinnedVehicleId={constraints.hardConstraints.pinnedVehicleId}
                  focusedVehicleId={focusedVehicleId}
                  onChangeSelectionMode={onChangeSelectionMode}
                  onTogglePinVehicle={onTogglePinVehicle}
                  onFocusVehicle={onFocusVehicle}
                />
              </div>

              <div className="border-t border-[#cbd5e1]/60 pt-3">
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-[#087568]">
                  Driver Availability
                </p>
                <DriverAvailabilityPanel drivers={drivers} />
              </div>

              <div className="border-t border-[#cbd5e1]/60 pt-3">
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-[#087568]">
                  Operational Costs
                </p>
                <OperationalCostForm
                  costs={operationalCosts}
                  onChange={onUpdateOperationalCosts}
                />
              </div>

              <div className="border-t border-[#cbd5e1]/60 pt-3">
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-wide text-[#087568]">
                  Constraints &amp; Preferences
                </p>
                <PlanningConstraintsForm
                  constraints={constraints}
                  vehicles={assessments.map((a) => a.vehicle)}
                  pendingProposals={pendingProposals}
                  onUpdateHard={onUpdateHardConstraints}
                  onUpdatePreferences={onUpdatePreferences}
                  onConfirmProposal={onConfirmProposal}
                  onRejectProposal={onRejectProposal}
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* Inline actionable validation alert */}
        {errorIssues.length > 0 ? (
          <div
            role="alert"
            className="flex items-start gap-1.5 rounded-[10px] border border-red-200 bg-red-50/90 px-2.5 py-2 text-[10.5px] text-red-700"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {errorIssues.length} input issue{errorIssues.length > 1 ? 's' : ''}:{' '}
              {errorIssues[0]?.message}
            </span>
          </div>
        ) : null}
      </div>

      {/* Prominent Bottom Action */}
      <div className="border-t border-white/60 px-4 py-3">
        <button
          type="button"
          disabled={isSimulating || fleetStatus === 'loading'}
          onClick={onRunSimulation}
          className={cn(
            'inline-flex h-10 w-full items-center justify-center gap-2 rounded-[12px] text-sm font-semibold text-white shadow-[0_8px_20px_-4px_rgba(8,117,104,0.45)] transition-all',
            'bg-gradient-to-br from-[#0d9488] to-[#087568] hover:from-[#0b8478] hover:to-[#04574f]',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087568]',
            'disabled:cursor-not-allowed disabled:opacity-65',
          )}
        >
          {isSimulating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Running Simulation…
            </>
          ) : (
            <>
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              Run Simulation
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
