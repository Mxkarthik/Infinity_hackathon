import { useState, useEffect } from 'react';
import { useStrategyStore } from '@/stores/strategy.store';
import { getRevisions } from '@/services/api/strategy.api';
import { envConfig } from '@/config';
import type { StrategyRevision } from '@/types/strategy.types';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, History } from 'lucide-react';
import { Badge, Button, Card, EmptyState, PlaceholderPanel, WorkflowPipelineBanner } from '@/components/ui';
import { RevisionComparison } from '@/features/route-simulation';
import { useDispatchStore, useSimulationStore } from '@/stores';
import { formatCurrencyInr, formatDateTimeShort } from '@/utils';

export function DecisionHistory() {
  const active = useStrategyStore(s=>s.active);
  return envConfig.strategyExecution === 'backend' ? <ServerHistory key={active?.strategyId} active={active}/> : <LegacyHistory/>;
}

function ServerHistory({active}:{active:StrategyRevision|null}) {
  const instructions = useStrategyStore(s=>s.instructions);
  const [rows,setRows]=useState<StrategyRevision[]>([]);
  const [error,setError]=useState('');
  useEffect(()=>{
    if (!active) return;
    let current=true;
    getRevisions(active.strategyId).then(list=>{if(current)setRows(list);})
      .catch(e=>{if(current)setError(e.message);});
    return ()=>{current=false;};
  },[active]);
  return <section className="space-y-3 text-sm">
    <Link className="underline" to="/fleet-planning">Fleet Planning</Link>
    <h2>Decision history · {active?.strategyId ?? 'Run Simulation first'}</h2>
    {error || (active && !rows.length && 'Loading revisions…')}
    {rows.map(row=><Card key={row.revision} className="space-y-2 p-4">
      <strong>Revision {row.revision} · {row.status} · {row.evaluatedAtIso}</strong>
      <p>{row.provenance.requestLabel} · {instructions[row.revision] ?? row.reason ?? 'Initial simulation'} {Object.entries(row.changes).map(([k,v])=>k+' = '+String(v)).join(', ')}</p>
      <p>Expenditure {formatCurrencyInr(row.result.recommendedStrategy?.modeledExpenditureInr)} · Estimated contribution {formatCurrencyInr(row.result.recommendedStrategy?.estimatedContributionInr)}</p>
      <p>{row.result.statusMessage} {row.comparison?.trace.join(' ')}</p>
    </Card>)}
  </section>;
}

