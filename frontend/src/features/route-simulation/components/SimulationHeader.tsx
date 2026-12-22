import { ArrowLeft, ArrowRight, Clock, Edit3 } from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import type { SimulationResponse } from '@/types/optimization.types';
import { formatDateTimeShort, formatWeightTonnes } from '@/utils';

export interface SimulationHeaderProps {
  request: PlanningRequest;
  response: SimulationResponse;
  isOutdated: boolean;
  onEditInputs: () => void;
}

export function SimulationHeader({
  request,
  response,
  isOutdated,
  onEditInputs,
}: SimulationHeaderProps) {
  const { shipment } = request;

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
            Transportation Simulation
          </h2>
          <Badge variant="brand" className="font-mono text-[10px]">
            {shipment.shipmentId}
          </Badge>
          <Badge variant={response.dataMode === 'api' ? 'positive' : 'warning'}>
            {response.dataMode === 'api' ? 'API Mode' : 'Demo Mode'}
          </Badge>
          {isOutdated ? (
            <Badge variant="warning">Outdated — recalculate</Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
            {shipment.origin}
            <ArrowRight className="h-3 w-3 text-[var(--text-subtle)]" aria-hidden="true" />
            {shipment.destination}
          </span>
          <span>{shipment.cargoCategory}</span>
          <span>{formatWeightTonnes(shipment.confirmedCargoKg)} confirmed</span>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {formatDateTimeShort(response.metadata.generatedAtIso)} IST
          </span>
        </div>
      </div>

      <Button variant="outline" size="sm" onClick={onEditInputs}>
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
        Edit Planning Inputs
      </Button>
    </Card>
  );
}
