const { createStrategyService } = require("../../src/strategy/strategyService");
const { createOptimizationService } = require("../../src/optimization/optimizationService");
const { createRoutingService } = require("../../src/routing/routingService");
const { geometryId } = require("../../src/routing/geometry");
const { createTollService } = require("../../src/tolls/tollService");
const { syntheticRequest } = require("./planning");
// Synthetic provider responses and fleet. Exercise production normalization, tolls and finance.
const start = "2030-01-01T02:30:00Z";
const end = "2030-01-02T00:00:00Z";
const now = () => Date.parse(start);
const routeId = geometryId([[70,10],[71,11]]);
const manual = { routeId, vehicleClass:"3AxlesTruck", paymentMethod:"FASTag", ownerConfirmed:true,
  confirmedAtIso:start, expiresAtIso:end, totalTollInr:250, evidence:"synthetic" };
const update = (changes, expectedRevision = 1) => ({ changes, expectedRevision, reason:"Synthetic change" });

function fixture({spot = false, toll = true, repository} = {}) {
  const request = syntheticRequest();
  const { shipmentId, origin, destination, confirmedCargoKg } = request.shipment;
  const fleet = [];
  const state = { minutes:120, calls:0 };
  if (spot) {
    const v = structuredClone(request.vehicleCandidates[0]);
    v.vehicleId = "other";
    v.driver.driverId = "other-driver";
    v.ownershipType = "spot";
    v.spotQuotation = { quotationId:"q", amountInr:3600, validUntilIso:end, excludedExpenses:[],
      includedExpenses:["fuel","driver","handling","maintenance","toll"] };
    request.vehicleCandidates.push(v);
  }
  for (const vehicle of structuredClone(request.vehicleCandidates)) {
    fleet.push({ shipmentId, origin, destination, confirmedCargoKg, vehicle, source:"synthetic",
      isSynthetic:true, verifiedAtIso:start, validUntilIso:end, availabilityStatus:"available",
      approvedRouteIds:[routeId], paidDutyMinutes:150,
      truckProfile:{ heightMetres:3, widthMetres:2, lengthMetres:8, grossVehicleWeightKg:14000, axleCount:3 },
      toll:{ vehicleClass:"3AxlesTruck", paymentMethod:"FASTag", manual:toll ? [manual] : [] },
      quotationScope: vehicle.spotQuotation ? { quotationId:"q", vehicleId:vehicle.vehicleId,
        shipmentId, origin, destination, currency:"INR" } : undefined,
    });
  }
  const routingService = createRoutingService({now,client:{calculateRoute: async input => {
    state.calls++;
    state.allowTollRoads = input.allowTollRoads;
    return { retrievedAtIso:start, latencyMs:1, data:{routes:[{
      summary:{lengthInMeters:100000,travelTimeInSeconds:state.minutes*60,trafficDelayInSeconds:60,
        departureTime:start,arrivalTime:new Date(now()+state.minutes*60000).toISOString()},
      sections:[{sectionType:"TRAVEL_MODE",travelMode:"truck"}],
      legs:[{points:[{longitude:70,latitude:10},{longitude:71,latitude:11}]}],
    }]} };
  }}});
  const tollService = createTollService({now,nhai:{lookup:()=>null},dataset:{lookup:()=>({warning:"TEST"})}});
  const deps = {now,routingService,tollService,resolveFleetEvidence:async () => fleet};
  const service = createStrategyService({...deps,repository,optimization:createOptimizationService(deps)});
  return {request, fleet, state, service, deps,
    create: () => service.create("demo","initial",request),
    revise: (row,changes,key = "edit") => service.reevaluate("demo",row.strategyId,key,update(changes,row.revision))};
}

module.exports = {fixture, manual, start, end, update};
