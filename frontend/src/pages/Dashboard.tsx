import { MapCanvasPlaceholder } from '@/components/map';
import { FinancialAnalysisPlaceholder } from '@/features/financial-analysis';
import { FleetAllocationPlaceholder } from '@/features/fleet-allocation';
import { VoiceAgentPlaceholder } from '@/features/voice-agent';

/**
 * Overview / Dashboard page implementing the responsive Bento layout shell:
 * - Left: Fleet planning parameter sidebar placeholder
 * - Top-right: Central map canvas placeholder with freight demand indicators strip
 * - Bottom-right: Voice agent replanning slot + financial analysis placeholder
 */
export function Dashboard() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Left fleet planning sidebar placeholder */}
      <div className="xl:col-span-3">
        <FleetAllocationPlaceholder />
      </div>

      {/* Right primary workspace column */}
      <div className="flex flex-col gap-4 xl:col-span-9">
        <MapCanvasPlaceholder />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <VoiceAgentPlaceholder />
          </div>
          <div className="lg:col-span-8">
            <FinancialAnalysisPlaceholder />
          </div>
        </div>
      </div>
    </div>
  );
}
