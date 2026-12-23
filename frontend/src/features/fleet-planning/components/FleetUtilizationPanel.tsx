import { AlertTriangle, Truck } from 'lucide-react';
import { cn, formatWeightTonnes } from '@/utils';
import { FLEET_TRUCK_ISOMETRIC_LABEL } from '../visualization/truckPreviewSvg';

export interface FleetUtilizationItem {
  vehicleId: string;
  ownershipType: 'leased' | 'spot';
  strategyLabel?: 'Hybrid' | 'Leased' | 'Spot';
  assignedCargoKg: number;
  payloadCapacityKg: number;
  utilizationPercent?: number;
  eligibilityLabel: string;
  mileageKmPerLitre?: number | null;
  estimatedFuelLitres?: number | null;
  estimatedTripCostInr?: number | null;
  estimatedTripProfitInr?: number | null;
  estimatedTripCosts?: readonly { name: string; valueInr: number | null; note: string }[];
}

export interface FleetUtilizationPanelProps {
  activeVehicle: FleetUtilizationItem | null;
  previewImageUrl?: string | null;
  isSimulated: boolean;
  isEstimated?: boolean;
  isPreview?: boolean;
}

/**
 * Compact utilization card displaying assigned cargo / capacity and flagging overloads.
 */
export function FleetUtilizationPanel({
  activeVehicle,
  previewImageUrl,
  isSimulated,
  isEstimated = false,
  isPreview = false,
}: FleetUtilizationPanelProps) {
  const rawUtilPercent =
    activeVehicle?.utilizationPercent ?? (activeVehicle && activeVehicle.payloadCapacityKg > 0
      ? Math.round((activeVehicle.assignedCargoKg / activeVehicle.payloadCapacityKg) * 100)
      : null);
  const isOverloaded = rawUtilPercent !== null && rawUtilPercent > 100;
  const barWidth = rawUtilPercent !== null ? Math.min(100, Math.max(0, rawUtilPercent)) : 0;

  return (
    <section
      aria-label="Fleet utilization"
      className="fleet-planning-glass-strong flex flex-col justify-between p-4"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-[#10242d]">
          Fleet Utilization
        </h3>
        <span className="text-[10.5px] font-medium text-[#647780]">
          {isEstimated ? 'Demo Estimates · Synthetic fleet' : isSimulated ? 'Simulated allocation' : 'Candidate preview'}
        </span>
      </div>

      {!activeVehicle ? (
        <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-[#cbd5e1]/80 bg-white/40 px-4 py-6 text-center text-xs text-[#647780]">
          Select or focus an eligible vehicle (or run simulation) to inspect payload utilization.
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[#e8f5f1] text-[#087568]">
                <Truck className="h-[18px] w-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="truncate font-mono text-xs font-bold text-[#10242d]">
                  {activeVehicle.vehicleId}{' '}
                  <span className="font-sans font-medium capitalize text-[#647780]">
                    ({activeVehicle.ownershipType})
                  </span>
                </p>
                {activeVehicle.strategyLabel && (
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    Fleet strategy: {activeVehicle.strategyLabel}
                  </p>
                )}
                <p className="mt-0.5 text-xs font-semibold text-[#10242d]">
                  {formatWeightTonnes(activeVehicle.assignedCargoKg)} /{' '}
                  {formatWeightTonnes(activeVehicle.payloadCapacityKg)}
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#dce7e5]">
                <div
                  className={cn(
                    'h-full rounded-full transition-[width] duration-300',
                    isOverloaded
                      ? 'bg-[#dc2626]'
                      : 'bg-gradient-to-r from-[#0d9488] to-[#087568]',
                  )}
                  style={{ width: `${barWidth}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#647780]">{activeVehicle.eligibilityLabel}</span>
                <span
                  className={cn(
                    'font-mono font-bold',
                    isOverloaded ? 'text-[#dc2626]' : 'text-[#087568]',
                  )}
                >
                  {rawUtilPercent}%
                </span>
              </div>
              <p className="text-[10px] text-slate-600">
                {Math.max(0, activeVehicle.payloadCapacityKg - activeVehicle.assignedCargoKg).toLocaleString('en-IN')} kg remaining
                {activeVehicle.mileageKmPerLitre != null && <> · {activeVehicle.mileageKmPerLitre} km/L</>}
                {activeVehicle.estimatedFuelLitres != null && <> · {activeVehicle.estimatedFuelLitres.toFixed(1)} L trip fuel</>}
              </p>
              {(activeVehicle.estimatedTripCostInr != null || activeVehicle.estimatedTripProfitInr != null) && (
                <div className="text-[10px] font-medium text-slate-700">
                  <p>
                    {isPreview ? 'Est. outbound cost' : isEstimated ? 'Est. trip cost' : 'Modeled trip cost'}
                    {' '}{activeVehicle.estimatedTripCostInr == null ? '—' : `₹${activeVehicle.estimatedTripCostInr.toLocaleString('en-IN')}`}
                    {' · '}{isEstimated ? 'Est. profit' : 'Est. contribution'}
                    {' '}{activeVehicle.estimatedTripProfitInr == null ? '—' : `₹${activeVehicle.estimatedTripProfitInr.toLocaleString('en-IN')}`}
                  </p>
                  {activeVehicle.estimatedTripCosts && (
                    <details className="mt-1">
                      <summary className="cursor-pointer font-semibold text-[#087568]">Trip cost breakdown</summary>
                      <ul className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5">
                        {activeVehicle.estimatedTripCosts.map((cost) => (
                          <li key={cost.name} className="flex justify-between gap-2">
                            <span>{cost.name}</span>
                            <span className="font-mono">
                              {cost.valueInr === null ? cost.note : `₹${cost.valueInr.toLocaleString('en-IN')}`}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}
              {isOverloaded ? (
                <p className="flex items-center gap-1 text-[10px] font-semibold text-[#dc2626]">
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Payload exceeds vehicle capacity — infeasible assignment.
                </p>
              ) : null}
            </div>
          </div>

          {/* Reusable Fleet AI 3D Truck Preview */}
          <div className="hidden h-20 w-24 shrink-0 items-center justify-center rounded-[12px] border border-white/70 bg-white/55 sm:flex">
            {previewImageUrl ? (
              <img
                src={previewImageUrl}
                alt={FLEET_TRUCK_ISOMETRIC_LABEL}
                className="h-full w-full object-contain p-1"
              />
            ) : (
              <svg
                viewBox="0 0 120 78"
                role="img"
                aria-label={FLEET_TRUCK_ISOMETRIC_LABEL}
                className="h-16 w-20"
              >
                {/* Soft contact shadow */}
                <ellipse cx="62" cy="64" rx="46" ry="7" fill="rgba(16,36,45,0.16)" />
                {/* Chassis */}
                <polygon points="18,48 76,60 100,50 42,38" fill="#1F2937" />
                {/* White Cargo Container */}
                <polygon points="14,42 14,18 60,28 60,52" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="0.8" />
                <polygon points="14,18 40,8 84,18 60,28" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.8" />
                <polygon points="60,28 84,18 84,42 60,52" fill="#E2E8F0" stroke="#CBD5E1" strokeWidth="0.8" />
                {/* Fleet AI F Mark on side */}
                <text x="33" y="40" fill="#087568" fontSize="14" fontWeight="800" transform="skewY(12) translate(0,-6)">
                  F
                </text>
                {/* Orange/Amber Cabin */}
                <polygon points="78,56 78,34 94,38 100,48 100,54" fill="#EA580C" />
                <polygon points="78,34 90,26 102,30 94,38" fill="#F59E0B" />
                <polygon points="94,38 102,30 106,42 100,48" fill="#1E3A5F" />
                {/* Wheels with metallic hubs */}
                <g fill="#111827">
                  <circle cx="28" cy="52" r="6" />
                  <circle cx="42" cy="55" r="6" />
                  <circle cx="88" cy="57" r="6" />
                </g>
                <g fill="#CBD5E1">
                  <circle cx="28" cy="52" r="2.4" />
                  <circle cx="42" cy="55" r="2.4" />
                  <circle cx="88" cy="57" r="2.4" />
                </g>
              </svg>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
