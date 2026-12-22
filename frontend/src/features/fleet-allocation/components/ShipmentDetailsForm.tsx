import { Crosshair, IndianRupee, MapPin } from 'lucide-react';
import { REGION_BY_ID, REGION_DEFINITIONS, type MapRegionId } from '@/components/map';
import { Button } from '@/components/ui';
import type { CorridorHub, FreightOpportunity } from '@/types';
import { cn, formatWeightTonnes } from '@/utils';
import type { ShipmentInput, ShipmentInputMode } from '../types/planning.types';

export interface ShipmentDetailsFormProps {
  mode: ShipmentInputMode;
  shipment: ShipmentInput;
  availableFreights: readonly FreightOpportunity[];
  pickingTarget: 'origin' | 'destination' | null;
  onModeChange: (mode: ShipmentInputMode) => void;
  onSelectExistingFreight: (freight: FreightOpportunity) => void;
  onUpdateShipment: (partial: Partial<ShipmentInput>) => void;
  onToggleMapPicker: (target: 'origin' | 'destination' | null) => void;
}

const inputClass =
  'h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--color-teal-700)] focus:outline-none';

const hubOptions = REGION_DEFINITIONS.filter((r) => r.id !== 'all');

function isoToLocalDatetimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  // Convert to IST (+05:30) display value for deterministic hackathon demo editing
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(date.getTime() + istOffsetMs);
  return istDate.toISOString().slice(0, 16);
}

function localDatetimeInputToIstIso(value: string): string {
  if (!value) {
    return '';
  }
  return `${value}:00+05:30`;
}

