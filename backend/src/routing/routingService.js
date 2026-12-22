const { createTomTomClient, ProviderError } = require("./tomtomClient");
const { GeocodeSchema, ProviderSchema } = require("./schemas");
const { routeGeometry, matchFlow, sampleRoute } = require("./geometry");

const required = ["heightMetres", "widthMetres", "lengthMetres", "grossVehicleWeightKg", "axleCount"];

function normalizeRoutes(response, profile, nowMs) {
  const parsed = ProviderSchema.safeParse(response.data);
  if (!parsed.success) throw new ProviderError("TOMTOM_INVALID_RESPONSE");
  const { retrievedAtIso, latencyMs } = response;
  const retrieved = Date.parse(retrievedAtIso);
  const missing = required.filter(key => profile[key] === undefined);
  const routes = new Map();
  for (const { legs, summary, sections } of parsed.data.routes) {
    const { routeId, routeGeometry: geometry, tollSections, trafficSegments, restrictedSections } = routeGeometry(legs, sections);
    if (routes.has(routeId)) continue;
    const departure = Date.parse(summary.departureTime);
    const arrival = Date.parse(summary.arrivalTime);
    if (arrival <= departure || Math.abs(arrival - departure - summary.travelTimeInSeconds * 1000) > 1000) {
      throw new ProviderError("TOMTOM_INVALID_RESPONSE");
    }
    const expires = retrieved + 300000;
    const delay = summary.trafficDelayInSeconds;
    const trafficDataStatus = nowMs >= expires || departure < retrieved - 300000 ? "stale"
      : departure > retrieved + 1000 ? "predicted" : delay == null ? "unknown" : "current_estimate";
    const warnings = ["TRUCK_RESTRICTIONS_NOT_FULLY_VERIFIED"];
    if (missing.length) warnings.push("INCOMPLETE_TRUCK_PROFILE");
    if (!sections.some(s => s.sectionType === "TRAVEL_MODE")) warnings.push("TRAVEL_MODE_UNCONFIRMED");
    if (sections.some(s => s.sectionType === "TRAVEL_MODE" && s.travelMode !== "truck")) {
      warnings.push("NON_TRUCK_SECTION");
    }
    if (sections.some(s => s.sectionType === "PEDESTRIAN")) warnings.push("PEDESTRIAN_SECTION");
    if (sections.some(s => s.sectionType === "LOW_EMISSION_ZONE")) warnings.push("LOW_EMISSION_ZONE");
    routes.set(routeId, {
      routeId, routeGeometry: geometry, tollSections, restrictedSections, trafficSegments: trafficDataStatus === "stale" ? [] : trafficSegments,
      distanceKm: summary.lengthInMeters / 1000,
      travelDurationMinutes: summary.travelTimeInSeconds / 60,
      trafficDelayMinutes: delay == null ? null : delay / 60,
      departureTimeIso: summary.departureTime, estimatedArrivalTimeIso: summary.arrivalTime,
      provider: "tomtom", retrievedAtIso, latencyMs, trafficDataStatus,
      trafficExpiresAtIso: new Date(expires).toISOString(),
      truckProfileCompleteness: missing.length ? "incomplete" : "complete",
      missingTruckFields: missing, routeWarnings: warnings,
      tollResult: {
        routeId, currency: "INR", source: "not_evaluated", status: "unavailable",
        totalTollInr: null, retrievedAtIso,
      },
    });
  }
  if (!routes.size) throw new ProviderError("NO_ROUTES", 422);
  return [...routes.values()];
}