function LegacyHistory() {
  const revisions = useSimulationStore((state) => state.revisions);
  const assignments = useDispatchStore((state) => state.assignments);
  const auditEvents = useDispatchStore((state) => state.auditEvents);

  const totalEntries = revisions.length + assignments.length + auditEvents.length;

  return (
    <div className="space-y-4">
      <WorkflowPipelineBanner activeStep="approve" />

      {/* Approved Dispatch Assignments */}
      {assignments.length > 0 ? (
        <PlaceholderPanel
          title="Approved transportation assignments (demo)"
          subtitle="Immutable snapshots of owner-approved truck and driver assignments"
          badgeText={`${assignments.length} record(s)`}
          badgeVariant="positive"
        >
          <div className="space-y-2.5">
            {assignments.map((a) => (
              <Card
                key={a.assignmentId}
                variant={a.assignmentStatus === 'cancelled' ? 'inset' : 'hero'}
                className="v27-interactive-card border-l-4 border-l-[#006452] p-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CheckCircle2
                      className={
                        a.assignmentStatus === 'cancelled'
                          ? 'h-4 w-4 text-[var(--text-subtle)]'
                          : 'h-4 w-4 text-[var(--color-emerald-600)]'
                      }
                      aria-hidden="true"
                    />
                    <span className="font-mono font-bold text-[var(--text-primary)]">
                      {a.assignmentId}
                    </span>
                    <Badge
                      variant={
                        a.assignmentStatus === 'cancelled' ? 'neutral' : 'positive'
                      }
                      className="capitalize"
                    >
                      {a.assignmentStatus}
                    </Badge>
                    <Badge variant="warning">{a.dataMode === 'api' ? 'API' : 'Demo'}</Badge>
                  </div>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {a.approvedAt ? `${formatDateTimeShort(a.approvedAt)} IST` : '—'}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                  Shipment <strong>{a.shipmentId}</strong> · Strategy{' '}
                  <strong>{a.strategyId}</strong> · Vehicle{' '}
                  <strong>{a.vehicleId}</strong> / Driver{' '}
                  <strong>{a.driverId}</strong> · Return:{' '}
                  <strong>
                    {a.returnFreightId ?? 'Empty return'} ({a.returnBookingStatus})
                  </strong>
                </p>
                {a.financialSnapshot.expectedRoundTripContributionInr !== null ? (
                  <p className="mt-1 text-[11px] font-medium text-[var(--color-teal-700)]">
                    Expected round-trip contribution snapshot:{' '}
                    {formatCurrencyInr(
                      a.financialSnapshot.expectedRoundTripContributionInr,
                    )}{' '}
                    (not guaranteed)
                  </p>
                ) : null}
              </Card>
            ))}
          </div>
        </PlaceholderPanel>
      ) : null}

      {/* Return-load & Approval Audit Events */}
      {auditEvents.length > 0 ? (
        <PlaceholderPanel
          title="Return-load & approval audit events"
          subtitle="Chronological log of return evaluations, owner approvals, and cancellations"
          badgeText={`${auditEvents.length} event(s)`}
          badgeVariant="brand"
        >
          <ul className="space-y-2 text-xs">
            {auditEvents.map((ev) => (
              <li
                key={ev.eventId}
                className="rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--surface-card)] px-3.5 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold">
                      {ev.eventId}
                    </span>
                    <Badge variant="neutral" className="text-[10px]">
                      {ev.eventType.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {formatDateTimeShort(ev.timestampIso)} IST
                  </span>
                </div>
                <p className="mt-1 font-medium text-[var(--text-primary)]">
                  {ev.summary}
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                  {ev.details.join(' · ')}
                </p>
              </li>
            ))}
          </ul>
        </PlaceholderPanel>
      ) : null}

      {/* Simulation Revision Log */}
      <PlaceholderPanel
        title="Decision revision log"
        subtitle="Versioned audit trail of initial plans, manual what-if updates, and confirmed changes"
        badgeText={revisions.length > 0 ? `${revisions.length} revision(s)` : 'Audit ledger'}
        badgeVariant={revisions.length > 0 ? 'brand' : 'neutral'}
        action={
          <Link to={revisions.length > 0 ? '/simulation' : '/fleet-planning'}>
            <Button variant="outline" size="sm">
              {revisions.length > 0 ? 'Open active simulation' : 'Start planning'}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        }
      >
        {totalEntries === 0 ? (
          <EmptyState
            icon={History}
            title="No strategy revisions recorded"
            description="Run a simulation, evaluate return loads, or confirm a demo truck/driver assignment to record immutable decision snapshots here."
          />
        ) : revisions.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No outbound simulation revisions yet.
          </p>
        ) : (
          <div className="space-y-3">
            {revisions.map((rev) => {
              const rec = rev.revisedResponse.recommendedStrategy;
              const prevShort =
                rev.previousResponse?.recommendedStrategy?.label.split(' — ')[0] ?? null;
              const revShort = rec?.label.split(' — ')[0] ?? 'None';
              return (
                <Card
                  key={rev.revisionId}
                  className="v27-interactive-card space-y-3 border-l-4 border-l-[#0d8874] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[var(--text-primary)]">
                        {rev.revisionId}
                      </span>
                      <Badge variant="brand" className="capitalize">
                        {rev.changeSource.replace('_', ' ')}
                      </Badge>
                      <span className="text-[var(--text-muted)]">
                        {formatDateTimeShort(rev.timestampIso)} IST
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                      {prevShort ? (
                        <>
                          <span>{prevShort}</span>
                          <ArrowRight className="h-3 w-3 text-[var(--text-subtle)]" aria-hidden="true" />
                        </>
                      ) : null}
                      <span>{revShort}</span>
                      {rec ? (
                        <Badge variant="positive">
                          {formatCurrencyInr(rec.modeledExpenditureInr)}
                        </Badge>
                      ) : (
                        <Badge variant="warning">{rev.revisedResponse.status}</Badge>
                      )}
                    </div>
                  </div>

                  {rev.ownerInstruction ? (
                    <p className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {rev.inputModality === 'voice' ? 'Voice' : 'Text'} instruction:
                      </span>{' '}
                      <em>&ldquo;{rev.ownerInstruction}&rdquo;</em>
                      {rev.interpretationSource ? (
                        <span className="ml-2 text-[10px] text-[var(--text-muted)]">
                          ({rev.interpretationSource})
                        </span>
                      ) : null}
                    </p>
                  ) : null}

                  {rev.changedFields.length > 0 ? (
                    <ul className="flex flex-wrap gap-2 text-[11px] text-[var(--text-secondary)]">
                      {rev.changedFields.map((ch) => (
                        <li
                          key={ch.field}
                          className="rounded-full border border-[var(--border-default)] bg-[var(--surface-subtle)] px-2.5 py-0.5"
                        >
                          {ch.label}: {String(ch.previousValue ?? 'None')} →{' '}
                          <strong>{String(ch.proposedValue ?? 'None')}</strong>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  {rev.previousResponse && rev.revisedResponse.recommendedStrategy ? (
                    <RevisionComparison revision={rev} />
                  ) : null}
                </Card>
              );
            })}
          </div>
        )}
      </PlaceholderPanel>
    </div>
  );
}
