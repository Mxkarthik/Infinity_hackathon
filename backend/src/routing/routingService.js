const { createTomTomClient, ProviderError } = require("./tomtomClient");
const { GeocodeSchema, ProviderSchema } = require("./schemas");
const { routeGeometry } = require("./geometry");

const required = ["heightMetres", "widthMetres", "lengthMetres", "grossVehicleWeightKg", "axleCount"];

function normalizeRoutes(response, profile, nowMs) {
  const parsed = ProviderSchema.safeParse(response.data);
  if (!parsed.success) throw new ProviderError("TOMTOM_INVALID_RESPONSE");
  const { retrievedAtIso, latencyMs } = response;
  const retrieved = Date.parse(retrievedAtIso);
  const missing = required.filter(key => profile[key] === undefined);
  const routes = new Map();
  for (const { legs, summary, sections } of parsed.data.routes) {
    const { routeId, routeGeometry: geometry, tollSections } = routeGeometry(legs, sections);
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
      routeId, routeGeometry: geometry, tollSections,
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
      [key, normalizeRoutes(response, profiles.get(key), evaluatedAt)]));
    return {
      plan, locations: { origin: from, destination: to }, evaluatedAtIso: new Date(evaluatedAt).toISOString(),
      groups: vehicles.map(vehicle => ({ ...vehicle, routes: groups.get(JSON.stringify(vehicle.truckProfile)) })),
    };
  }

  return { getRoutes };
}

module.exports = { createRoutingService, normalizeRoutes };
