const { label, evaluateReplay } = require("./fr001Replay");
const { initial, revision, key } = require("./schemas");
const { applyChanges, attachToll } = require("./decisionPatch");
const { compare } = require("./strategyComparator");
const { createStrategyRepository } = require("./strategyRepository");
const { FleetRecord, loadFleet } = require("../optimization/candidateBuilder");

function createStrategyService({ optimization, repository = createStrategyRepository(),
  enableReplay = process.env.ENABLE_FR001_REPLAY === "true", resolveFleetEvidence = () => loadFleet(), now = Date.now }) {

  function write(owner, id, token, body) {
    const payload = (id ? revision : initial).parse(body);
    return repository.write({owner, id, key: key.parse(token), payload}, async previous => {
      const changes = previous ? payload.changes : {};
      const {request, ownerToll} = previous ? applyChanges(previous, changes, now()) :
        {request:payload, ownerToll:null};
      let result, available;
      if (request.metadata.dataSourceLabel === label) {
        ({result, available} = await evaluateReplay(request, enableReplay));
      } else if (request.metadata.planningMode === "estimated" && request.dataMode === "mock" &&
          request.shipment.isSynthetic && request.shipment.sourceMode === "existing_freight") {
        result = await optimization.evaluateEstimated(structuredClone(request));
        available = false;
      } else {
        let fleet;
        try {
          const records = await resolveFleetEvidence(structuredClone(request));
          fleet = FleetRecord.array().parse(records ?? []);
        } catch {
          fleet = [];
        }
        attachToll(fleet, request, ownerToll, changes.ownerToll);
        result = await optimization.evaluateWithFleet(structuredClone(request),fleet);
        available = fleet.length > 0;
      }
      const comparison = previous ? compare(previous.result,result,changes) : null;
      return {
        request, ownerToll, result, changes, reason: previous ? payload.reason : null,
        evaluatedAtIso: result.metadata.generatedAtIso, status: result.status,
        constraintResults: result.constraintResults, comparison,
        provenance: { ...result.metadata, fleetSnapshotAvailable: available,
          planningSource: request.metadata.source, requestLabel: request.metadata.dataSourceLabel },
      };
    });
  }
  return {
    create: (owner,token,body) => write(owner,null,token,body),
    reevaluate: write,
    latest: (owner,id) => repository.latest(owner,id),
    revisions: (owner,id) => repository.revisions(owner,id),
  };
}

module.exports = { createStrategyService };
