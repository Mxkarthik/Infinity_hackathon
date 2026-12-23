import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Droplets,
  Gauge,
  IndianRupee,
  Leaf,
  Sparkles,
  X,
} from 'lucide-react';
import { cn, formatCurrencyInr } from '@/utils';
import type { EcoImpactMetrics } from '../ecoImpact';

export interface EcoImpactPopupProps {
  metrics: EcoImpactMetrics;
  anchorPoint: { x: number; y: number } | null;
  containerSize: { width: number; height: number };
  onClose: () => void;
}

function useAnimatedNumber(target: number, durationMs = 520): number {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(target * eased * 10) / 10);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

/**
 * Flagship frosted-glass Sustainability & Eco Impact Intelligence card
 * anchored beside the interactive natural leaf on the Fleet Planning map.
 */
export function EcoImpactPopup({
  metrics,
  anchorPoint,
  containerSize,
  onClose,
}: EcoImpactPopupProps) {
  const popupRef = useRef<HTMLDivElement | null>(null);
  const [methodologyOpen, setMethodologyOpen] = useState(false);
  const animatedCo2Saved = useAnimatedNumber(metrics.co2SavedKg);

  // Close on Escape key or outside pointer click
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.fp-eco-leaf-btn')) return;
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [onClose]);

  // Clamp popup position inside map workspace so it never clips map edges
  const positionStyle = useMemo(() => {
    const width = Math.min(344, Math.max(270, containerSize.width - 24));
    const estHeight = methodologyOpen ? 495 : 410;
    const pad = 12;

    if (!anchorPoint || containerSize.width <= 0 || containerSize.height <= 0) {
      return { right: '16px', top: '80px', width: `${width}px` };
    }

    let left = anchorPoint.x + 24;
    if (left + width > containerSize.width - pad) {
      left = anchorPoint.x - width - 18;
    }
    left = Math.max(pad, Math.min(left, containerSize.width - width - pad));

    let top = anchorPoint.y - 54;
    if (top + estHeight > containerSize.height - pad) {
      top = containerSize.height - estHeight - pad;
    }
    top = Math.max(pad, top);

    return {
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
      width: `${width}px`,
    };
  }, [anchorPoint, containerSize, methodologyOpen]);

  const maxRouteCo2 = Math.max(
    1,
    ...metrics.routeComparisons.map((r) => r.co2Kg),
  );

  // Circular SVG progress ring (r = 24, circumference = 2 * pi * 24)
  const ringRadius = 23;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (metrics.reductionPercent / 100) * ringCircumference;

  return (
    <div
      ref={popupRef}
      role="dialog"
      aria-label="Route Sustainability Eco Impact Intelligence"
      style={positionStyle}
      className="fp-eco-glass-popup fp-eco-popup-enter absolute z-30 max-h-[calc(100%-24px)] overflow-y-auto p-4 text-xs text-[#0f172a]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <img
            src="/assets/eco/natural-leaf.webp"
            alt=""
            className="h-6 w-6 shrink-0 object-contain drop-shadow-xs"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="font-display truncate text-[13.5px] font-bold text-[#064e3b]">
                Route Sustainability
              </h3>
              {metrics.isEstimated ? (
                <span className="rounded-full bg-[#d1fae5] px-1.5 py-0.5 text-[9px] font-semibold text-[#065f46]">
                  Estimated
                </span>
              ) : null}
            </div>
            <p className="truncate text-[10px] text-[#475569]">
              Eco Impact Intelligence
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Route Sustainability card"
          className="rounded-full p-1 text-[#475569] transition-colors hover:bg-[#064e3b]/10 hover:text-[#064e3b] focus-visible:outline-2 focus-visible:outline-[#059669]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Primary Metric + Circular Progress Ring */}
      <div className="mt-3 flex items-center justify-between gap-3 rounded-[16px] border border-[#a7f3d0]/70 bg-white/65 px-3.5 py-2.5 shadow-xs">
        <div>
          <span className="text-[10px] font-semibold tracking-wide text-[#047857] uppercase">
          Emissions saved
          </span>
          <div className="font-display mt-0.5 flex items-baseline gap-1">
            <span className="text-2xl font-extrabold tracking-tight text-[#064e3b]">
              {animatedCo2Saved.toFixed(1)}
            </span>
            <span className="text-[11px] font-semibold text-[#047857]">kg CO₂</span>
          </div>
          <p className="mt-0.5 max-w-[178px] truncate text-[10px] text-[#475569]">
            vs. {metrics.comparisonBaselineLabel}
          </p>
        </div>

        <div className="relative flex h-[60px] w-[60px] shrink-0 items-center justify-center">
          <svg className="h-[60px] w-[60px] -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
            <circle
              cx="30"
              cy="30"
              r={ringRadius}
              fill="none"
              stroke="rgba(16, 185, 129, 0.18)"
              strokeWidth="5"
            />
            <circle
              cx="30"
              cy="30"
              r={ringRadius}
              fill="none"
              stroke="#059669"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </svg>
          <span className="font-display absolute text-[11.5px] font-extrabold text-[#065f46]">
            -{metrics.reductionPercent}%
          </span>
        </div>
      </div>

      <div className="mt-2 rounded-[12px] border border-white/80 bg-white/60 px-2.5 py-2 text-[10px] text-slate-600">
        <p><strong>{metrics.routeComparisons.find((route) => route.isSelected)?.distanceKm ?? '—'} km</strong> · {metrics.routeComparisons.find((route) => route.isSelected)?.fuelLitres.toFixed(1) ?? '—'} L estimated fuel</p>
        <p>Direct emissions: <strong>{metrics.estimatedDirectCo2Kg.toFixed(1)} kg CO₂</strong>
          {metrics.estimatedTrafficCo2Kg !== null && <> · Traffic increment: {metrics.estimatedTrafficCo2Kg.toFixed(1)} kg</>}
        </p>
        {metrics.routeComparisons.find((route) => route.isSelected)?.isLowestEmission && <p className="font-semibold text-emerald-800">Lowest-emission feasible route</p>}
      </div>

      {/* Compact 2x2 Statistical Grid */}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="rounded-[12px] border border-white/80 bg-white/60 px-2.5 py-2">
          <span className="block text-[10px] text-[#64748b]">Fuel saved</span>
          <span className="font-display text-[13px] font-bold text-[#0f172a]">
            {metrics.fuelSavedLitres.toFixed(1)} L
          </span>
        </div>
        <div className="rounded-[12px] border border-white/80 bg-white/60 px-2.5 py-2">
          <span className="block text-[10px] text-[#64748b]">Distance saved</span>
          <span className="font-display text-[13px] font-bold text-[#0f172a]">
            {metrics.distanceSavedKm.toFixed(1)} km
          </span>
        </div>
        <div className="rounded-[12px] border border-white/80 bg-white/60 px-2.5 py-2">
          <span className="block text-[10px] text-[#64748b]">Fuel cost saved</span>
          <span className="font-display text-[13px] font-bold text-[#059669]">
            {formatCurrencyInr(metrics.fuelCostSavedInr)}
          </span>
        </div>
        <div className="rounded-[12px] border border-white/80 bg-white/60 px-2.5 py-2">
          <span className="block text-[10px] text-[#64748b]">Trip emissions</span>
          <span className="font-display text-[13px] font-bold text-[#0f172a]">
            {metrics.estimatedTripCo2Kg.toFixed(1)} kg CO₂
          </span>
        </div>
      </div>

      {/* Route Emission Comparison Bars */}
      <div className="mt-3">
        <p className="mb-1.5 text-[10.5px] font-semibold text-[#334155]">
          Route emission comparison
        </p>
        <div className="space-y-1.5">
          {metrics.routeComparisons.map((item) => {
            const pct = Math.max(10, Math.round((item.co2Kg / maxRouteCo2) * 100));
            return (
              <div key={item.routeId}>
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span
                    className={cn(
                      'truncate font-medium',
                      item.isLowestEmission ? 'text-[#065f46] font-semibold' : 'text-[#475569]',
                    )}
                  >
                    {item.label}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] font-semibold text-[#0f172a]" title="Direct route emissions; supported traffic fuel is shown separately">
                    {item.co2Kg.toFixed(1)} kg{item.trafficCo2Kg !== null ? ` + ${item.trafficCo2Kg.toFixed(1)} traffic` : ''}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e2e8f0]/80">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all duration-500',
                      item.isLowestEmission ? 'bg-[#059669]' : 'bg-[#94a3b8]',
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Environmental Benefits */}
      <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-[#cbd5e1]/50 pt-2.5 text-[10px] text-[#334155]">
        <span className="inline-flex items-center gap-1">
          <Leaf className="h-3 w-3 shrink-0 text-[#059669]" aria-hidden="true" />
          Lower GHG emissions
        </span>
        <span className="inline-flex items-center gap-1">
          <Droplets className="h-3 w-3 shrink-0 text-[#059669]" aria-hidden="true" />
          Less diesel burned
        </span>
        <span className="inline-flex items-center gap-1">
          <Gauge className="h-3 w-3 shrink-0 text-[#059669]" aria-hidden="true" />
          Higher fleet efficiency
        </span>
        <span className="inline-flex items-center gap-1">
          <IndianRupee className="h-3 w-3 shrink-0 text-[#059669]" aria-hidden="true" />
          Lower fuel OpEx
        </span>
      </div>

      {/* Collapsible How we calculate */}
      <div className="mt-2.5 border-t border-[#cbd5e1]/50 pt-2">
        <button
          type="button"
          onClick={() => setMethodologyOpen((o) => !o)}
          aria-expanded={methodologyOpen}
          className="flex w-full items-center justify-between text-left text-[10.5px] font-semibold text-[#047857] hover:text-[#064e3b]"
        >
          <span className="inline-flex items-center gap-1">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            How we calculate
          </span>
          {methodologyOpen ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>

        {methodologyOpen ? (
          <div className="mt-1.5 space-y-1 rounded-[10px] bg-white/65 p-2 text-[10px] leading-relaxed text-[#475569]">
            <p>
              <strong>Formula:</strong> CO₂ (kg) = Fuel (L) × {metrics.emissionFactorKgPerL} kg CO₂/L (IPCC/MoEFCC {metrics.fuelType}).
            </p>
            <p>
              <strong>Inputs:</strong> {metrics.effectiveMileageKmPerL} km/L · ₹{metrics.fuelPriceInrPerL}/L · {metrics.cargoWeightTonnes} t cargo.
            </p>
            <p>{metrics.trafficAdjustmentNote}.</p>
            <p>
              <strong>Baseline:</strong> {metrics.comparisonBaselineLabel}.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