export function ShipmentDetailsForm({
  mode,
  shipment,
  availableFreights,
  pickingTarget,
  onModeChange,
  onSelectExistingFreight,
  onUpdateShipment,
  onToggleMapPicker,
}: ShipmentDetailsFormProps) {
  const handleRegionSelect = (
    role: 'origin' | 'destination',
    regionId: MapRegionId,
  ) => {
    if (regionId === 'all') {
      return;
    }
    const def = REGION_BY_ID[regionId];
    if (!def) {
      return;
    }
    if (role === 'origin') {
      onUpdateShipment({
        origin: regionId as CorridorHub,
        originCoordinates: { longitude: def.center[0], latitude: def.center[1] },
      });
    } else {
      onUpdateShipment({
        destination: regionId as CorridorHub,
        destinationCoordinates: { longitude: def.center[0], latitude: def.center[1] },
      });
    }
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Mode toggle */}
      <div
        role="group"
        aria-label="Shipment input mode"
        className="grid grid-cols-2 gap-1 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-subtle)] p-0.5"
      >
        <button
          type="button"
          onClick={() => onModeChange('existing_freight')}
          aria-pressed={mode === 'existing_freight'}
          className={cn(
            'rounded-[var(--radius-sm)] py-1.5 text-[11px] font-medium transition-colors',
            mode === 'existing_freight'
              ? 'bg-[var(--color-navy-900)] text-white'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]',
          )}
        >
          Existing freight
        </button>
        <button
          type="button"
          onClick={() => onModeChange('manual')}
          aria-pressed={mode === 'manual'}
          className={cn(
            'rounded-[var(--radius-sm)] py-1.5 text-[11px] font-medium transition-colors',
            mode === 'manual'
              ? 'bg-[var(--color-navy-900)] text-white'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)]',
          )}
        >
          Manual shipment
        </button>
      </div>

      {/* Existing freight picker */}
      {mode === 'existing_freight' ? (
        <label className="block space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Select freight opportunity
          </span>
          <select
            value={shipment.shipmentId}
            onChange={(e) => {
              const found = availableFreights.find((f) => f.id === e.target.value);
              if (found) {
                onSelectExistingFreight(found);
              }
            }}
            className={inputClass}
          >
            {availableFreights.map((f) => (
              <option key={f.id} value={f.id}>
                {f.id} · {f.origin} → {f.destination} ({formatWeightTonnes(f.weightKg)})
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {/* Shipment ID & Cargo Category */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Shipment ID
          </span>
          <input
            type="text"
            value={shipment.shipmentId}
            readOnly={mode === 'existing_freight'}
            onChange={(e) => onUpdateShipment({ shipmentId: e.target.value })}
            className={cn(
              inputClass,
              'font-mono',
              mode === 'existing_freight' && 'bg-[var(--surface-subtle)] text-[var(--text-muted)]',
            )}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Cargo category
          </span>
          <input
            type="text"
            value={shipment.cargoCategory}
            onChange={(e) => onUpdateShipment({ cargoCategory: e.target.value })}
            className={inputClass}
          />
        </label>
      </div>

      {/* Origin & Destination with hub selectors */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="flex items-center gap-1 text-[10px] font-medium text-[var(--text-muted)]">
            <MapPin className="h-3 w-3 text-[var(--color-emerald-600)]" aria-hidden="true" />
            Origin
          </span>
          {mode === 'manual' ? (
            <select
              value={hubOptions.some((h) => h.id === shipment.origin) ? shipment.origin : 'Anakapalli'}
              onChange={(e) => handleRegionSelect('origin', e.target.value as MapRegionId)}
              className={inputClass}
            >
              {hubOptions.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={shipment.origin}
              onChange={(e) => onUpdateShipment({ origin: e.target.value })}
              className={inputClass}
            />
          )}
        </label>

        <label className="space-y-1">
          <span className="flex items-center gap-1 text-[10px] font-medium text-[var(--text-muted)]">
            <MapPin className="h-3 w-3 text-[var(--color-teal-700)]" aria-hidden="true" />
            Destination
          </span>
          {mode === 'manual' ? (
            <select
              value={
                hubOptions.some((h) => h.id === shipment.destination)
                  ? shipment.destination
                  : 'Visakhapatnam'
              }
              onChange={(e) => handleRegionSelect('destination', e.target.value as MapRegionId)}
              className={inputClass}
            >
              {hubOptions.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={shipment.destination}
              onChange={(e) => onUpdateShipment({ destination: e.target.value })}
              className={inputClass}
            />
          )}
        </label>
      </div>

      {/* Coordinates & map picker */}
      <div className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-[10px] font-semibold text-[var(--text-secondary)]">
            WGS84 Coordinates (lng, lat)
          </span>
          <div className="flex shrink-0 gap-1">
            <Button
              variant={pickingTarget === 'origin' ? 'primary' : 'outline'}
              size="sm"
              className="h-6 whitespace-nowrap px-2 text-[10px]"
              onClick={() =>
                onToggleMapPicker(pickingTarget === 'origin' ? null : 'origin')
              }
            >
              <Crosshair className="h-3 w-3 shrink-0" aria-hidden="true" />
              {pickingTarget === 'origin' ? 'Click map…' : 'Pick origin'}
            </Button>
            <Button
              variant={pickingTarget === 'destination' ? 'primary' : 'outline'}
              size="sm"
              className="h-6 whitespace-nowrap px-2 text-[10px]"
              onClick={() =>
                onToggleMapPicker(
                  pickingTarget === 'destination' ? null : 'destination',
                )
              }
            >
              <Crosshair className="h-3 w-3 shrink-0" aria-hidden="true" />
              {pickingTarget === 'destination' ? 'Click map…' : 'Pick drop'}
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 font-mono text-[10px] text-[var(--text-secondary)]">
          <span>
            O: {shipment.originCoordinates.longitude.toFixed(4)},{' '}
            {shipment.originCoordinates.latitude.toFixed(4)}
          </span>
          <span>
            D: {shipment.destinationCoordinates.longitude.toFixed(4)},{' '}
            {shipment.destinationCoordinates.latitude.toFixed(4)}
          </span>
        </div>
      </div>

      {/* Cargo weight & Revenue (distinct from cost) */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Confirmed cargo (kg)
          </span>
          <input
            type="number"
            min={0}
            step={500}
            value={shipment.confirmedCargoKg}
            onChange={(e) => {
              const val = Number(e.target.value);
              onUpdateShipment({ confirmedCargoKg: Number.isFinite(val) ? val : 0 });
            }}
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="flex items-center gap-1 text-[10px] font-medium text-[var(--color-emerald-700)]">
            <IndianRupee className="h-3 w-3 text-[var(--color-emerald-600)]" aria-hidden="true" />
            Freight revenue (INR)
          </span>
          <input
            type="number"
            min={0}
            step={100}
            value={shipment.freightRevenueInr}
            onChange={(e) => {
              const val = Number(e.target.value);
              onUpdateShipment({ freightRevenueInr: Number.isFinite(val) ? val : 0 });
            }}
            className={inputClass}
          />
        </label>
      </div>
      <p className="text-[10px] text-[var(--text-subtle)]">
        Freight revenue is customer income and is tracked separately from trip expenditure.
      </p>

      {/* Required vehicle category & Loading duration */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Required vehicle type
          </span>
          <input
            type="text"
            value={shipment.requiredVehicleCategory}
            onChange={(e) => onUpdateShipment({ requiredVehicleCategory: e.target.value })}
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Loading / unloading (min)
          </span>
          <input
            type="number"
            min={0}
            step={5}
            value={shipment.loadingUnloadingMinutes}
            onChange={(e) => {
              const val = Number(e.target.value);
              onUpdateShipment({
                loadingUnloadingMinutes: Number.isFinite(val) ? val : 0,
              });
            }}
            className={inputClass}
          />
        </label>
      </div>

      {/* Pickup & Delivery timestamps */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Pickup (IST)
          </span>
          <input
            type="datetime-local"
            value={isoToLocalDatetimeInput(shipment.pickupWindowStartIso)}
            onChange={(e) =>
              onUpdateShipment({
                pickupWindowStartIso: localDatetimeInputToIstIso(e.target.value),
              })
            }
            className={inputClass}
          />
        </label>

        <label className="space-y-1">
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            Deadline (IST)
          </span>
          <input
            type="datetime-local"
            value={isoToLocalDatetimeInput(shipment.deliveryDeadlineIso)}
            onChange={(e) =>
              onUpdateShipment({
                deliveryDeadlineIso: localDatetimeInputToIstIso(e.target.value),
              })
            }
            className={inputClass}
          />
        </label>
      </div>

      {/* Notes */}
      <label className="block space-y-1">
        <span className="text-[10px] font-medium text-[var(--text-muted)]">
          Operational notes (optional)
        </span>
        <textarea
          rows={2}
          value={shipment.notes}
          onChange={(e) => onUpdateShipment({ notes: e.target.value })}
          placeholder="Dock instructions, tarpaulin requirement, gate timings…"
          className="w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--color-teal-700)] focus:outline-none"
        />
      </label>
    </div>
  );
}