function createRoutingService({ now = Date.now, client = createTomTomClient({ now }) } = {}) {
  const routeCache=new Map();
  function remember(routes){
    for(const r of routes){routeCache.set(r.routeId,{route:r,time:now()});if(routeCache.size>100)routeCache.delete(routeCache.keys().next().value);}
    return routes;
  }
  async function refreshTraffic(routeId){
    const cached=routeCache.get(routeId);
    if(!cached||now()-cached.time>1200000)throw new ProviderError("ROUTE_REFRESH_REQUIRED",422);
    const route={...cached.route,trafficSegments:[],trafficDataStatus:"unknown"};
    await enrichTraffic([route],4);
    return {routeId,trafficSegments:route.trafficSegments,trafficExpiresAtIso:route.trafficExpiresAtIso,flowStatus:route.flowStatus};
  }
  async function resolve(name, coordinates) {
    if (coordinates) return { coordinates, source: "planning_request", retrievedAtIso: null };
    const response = await client.geocode(name);
    const parsed = GeocodeSchema.safeParse(response.data);
    if (!parsed.success) throw new ProviderError("TOMTOM_INVALID_RESPONSE");
    const { results } = parsed.data;
    if (!results.length) throw new ProviderError("LOCATION_NOT_FOUND", 422);
    if (results.length > 1) throw new ProviderError("AMBIGUOUS_LOCATION", 422);
    const { lat, lon } = results[0].position;
    return { coordinates: { latitude: lat, longitude: lon }, source: "tomtom", retrievedAtIso: response.retrievedAtIso };
  }

  async function getRoutes({ request, vehicles }) {
    const { shipment, constraints } = request;
    const [from, to] = await Promise.all([
      resolve(shipment.origin, shipment.originCoordinates),
      resolve(shipment.destination, shipment.destinationCoordinates),
    ]);
    const origin = from.coordinates;
    const destination = to.coordinates;
    const plan = { ...request, shipment: { ...shipment, originCoordinates: origin, destinationCoordinates: destination } };
    const earliest = Math.max(Date.parse(shipment.pickupWindowStartIso),
      Date.parse(constraints.hardConstraints.earliestDepartureIso));
    const departAt = earliest <= now() ? "now" : new Date(Math.ceil(earliest / 1000) * 1000).toISOString();
    const profiles = new Map();
    for (const { truckProfile } of vehicles) {
      const key = JSON.stringify(truckProfile);
      if (!profiles.has(key)) profiles.set(key, truckProfile);
    }
    const results = await Promise.all([...profiles].map(async ([key, profile]) => {
      const response = await client.calculateRoute({
        origin, destination, profile, departAt, allowTollRoads: constraints.preferences.allowTollRoads,
      });
      return [key, response];
    }));
    const evaluatedAt = now();
    const groups = new Map(results.map(([key, response]) =>
      [key, remember(normalizeRoutes(response, profiles.get(key), evaluatedAt))]));
    return {
      plan, locations: { origin: from, destination: to }, evaluatedAtIso: new Date(evaluatedAt).toISOString(),
      groups: vehicles.map(vehicle => ({ ...vehicle, routes: groups.get(JSON.stringify(vehicle.truckProfile)) })),
    };
  }

  async function enrichTraffic(routes, samples=4) {
    if (!client.flowSegment) return routes;
    await Promise.all(routes.map(async route=>{
      const results=await Promise.allSettled(sampleRoute(route,samples).map(point=>{
        let timer;
        const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new ProviderError("FLOW_TIMEOUT",504)),3500);timer.unref?.();});
        return Promise.race([Promise.resolve().then(()=>client.flowSegment(point)),timeout]).finally(()=>clearTimeout(timer));
      }));
      const matched=results.flatMap(r=>r.status==="fulfilled"?matchFlow(route,r.value):[]);
      // Future routing ETA is not evidence of future segment speed. Display current flow only.
      const observed=route.trafficDataStatus==="current_estimate"?route.trafficSegments.map(s=>({...s,kind:"observed",source:"tomtom_routing_section"})):[];
      route.trafficSegments=[...observed,...matched];
      route.segmentPredictionStatus="unavailable";
      route.flowStatus=matched.length?"matched":results.some(r=>r.status==="fulfilled"&&r.value.data?.flowSegmentData)?"no_matched_geometry":
        results.find(r=>r.status==="rejected")?.reason?.code??"unavailable";
      if(matched.length)route.trafficExpiresAtIso=new Date(Math.min(...matched.map(s=>Date.parse(s.retrievedAtIso)))+300000).toISOString();
    }));
    return routes;
  }
  // Lightweight map preview: no fleet, tariff, or operational-clearance dependency.
  async function previewLive({ origin, destination }) {
    const response = await client.calculateRoute({origin, destination, profile: {}, departAt: "now", allowTollRoads: true});
    // A preview is not operational clearance. Preserve provider geometry even when
    // truck section evidence is incomplete; optimization still enforces feasibility.
    const routes=remember(normalizeRoutes(response,{},now()));
    await enrichTraffic(routes.slice(0,1),4);
    return routes;
  }
  return { getRoutes, previewLive, enrichTraffic, refreshTraffic };
}

module.exports = { createRoutingService, normalizeRoutes };
