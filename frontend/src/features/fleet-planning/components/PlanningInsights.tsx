import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { DemandBar } from '@/features/freight-demand/components/DemandValidationPanel';
import { useDemandStore } from '@/stores/demand.store';
import { usePlanningStore } from '@/stores/planning.store';
import { StrategyTransportError } from '@/services/api/strategy.api';
import { allocateConfirmed, allocationReplay } from '@/services/api/optimization.api';
import type { PlanningRequest } from '@/features/fleet-allocation/types/planning.types';
import type { Allocation } from '@/types/allocation.types';
import { models, type Forecast } from '@/types/demand.types';
import { allocationDisplay, displayPaise, lanes, replayDate } from '../planningInsights';

const panel = 'fleet-planning-glass-strong min-w-0 space-y-3 p-4 text-xs text-slate-700';
const field = 'block w-full rounded-lg border bg-white p-2';
const kg = (n: number | null) => n == null ? 'Unavailable' : n.toLocaleString('en-IN',{maximumFractionDigits:2}) + ' kg';

function Failure({error}: {error: unknown}) {
  return <div role="alert" className="break-all text-red-800">
    {error instanceof Error ? error.message : 'Request failed. Please retry.'}
    {error instanceof StrategyTransportError && error.challenge &&
      <code className="block">node frontend/server/approveDemo.mjs {error.challenge}</code>}
  </div>;
}

function Volume({row}: {row: Forecast}) {
  return <div className="rounded-xl bg-teal-50 p-3">
    <strong>{row.originHub} → {row.destinationHub} · {row.cargoCategory} · {row.predictionDate}</strong>
    <p>{row.isSynthetic ? 'Synthetic history' : row.isSynthetic === false ? 'Observed history' : 'History unavailable'} · {row.provenance.sources.join(', ')}</p>
    {row.status === 'success' ? <p className="text-lg font-bold text-teal-800">{kg(row.predictedDemandKg)} predicted</p>
      : <p>insufficient_data · {row.reason?.replaceAll('_',' ')}. Check lane, cargo category and prior daily observations.</p>}
  </div>;
}

export function ForecastPanel() {
  const {loading, error, report, load, clear} = useDemandStore();
  const cargo = usePlanningStore(s => s.shipment.cargoCategory);
  useEffect(() => clear, [clear]);
  const f = report?.forward;
  const scenario = f?.scenario;
  const metrics = report?.metrics;
  return <section className={panel}>
    <h3 className="text-sm font-bold">Daily demand · Historical replay</h3>
    <p>Bundled synthetic history ends 29 July 2025. Independent scenario inputs only. No bookings or reservations.</p>
    <form className="space-y-2" onChange={clear} onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const [originHub,destinationHub] = lanes[Number(data.get('lane'))]!;
      void load({originHub,destinationHub,cargoCategory:String(data.get('cargo')),predictionDate:String(data.get('date'))},
        {confirmedCargoKg:Number(data.get('confirmed')), availableLeasedCapacityKg:Number(data.get('leased')),
          securedSpotCapacityKg:Number(data.get('spot'))});
    }}>
      <label>Directional lane<select name="lane" className={field}>
        {lanes.map((pair,i) => <option key={i} value={i}>{pair.join(' → ')}</option>)}
      </select></label>
      <div className="grid grid-cols-2 gap-2">
        <label>Cargo category<select name="cargo" className={field}>
          <option value="general">general · independent replay</option>
          {cargo && cargo !== 'general' && <option>{cargo}</option>}
        </select></label>
        <label>Prediction date<input name="date" type="date" required defaultValue={replayDate} className={field}/></label>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries({confirmed:'Confirmed kg',leased:'Available leased kg',spot:'Secured spot kg'}).map(([name,label]) =>
          <label key={name}>{label}<input required type="number" min="0" max="1000000000" step="any" name={name} defaultValue="0" className={field}/></label>)}
      </div>
      <Button type="submit" disabled={loading}>{loading ? 'Forecasting…' : 'Run forecast'}</Button>
    </form>
    {error != null && <Failure error={error}/>}
    {report && f && <>
      <Volume row={f}/>
      {scenario && <>
        <p>Confirmed {kg(scenario.demand.confirmedCargoKg)} · Unconfirmed {kg(scenario.demand.unconfirmedForecastRemainderKg)}</p>
        <DemandBar confirmedCargoKg={scenario.demand.confirmedCargoKg} unconfirmedRemainderKg={scenario.demand.unconfirmedForecastRemainderKg}
          forecastScaleKg={Math.max(1,scenario.demand.forecastLaneDemandKg)}/>
        <p>Leased shortfall {kg(scenario.potentialCapacityShortageKg)} · Additional spot required {kg(scenario.additionalSpotCapacityRequiredKg)}</p>
        <p>Empirical range · {f.forecastRange ? kg(f.forecastRange.lowerKg)+' – '+kg(f.forecastRange.upperKg) : 'Unavailable'}</p>
      </>}
      {metrics?.selectedModel && metrics.performance && <div className="overflow-auto">
        <strong>{models[metrics.selectedModel]} selected by lowest chronological validation MAE</strong>
        <table className="w-full text-left tabular-nums">
          <thead><tr>{['Model','Validation MAE kg','Test MAE kg','Test RMSE kg','Test WAPE'].map(h=><th key={h} className="p-1">{h}</th>)}</tr></thead>
          <tbody>{Object.entries(metrics.performance).map(([key,{validation,test}]) =>
            <tr key={key} className={key===metrics.selectedModel?'bg-teal-50 font-semibold':''}>
              <td>{models[key as keyof typeof models]}</td><td>{validation.maeKg.toFixed(2)}</td>
              <td>{test.maeKg.toFixed(2)}</td><td>{test.rmseKg.toFixed(2)}</td>
              <td>{test.wapePercent == null ? 'Unavailable' : test.wapePercent.toFixed(2)+'%'}</td>
            </tr>)}</tbody>
        </table>
      </div>}
      <strong>Independent return lane</strong>
      <Volume row={report.reverse}/>
      <p>{f.warnings.join(' ')} No guaranteed load or revenue.</p>
    </>}
  </section>;
}

