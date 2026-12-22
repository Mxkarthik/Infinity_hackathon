import { Filter, Info, MapPin, PackageCheck, X } from 'lucide-react';
import { formatWeightTonnes } from '@/utils';
import type { VerifiedRegionDemandSummary } from '../demandPipeline';

export interface VerifiedDemandPopupProps {
  region: VerifiedRegionDemandSummary;
  onClose: () => void;
  onFilterByRegion?: (regionName: string) => void;
}

/**
 * Compact glassmorphic Demand Intelligence popup anchored when a user clicks
 * a verified demand circle on the Freight Demand map.
 */
export function VerifiedDemandPopup({
  region,
  onClose,
  onFilterByRegion,
}: VerifiedDemandPopupProps) {
  const updatedLabel = new Date(region.lastUpdatedIso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return (
    <div
      role="dialog"
      aria-label={`Verified demand for ${region.regionName}`}
      className="absolute top-14 left-3 z-20 w-[308px] max-w-[calc(100%-24px)] rounded-[18px] border border-white/85 bg-white/88 p-3.5 text-xs text-[#16343A] shadow-[0_14px_34px_rgba(15,49,58,0.14)] backdrop-blur-[20px]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] bg-[#0D9488]/12 text-[#087E74]">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display truncate text-[14px] font-semibold text-[#16343A]">
              {region.regionName}
            </h3>
            <p className="truncate text-[10.5px] text-[#627478]">
              {region.state} · {region.verificationStatus}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close regional demand intelligence"
          className="rounded-full p-1 text-[#627478] hover:bg-[#16343A]/10 hover:text-[#16343A]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <div className="rounded-[11px] border border-[#e2e8f0]/80 bg-white/75 px-2.5 py-2">
          <span className="block text-[10px] text-[#627478]">Available quoted</span>
          <span className="font-display text-[14px] font-bold text-[#087E74]">
            {formatWeightTonnes(region.availableQuotedTonnes * 1000)}
          </span>
        </div>
        <div className="rounded-[11px] border border-[#e2e8f0]/80 bg-white/75 px-2.5 py-2">
          <span className="block text-[10px] text-[#627478]">Confirmed active</span>
          <span className="font-display text-[14px] font-bold text-[#16343A]">
            {formatWeightTonnes(region.confirmedTonnes * 1000)}
          </span>
        </div>
      </div>

      <div className="mt-2.5 space-y-1 text-[10.5px] text-[#475569]">
        <p className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[#627478]">
            <PackageCheck className="h-3 w-3 text-[#087E74]" aria-hidden="true" />
            Eligible opportunities
          </span>
          <strong className="text-[#16343A]">{region.eligibleOpportunityCount}</strong>
        </p>
        {region.cargoCategories.length > 0 ? (
          <p className="truncate">
            <span className="text-[#627478]">Categories:</span>{' '}
            {region.cargoCategories.join(', ')}
          </p>
        ) : null}
        <p className="truncate">
          <span className="text-[#627478]">Window:</span> {region.observationPeriod}
        </p>
        <p className="truncate">
          <span className="text-[#627478]">Source:</span> {region.sourceName}
        </p>
        <p className="truncate">
          <span className="text-[#627478]">Updated:</span> {updatedLabel}
        </p>
      </div>

      <p className="mt-2 flex items-start gap-1 rounded-[9px] bg-[#EFF5F3] px-2 py-1.5 text-[9.5px] leading-snug text-[#627478]">
        <Info className="mt-0.5 h-3 w-3 shrink-0 text-[#087E74]" aria-hidden="true" />
        <span>
          Circle area scales as √({region.eligibleActiveTonnes} t) with zoom bounds [14px, 52px].
        </span>
      </p>

      {onFilterByRegion ? (
        <button
          type="button"
          onClick={() => onFilterByRegion(region.regionName)}
          className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#087E74] px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#06635b]"
        >
          <Filter className="h-3 w-3" aria-hidden="true" />
          Filter Freight Explorer ({region.regionName})
        </button>
      ) : null}
    </div>
  );
}
