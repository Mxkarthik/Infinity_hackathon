// Scenario calculations only: never admitted to the verified fleet or dispatch pipeline.
const { fuelLitres, fuelCostPaise, driverCostPaise, handlingCostPaise, sumIncrementalPaise } = require("../finance/costCalculator");
const { contributionPaise, contributionMarginPercent, utilizationPercent, costPerTonnePaise } = require("../finance/contribution");
const { inrToPaise, paiseToInr } = require("../shared/money");
const { simulation } = require("./responseMapper");
const configured = (name, fallback) => {
  const raw = process.env["PLANNING_" + name];
  const value = raw === undefined || raw === "" ? fallback : Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};
const money = n => paiseToInr(n);
const amount = n => inrToPaise(n);
const round = n => Math.round(n * 100) / 100;

async function evaluateEstimated(plan, routing, tolls, now) {
  const evaluatedAt = now();
  const originalShipment = plan.shipment;
  const originalHardConstraints = plan.constraints.hardConstraints;
  const staleSchedule = Date.parse(originalHardConstraints.latestDeliveryDeadlineIso) <= evaluatedAt ||
    Date.parse(originalShipment.deliveryDeadlineIso) <= evaluatedAt;
  const effectivePlan = staleSchedule ? (() => {
    const departure = Math.max(evaluatedAt, Date.parse(originalHardConstraints.earliestDepartureIso));
    const departureIso = new Date(departure).toISOString();
    const deadlineIso = new Date(departure + originalHardConstraints.deliveryAllowanceMinutes * 60000).toISOString();
    return {
      ...plan,
      shipment: {...originalShipment, pickupWindowStartIso:departureIso, deliveryDeadlineIso:deadlineIso},
      constraints: {...plan.constraints, hardConstraints:{
        ...originalHardConstraints, earliestDepartureIso:departureIso, latestDeliveryDeadlineIso:deadlineIso,
      }},
    };
  })() : plan;
  const { shipment: s, operationalCosts: o, constraints: {hardConstraints: h, preferences: p} } = effectivePlan;
  const assumptions = {
    diesel: o.dieselPriceInrPerLitre ?? configured("DIESEL_INR_PER_LITRE", 95),
    petrol: o.petrolPriceInrPerLitre ?? configured("PETROL_INR_PER_LITRE", 105),
    defaultMileage: configured("MILEAGE_KM_PER_LITRE", 5) || 5,
    driver: o.driverVariableCostInrPerHour ?? configured("DRIVER_INR_PER_HOUR", 200),
    handling: o.loadingAndHandlingInr ?? configured("HANDLING_INR", 300),
    maintenance: configured("MAINTENANCE_INR_PER_KM", 2.5),
    lease: configured("LEASE_INR_PER_KM", 4),
    spot: configured("SPOT_HIRE_INR_PER_KM", 12),
    toll: configured("TOLL_INR_PER_KM", 2),
    idle: configured("TRAFFIC_IDLE_LITRES_PER_HOUR", 1.5),
    co2KgPerLitre: configured("CO2_KG_PER_LITRE", 2.68) || 2.68,
    emptyMileageFactor: configured("EMPTY_MILEAGE_FACTOR", 1.2) || 1.2,
    penalty: configured("DELAY_PENALTY_INR_PER_HOUR", 0),
  };
  const disclosures = [
    "Estimated planning only: freight revenue and fleet catalog are synthetic; no operational verification or dispatch clearance.",
    "TomTom supplies road geometry and time-dependent ETA; truck dimensions, body compatibility, access and duty clearance require confirmation.",
    "Cost inputs are scenario assumptions unless route toll evidence explicitly identifies a verified tariff. Spot hire is modeled as vehicle-only, with fuel, driver and maintenance separate; no expired or unscoped quote is used.",
    "Remote vehicles are considered when local fleet has no capacity; TomTom inbound mobilization time and cost plus estimated return-to-base expense included. Local fleet takes priority otherwise.",
    "Return geometry/time estimated from outbound distance/time; reverse toll and traffic not verified. Unknown return match probability uses conservative zero revenue, not a prediction.",
    "FR-001 only: synthetic history of 30 matches / 40 trips (75%) for FR-003 at ₹3,200, conditional on capacity. No booking guaranteed.",
    "Traffic fuel is incremental idling allowance from provider route delay, when available; no extra driver charge for delay already in ETA. No contractual penalty assumed unless configured.",
    ...(staleSchedule ? ["The synthetic shipment schedule had expired; this estimate uses a fresh departure and the configured delivery allowance. This does not update or authorize the operational schedule."] : []),
    "Assumptions: " + JSON.stringify(assumptions),
  ];
  const candidates = [];
  const base = v => ({id:v.vehicleId, shipmentId:s.shipmentId, vehicleId:v.vehicleId,
    driverId:v.driver.driverId, ownershipType:v.ownershipType, vehicleCapacityKg:v.payloadCapacityKg,
    synthetic:true, source:"Synthetic fleet catalog · estimated planning", evaluatedAtIso:new Date(now()).toISOString()});
  const reject = (v, reasons, status="infeasible") => candidates.push({...base(v), status, reasons});
  const vehicles = [], repositionVehicles=[];
  for (const v of plan.vehicleCandidates) {
    const reasons = [];
    if (v.payloadCapacityKg < Math.max(s.confirmedCargoKg,h.minPayloadKg)) reasons.push("insufficient_payload");
    if (h.pinnedVehicleId && v.vehicleId !== h.pinnedVehicleId) reasons.push("not_pinned_vehicle");
    if (h.vehicleSelectionMode !== "automatic" && h.vehicleSelectionMode !== v.ownershipType+"_only") reasons.push("ownership_mode");
    if (v.eligibilityStatus === "ineligible") reasons.push("catalog_ineligible");
    if (["on_trip","unavailable"].includes(v.driver.availabilityStatus)) reasons.push("driver_unavailable");
    if (reasons.length) { reject(v,reasons); continue; }
    const truckProfile={heightMetres:3.5,widthMetres:2.5,lengthMetres:v.payloadCapacityKg>=12000?10:8,
      grossVehicleWeightKg:v.payloadCapacityKg+6000,axleCount:v.payloadCapacityKg>=12000?3:2};
    (v.requiresRepositioning || v.currentHub!==s.origin?repositionVehicles:vehicles).push({vehicleId:v.vehicleId,truckProfile});
  }
  // Existing local fleet has priority; when no local capacity exists, price real
  // inbound mobilization and include it in elapsed delivery time and total cost.
  if(vehicles.length) for(const g of repositionVehicles) reject(plan.vehicleCandidates.find(v=>v.vehicleId===g.vehicleId),["outside_local_fleet_scope"],"unresolved");
  if (vehicles.length || repositionVehicles.length) {
    let result;
    try { if(vehicles.length)result = await routing.getRoutes({request:effectivePlan,vehicles}); }
    catch (error) {
      for (const v of vehicles) reject(plan.vehicleCandidates.find(x=>x.vehicleId===v.vehicleId),[error.code || "route_provider_unavailable"],"unresolved");
    }
    const groups=result?.groups??[];
    if(!vehicles.length) {
      const mobilized=await Promise.allSettled(repositionVehicles.map(async g=>{
        const v=plan.vehicleCandidates.find(x=>x.vehicleId===g.vehicleId);
        const from={...effectivePlan,shipment:{...s,origin:v.currentHub,originCoordinates:v.coordinates,destination:s.origin,destinationCoordinates:s.originCoordinates}};
        const inbound=await routing.getRoutes({request:from,vehicles:[g]});
        const route=inbound.groups[0].routes.filter(r=>!r.routeWarnings.includes("PEDESTRIAN_SECTION")&&!r.restrictedSections?.some(x=>!x.endpointConnector)&&
          (p.allowTollRoads||!r.tollSections.length)).sort((a,b)=>a.travelDurationMinutes-b.travelDurationMinutes)[0];
        if(!route)throw new Error("No modeled mobilization route");
        const depart=new Date(Date.parse(route.estimatedArrivalTimeIso)).toISOString();
        const elapsed=route.travelDurationMinutes;
        if(elapsed>=h.deliveryAllowanceMinutes||Date.parse(depart)>=Math.min(Date.parse(s.deliveryDeadlineIso),Date.parse(h.latestDeliveryDeadlineIso)))throw new Error("Mobilization exceeds allowance");
        const adjusted={...effectivePlan,constraints:{...effectivePlan.constraints,hardConstraints:{...h,earliestDepartureIso:depart}}};
        const outbound=await routing.getRoutes({request:adjusted,vehicles:[g]});
        return {...outbound.groups[0],reposition:route};
      }));
      mobilized.forEach((entry,i)=>entry.status==="fulfilled"?groups.push(entry.value):
        reject(plan.vehicleCandidates.find(v=>v.vehicleId===repositionVehicles[i].vehicleId),["mobilization_unavailable_or_exceeds_allowance"],"unresolved"));
    }
    for (const group of groups) {
      const v = plan.vehicleCandidates.find(x=>x.vehicleId===group.vehicleId);
      for (const r of group.routes) {
        const c={...base(v),id:v.vehicleId+"-"+r.routeId,routeId:r.routeId,route:r};
        const reposition=group.reposition;
        const repositionMinutes=reposition?.travelDurationMinutes??0;
        const duration=r.travelDurationMinutes+h.loadingUnloadingMinutes+repositionMinutes;
        const start=Date.parse(r.departureTimeIso);
        const slack=Math.min(h.deliveryAllowanceMinutes,(Math.min(Date.parse(s.deliveryDeadlineIso),Date.parse(h.latestDeliveryDeadlineIso))-start)/60000+repositionMinutes)-duration;
        const reasons=[];
        if (slack < 0) reasons.push("missed_delivery_deadline");
        if (v.driver.remainingPermittedDutyMinutes !== null && duration > v.driver.remainingPermittedDutyMinutes) reasons.push("insufficient_known_driver_duty");
        if (r.routeWarnings.includes("PEDESTRIAN_SECTION") || r.restrictedSections?.some(x=>!x.endpointConnector)) reasons.push("unsupported_truck_section");
        if (!p.allowTollRoads && r.tollSections.length) reasons.push("toll_avoidance_conflict");
        const distance=r.distanceKm, mileage=o.mileageOverrideKmPerLitre??v.effectiveMileageKmPerLitre??assumptions.defaultMileage;
        const price=v.fuelType==="petrol"?assumptions.petrol:assumptions.diesel;
        const emissionFactor=v.fuelType==="petrol"?configured("PETROL_CO2_KG_PER_LITRE",2.31):assumptions.co2KgPerLitre;
        const spot=v.ownershipType==="spot";
        let toll;
        try { toll=await tolls.evaluate({route:r,profile:group.truckProfile,toll:{vehicleClass:group.truckProfile.axleCount+"AxlesTruck",paymentMethod:"FASTag"}}); } catch {}
        if (!Number.isFinite(toll?.totalTollInr)) toll={routeId:r.routeId,status:"estimated",source:o.tollCost.status==="specified"?"owner_planning_input":"planning_distance_assumption",currency:"INR",retrievedAtIso:new Date(now()).toISOString(),
          totalTollInr:o.tollCost.amountInr??(p.allowTollRoads?round(distance*assumptions.toll):0)};
        const baseLitres=fuelLitres(distance,mileage);
        const trafficLitres=r.trafficDelayMinutes==null?null:r.trafficDelayMinutes/60*assumptions.idle;
        const lease=o.fixedLeaseCost.amountInr??distance*assumptions.lease;
        const maint=o.maintenanceCost.amountInr??distance*assumptions.maintenance;
        const lines={fuel:fuelCostPaise(distance,mileage,price),trafficFuel:amount((trafficLitres??0)*price),
          toll:amount(toll.totalTollInr),driver:driverCostPaise(duration-repositionMinutes,assumptions.driver),handling:handlingCostPaise(assumptions.handling),
          maintenance:amount(maint),lease:spot?"not_applicable":amount(lease),spotQuotation:spot?amount(distance*assumptions.spot):"not_applicable",
          delayPenalty:amount(Math.max(0,-slack)/60*assumptions.penalty)};
        const prob=s.shipmentId==="FR-001"&&s.origin==="Anakapalli"&&s.destination==="Visakhapatnam"&&v.payloadCapacityKg>=6000?30/40:0;
        const returnCommon=amount(toll.totalTollInr)+driverCostPaise(r.travelDurationMinutes,assumptions.driver)+amount(maint)+amount(spot?distance*assumptions.spot:lease);
        const empty=returnCommon+fuelCostPaise(distance,mileage*assumptions.emptyMileageFactor,price);
        const loaded=returnCommon+fuelCostPaise(distance,mileage,price)+handlingCostPaise(assumptions.handling)+driverCostPaise(h.loadingUnloadingMinutes,assumptions.driver);
        lines.emptyReturn=Math.round((1-prob)*empty);
        lines.loadedReturn=Math.round(prob*loaded);
        const repositionKm=reposition?.distanceKm??0;
        // Actual inbound geometry; equivalent reverse distance is only an estimate.
        if(reposition)lines.reposition=2*(fuelCostPaise(repositionKm,mileage*assumptions.emptyMileageFactor,price)
          +driverCostPaise(repositionMinutes,assumptions.driver)+amount(repositionKm*(assumptions.maintenance+(p.allowTollRoads?assumptions.toll:0)+(spot?assumptions.spot:assumptions.lease))));
        const expectedReturnRevenue=prob*3200;
        const revenue=s.freightRevenueInr+expectedReturnRevenue;
        const total=sumIncrementalPaise(lines).totalIncrementalPaise;
        const profit=contributionPaise(revenue,total);
        const f={vehicleId:v.vehicleId,routeId:r.routeId,currency:"INR",linesPaise:lines,missingExpenses:[],
          financialCompleteness:"complete_modeled",comparable:reasons.length===0,isAllInclusiveSpotQuote:false,
          estimatedContributionInr:money(profit),contributionMarginPercent:contributionMarginPercent(profit,revenue),
          capacityUtilizationPercent:utilizationPercent(s.confirmedCargoKg,v.payloadCapacityKg),
          costPerTonneInr:money(costPerTonnePaise(total,s.confirmedCargoKg)),deliveryTimeSlackMinutes:slack,
          expectedRevenueInr:revenue,expectedReturnRevenueInr:expectedReturnRevenue,
          tripEstimate:{outboundRevenueInr:s.freightRevenueInr,returnMatchProbability:prob||null,expectedReturnRevenueInr:expectedReturnRevenue,
            outboundFuelLitres:round(baseLitres),trafficFuelLitres:trafficLitres===null?null:round(trafficLitres),
            estimatedOutboundCo2Kg:round(baseLitres*emissionFactor),
            estimatedTrafficCo2Kg:trafficLitres===null?null:round(trafficLitres*emissionFactor),
            emptyReturnIfUnmatchedInr:money(empty),loadedReturnIfMatchedInr:money(loaded),estimatedProfitPerKmInr:round(money(profit)/(2*(distance+repositionKm))),
            estimatedRoundTripKm:round(2*(distance+repositionKm)),repositionKm:round(repositionKm),repositionMinutes:round(repositionMinutes),dispatchReady:false,
            assumptions:{...assumptions,co2KgPerLitre:emissionFactor,effectiveMileageKmPerLitre:mileage,
              fuelType:v.fuelType==="petrol"?"petrol":"diesel"}}};
        candidates.push({...c,status:reasons.length?"infeasible":"feasible",reasons,costPaise:total,completionMinutes:duration,
          route:{...r,tollResult:toll,financialEvaluation:f}});
      }
    }
  }
  const response=simulation(effectivePlan,{candidates,estimatedPlanning:true,disclosures},new Date(now()).toISOString());
  if(routing.enrichTraffic && response.recommendedStrategy){
    const selected=[response.recommendedStrategy,...response.alternatives];
    const unique=new Map();
    for(const item of selected)if(!unique.has(item.routeId)&&unique.size<1)unique.set(item.routeId,candidates.find(c=>c.id===item.strategyId).route);
    await routing.enrichTraffic([...unique.values()],4);
    for(const item of selected){
      const r=unique.get(item.routeId);
      if(r){item.trafficSegments=r.trafficSegments;item.trafficExpiresAtIso=r.trafficExpiresAtIso;item.flowStatus=r.flowStatus;}
    }
  }
  return response;
}
module.exports={evaluateEstimated};
