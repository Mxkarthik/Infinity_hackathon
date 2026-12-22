const { integer, nonnegative } = require("../shared/money");

const MAX_SHIPMENTS = 5;
const MAX_VEHICLES = 10;
const compareId = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function compareCandidates(a, b) {
  return a.costPaise - b.costPaise || a.completionMinutes - b.completionMinutes || compareId(a.id, b.id);
}

// The greedy baseline uses the submitted shipment order. It can dead-end
// even when an assignment exists, so it is only an initial upper bound.
function greedy(groups) {
  const assignments = [];
  for (const group of groups) {
    const next = group.options.find(c => assignments.every(a =>
      a.vehicleId !== c.vehicleId && a.driverId !== c.driverId));
    if (!next) return null;
    assignments.push(next);
  }
  return { assignments, costPaise: assignments.reduce((sum, c) => integer(sum + c.costPaise), 0) };
}

function solveAssignment(batches, { maxNodes = 100000, timeoutMs = 250, clock = () => performance.now() } = {}) {
  if (!batches.length || batches.length > MAX_SHIPMENTS ||
      new Set(batches.map(b => b.shipmentId)).size !== batches.length ||
      !Number.isSafeInteger(maxNodes) || maxNodes < 1 || maxNodes > 100000 ||
      !Number.isFinite(timeoutMs) || timeoutMs < 0 || timeoutMs > 250) throw new RangeError("Invalid search limits or batch");
  const start = clock();
  const groups = batches.map(({ shipmentId, candidates }) => {
    if (!shipmentId || candidates.length > MAX_VEHICLES * 3) throw new RangeError("Invalid candidate group");
    const options = candidates.filter(c => c.status === "feasible");
    for (const c of options) {
      if (c.shipmentId !== shipmentId || !c.id || !c.driverId || !c.vehicleId) throw new Error("Missing assignment identity");
      integer(nonnegative(c.costPaise));
      nonnegative(c.completionMinutes);
    }
    return { shipmentId, options: options.sort(compareCandidates) };
  });
  const unresolved = batches.some(b => !b.candidates.length || b.candidates.some(c => c.status === "unresolved"));
  const baseline = greedy(groups);
  let incumbent = baseline;
  groups.sort((a,b) => a.options.length - b.options.length || compareId(a.shipmentId, b.shipmentId));
  const vehicles = new Set(), drivers = new Set(), selected = [];
  const available = c => !vehicles.has(c.vehicleId) && !drivers.has(c.driverId);
  let exploredNodes = 0, prunedNodes = 0, stopped = null;

  function visit(depth, cost) {
    if (exploredNodes >= maxNodes) stopped = "node_limit";
    else if (clock() - start >= timeoutMs) stopped = "time_limit";
    if (stopped) return;
    exploredNodes++;
    // Relax conflicts BETWEEN remaining shipments. Their independently
    // cheapest still-available rows sum to an admissible lower bound.
    let bound = cost;
    for (let i = depth; i < groups.length; i++) {
      const cheapest = groups[i].options.find(available);
      if (!cheapest) { prunedNodes++; return; }
      bound = integer(bound + cheapest.costPaise);
    }
    if (incumbent && bound >= incumbent.costPaise) { prunedNodes++; return; }
    if (depth === groups.length) {
      incumbent = { assignments: selected.slice(), costPaise: cost };
      return;
    }
    for (const c of groups[depth].options) {
      if (!available(c)) { prunedNodes++; continue; }
      vehicles.add(c.vehicleId);
      drivers.add(c.driverId);
      selected.push(c);
      visit(depth + 1, integer(cost + c.costPaise));
      selected.pop();
      drivers.delete(c.driverId);
      vehicles.delete(c.vehicleId);
      if (stopped) return;
    }
  }
  visit(0, 0);
  const completed = stopped === null;
  const status = incumbent ? "success" : !completed || unresolved ? "insufficient_data" : "no_feasible_plan";
  return {
    status, assignments: incumbent?.assignments ?? [],
    bestFeasiblePaise: incumbent?.costPaise ?? null, greedyPaise: baseline?.costPaise ?? null,
    savingsPaise: baseline && incumbent ? baseline.costPaise - incumbent.costPaise : null,
    search: { exploredNodes, prunedNodes, completed, termination: stopped ?? "completed",
      optimalityEstablished: completed && !!incumbent && !unresolved, unresolved,
      durationMs: clock() - start },
  };
}

module.exports = { compareCandidates, solveAssignment, MAX_SHIPMENTS, MAX_VEHICLES };
