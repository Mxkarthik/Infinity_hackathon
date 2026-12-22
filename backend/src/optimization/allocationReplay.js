// Phase 05's fixed greedy trap. Only the authenticated local demo server loads
// this module. No request body, fleet lookup, operational route or dispatch.
const { solveAssignment } = require('./assignmentSolver');
const { allocation } = require('./responseMapper');

function allocationReplay() {
  const evaluatedAtIso = new Date().toISOString();
  function group(shipmentId, leased, spot) {
    const candidates = [leased, spot].map((costPaise, index) => {
      const vehicleId = index ? 'spot' + shipmentId : 'shared';
      return {
        id: shipmentId + index, shipmentId, vehicleId, driverId: 'driver-' + vehicleId,
        ownershipType: index ? 'spot' : 'leased', completionMinutes: 10, costPaise,
        status: 'feasible', synthetic: true, source: 'Synthetic greedy trap', evaluatedAtIso,
        routeId: null,
      };
    });
    return { shipmentId, candidates };
  }
  const batches = [group('A', 800000, 1200000), group('B', 1000000, 1800000)];
  const result = allocation(solveAssignment(batches), batches);
  result.warnings.push('Synthetic cost fixture only. No live fleet, route or dispatch.');
  return result;
}

module.exports = { allocationReplay };