function AllocationPanel() {
  const prepared = usePlanningStore(s=>s.preparedRequest);
  const replay = usePlanningStore(s=>s.replay);
  const [batch,setBatch] = useState<PlanningRequest[]>([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<unknown>();
  const [result,setResult] = useState<Allocation>();
  const [demo,setDemo] = useState(false);
  function update(rows: PlanningRequest[]) {
    setBatch(rows);
    setResult(undefined);
    setError(undefined);
  }
  async function run(synthetic:boolean) {
    setDemo(synthetic);
    setBusy(true);
    setResult(undefined);
    setError(undefined);
    try { setResult(await (synthetic ? allocationReplay() : allocateConfirmed(batch))); }
    catch (err) { setError(err); }
    finally { setBusy(false); }
  }
  const display = result && allocationDisplay(result);
  return <section className={panel}>
    <h3 className="text-sm font-bold">Fleet allocation · Branch and bound</h3>
    <p>Run Simulation outside FR-001 replay, then add each validated shipment snapshot. Replace snapshots after editing. Up to five loads, one use per truck and driver.</p>
    <Button variant="outline" disabled={busy || replay || !prepared || (batch.length>=5 && !batch.some(r=>r.shipment.shipmentId===prepared.shipment.shipmentId))}
      onClick={()=>prepared && update([...batch.filter(r=>r.shipment.shipmentId!==prepared.shipment.shipmentId),prepared])}>Add or replace confirmed shipment</Button>
    {batch.map(r=><p key={r.requestId}>{r.shipment.shipmentId} · {kg(r.shipment.confirmedCargoKg)} · {r.requestId}
      <button disabled={busy} className="ml-2 underline" onClick={()=>update(batch.filter(x=>x!==r))}>Remove</button></p>)}
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || !batch.length} onClick={()=>void run(false)}>Allocate confirmed batch</Button>
      <Button variant="outline" disabled={busy} onClick={()=>void run(true)}>Run synthetic greedy trap</Button>
    </div>
    {busy && <p>Searching…</p>}
    {error != null && <Failure error={error}/>}
    {result && display && <>
      <strong>{demo ? 'Synthetic replay · Separate from batch' : 'Confirmed batch · Synthetic catalog'} · {result.status}</strong>
      <div className="rounded-xl bg-teal-50 p-3 tabular-nums">
        <p>Greedy {displayPaise(result.greedyPaise)}</p>
        <p>Best feasible {displayPaise(result.bestFeasiblePaise)}</p>
        <p>Savings {displayPaise(result.savingsPaise)} {display.percent}</p>
      </div>
      {result.assignments.map(a=><p key={a.shipmentId}>{a.shipmentId} → {a.vehicleId} · {a.ownershipType} · {a.driverId} · {displayPaise(a.costPaise)}</p>)}
      <p>{display.proven ? 'Minimum proven within supplied candidates' : 'Optimality unproven'} · {result.search.termination} · {result.search.exploredNodes} explored · {result.search.prunedNodes} pruned</p>
      {result.rejectedCandidates.map(r=><p key={r.id}>{r.shipmentId} · {r.vehicleId} · {r.status} · {r.reasons.join(', ').replaceAll('_',' ')}</p>)}
      <p>{result.scope} {result.warnings.join(' ')}</p>
    </>}
  </section>;
}

export function PlanningInsights() {
  return <div className="grid items-start gap-3 lg:grid-cols-2"><ForecastPanel/><AllocationPanel/></div>;
}
