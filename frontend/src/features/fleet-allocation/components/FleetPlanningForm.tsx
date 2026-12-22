import {
  Activity,
  Calculator,
  Package,
  Play,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { DemandValidationPanel } from '@/features/freight-demand';
import type { FreightOpportunity } from '@/types';
import { formatWeightTonnes } from '@/utils';
import type {
  DriverRecord,
  OperationalCostInput,
  PlanningConstraints,
  PlanningUpdateProposal,
  ShipmentInput,
  ShipmentInputMode,
  VehicleEligibilityAssessment,
  VehicleSelectionMode,
} from '../types/planning.types';
import { CollapsibleSection } from './CollapsibleSection';
import { DriverAvailabilityPanel } from './DriverAvailabilityPanel';
import { OperationalCostForm } from './OperationalCostForm';
import { PlanningConstraintsForm } from './PlanningConstraintsForm';
import { ShipmentDetailsForm } from './ShipmentDetailsForm';
import { VehicleSelectionPanel } from './VehicleSelectionPanel';

export interface FleetPlanningFormProps {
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
  eligibleCount: number;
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
  onSimulatePlan: () => void;
}

export function FleetPlanningForm({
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
  eligibleCount,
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
  onSimulatePlan,
}: FleetPlanningFormProps) {
  return (
    <Card className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Planning workspace
          </h2>
          <p className="text-[11px] text-[var(--text-muted)]">
            {shipment.shipmentId} · {shipment.origin} → {shipment.destination}
          </p>
        </div>
        <span className="rounded-full bg-[var(--color-teal-50)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-teal-700)] ring-1 ring-inset ring-[var(--color-teal-100)]">
          Decision Studio
        </span>
      </div>

      {/* Scrollable collapsible planning sections */}
      <div className="flex-1 space-y-2.5 overflow-y-auto bg-[var(--surface-canvas)]/60 p-3">
        <CollapsibleSection
          title="Shipment details"
          icon={Package}
          badgeText={shipment.shipmentId}
          badgeVariant="brand"
          defaultOpen
        >
          <ShipmentDetailsForm
            mode={shipmentInputMode}
            shipment={shipment}
            availableFreights={availableFreights}
            pickingTarget={pickingTarget}
            onModeChange={onModeChange}
            onSelectExistingFreight={onSelectExistingFreight}
            onUpdateShipment={onUpdateShipment}
            onToggleMapPicker={onToggleMapPicker}
          />
        </CollapsibleSection>

        <CollapsibleSection
          title="Demand validation"
          icon={Activity}
          badgeText={`${formatWeightTonnes(shipment.confirmedCargoKg)} / ${formatWeightTonnes(forecastLaneDemandKg)}`}
          badgeVariant="warning"
          defaultOpen
        >
          <DemandValidationPanel
            origin={shipment.origin}
            destination={shipment.destination}
            confirmedCargoKg={shipment.confirmedCargoKg}
            forecastLaneDemandKg={forecastLaneDemandKg}
            selectedAssessment={selectedAssessmentForUtil}
            onForecastChange={onForecastChange}
          />
        </CollapsibleSection>

        <CollapsibleSection
          title="Vehicle selection"
          icon={Truck}
          badgeText={`${eligibleCount} / ${assessments.length} eligible`}
          badgeVariant={eligibleCount > 0 ? 'positive' : 'warning'}
          defaultOpen
        >
          <VehicleSelectionPanel
            assessments={assessments}
            selectionMode={constraints.hardConstraints.vehicleSelectionMode}
            pinnedVehicleId={constraints.hardConstraints.pinnedVehicleId}
            focusedVehicleId={focusedVehicleId}
            onChangeSelectionMode={onChangeSelectionMode}
            onTogglePinVehicle={onTogglePinVehicle}
            onFocusVehicle={onFocusVehicle}
          />
        </CollapsibleSection>

        <CollapsibleSection
          title="Driver availability"
          icon={UserCheck}
          badgeText={`${drivers.length} records`}
        >
          <DriverAvailabilityPanel drivers={drivers} />
        </CollapsibleSection>

        <CollapsibleSection
          title="Operational expenditure"
          icon={Calculator}
          badgeText={
            operationalCosts.maintenanceCost.status === 'unknown'
              ? 'Incomplete'
              : 'Editable'
          }
          badgeVariant="warning"
        >
          <OperationalCostForm
            costs={operationalCosts}
            onChange={onUpdateOperationalCosts}
          />
        </CollapsibleSection>

        <CollapsibleSection
          title="Delivery constraints"
          icon={ShieldCheck}
          badgeText={`${constraints.hardConstraints.deliveryAllowanceMinutes} min`}
        >
          <PlanningConstraintsForm
            constraints={constraints}
            vehicles={assessments.map((a) => a.vehicle)}
            pendingProposals={pendingProposals}
            onUpdateHard={onUpdateHardConstraints}
            onUpdatePreferences={onUpdatePreferences}
            onConfirmProposal={onConfirmProposal}
            onRejectProposal={onRejectProposal}
          />
        </CollapsibleSection>
      </div>

      {/* Prominent bottom action */}
      <div className="border-t border-[var(--border-default)] bg-[var(--surface-card)] p-3">
        <Button
          variant="primary"
          className="w-full"
          disabled={fleetStatus === 'loading'}
          onClick={onSimulatePlan}
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          Simulate Transportation Plan
        </Button>
        <p className="mt-1.5 text-center text-[10px] text-[var(--text-subtle)]">
          Validates inputs &amp; runs deterministic route and cost evaluation
        </p>
      </div>
    </Card>
  );
}
