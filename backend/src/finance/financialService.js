const { z } = require("zod");
const { PlanningRequestSchema } = require("../optimization/schemas");
const { inrToPaise, paiseToInr } = require("../shared/money");
const {
  fuelCostPaise, driverCostPaise, handlingCostPaise, sumIncrementalPaise,
  completionMinutes, completionEpochMs, slackMinutes,
} = require("./costCalculator");
const {
  contributionPaise, contributionMarginPercent, utilizationPercent, costPerTonnePaise,
} = require("./contribution");
const { quotationLines } = require("./quotationCalculator");

const timestamp = z.iso.datetime({ offset: true });
const id = z.string().trim().min(1);
const routeSchema = z.object({
  routeId: id,
  distanceKm: z.number().nonnegative(),
  travelDurationMinutes: z.number().nonnegative(), // already includes traffic
  departureTimeIso: timestamp,
  tollResult: z.strictObject({
    routeId: id,
    source: id,
    retrievedAtIso: timestamp,
    currency: z.literal("INR"),
    status: z.enum(["verified", "estimated", "unavailable", "not_applicable"]),
    totalTollInr: z.number().nonnegative().nullable(),
  }),
});

function evaluateVehicle({ request, vehicleId, route, evaluatedAtIso, paidDutyMinutes = null, quotationApplicability }) {
  const plan = PlanningRequestSchema.parse(request);
  const { shipment, operationalCosts: costs, constraints: { hardConstraints: hard } } = plan;
  const matches = plan.vehicleCandidates.filter((v) => v.vehicleId === vehicleId);
  if (matches.length !== 1) throw new Error("Expected one matching vehicle");
  const [vehicle] = matches;
  const evaluationMs = Date.parse(timestamp.parse(evaluatedAtIso));
  const candidate = routeSchema.parse(route);
  const { tollResult: toll, routeId, distanceKm, travelDurationMinutes } = candidate;
  const priced = toll.status === "verified" || toll.status === "estimated";
  if (toll.routeId !== routeId || Date.parse(toll.retrievedAtIso) > evaluationMs ||
      priced !== (toll.totalTollInr !== null)) {
    throw new Error("Inconsistent toll evidence");
  }
  z.number().nonnegative().nullable().parse(paidDutyMinutes);
  const departure = Date.parse(candidate.departureTimeIso);
  if (departure < Math.max(Date.parse(shipment.pickupWindowStartIso), Date.parse(hard.earliestDepartureIso))) {
    throw new Error("Route starts before permitted departure");
  }
  const duration = completionMinutes(travelDurationMinutes, hard.loadingUnloadingMinutes);
  const completed = completionEpochMs(departure, duration);
  const deadline = Math.min(Date.parse(shipment.deliveryDeadlineIso), Date.parse(hard.latestDeliveryDeadlineIso),
    completionEpochMs(departure, hard.deliveryAllowanceMinutes));
  const slack = slackMinutes((deadline - departure) / 60000, duration);

  // Evaluate excluded charges only. A route-specific toll supersedes the planning estimate.
  const prices = { petrol: costs.petrolPriceInrPerLitre, diesel: costs.dieselPriceInrPerLitre };
  const expenses = {
    fuel: () => fuelCostPaise(distanceKm, costs.mileageOverrideKmPerLitre ?? vehicle.effectiveMileageKmPerLitre,
      prices[vehicle.fuelType] ?? null),
    driver: () => driverCostPaise(paidDutyMinutes, costs.driverVariableCostInrPerHour),
    handling: () => handlingCostPaise(costs.loadingAndHandlingInr),
    maintenance: () => costs.maintenanceCost.amountInr === null ? null : inrToPaise(costs.maintenanceCost.amountInr),
    toll: () => toll.status === "not_applicable" ? "not_applicable" :
      priced ? inrToPaise(toll.totalTollInr) : null,
  };
  const spot = vehicle.ownershipType === "spot";
  if (!spot && (vehicle.spotQuotation || quotationApplicability)) throw new Error("Quotation on leased vehicle");
  const { lines, unknownCoverage, unknownTerms } = spot
    ? quotationLines({ vehicle, shipment, applicability: quotationApplicability, evaluationMs, expenses,
        tollApplicable: toll.status !== "not_applicable" })
    : { lines: Object.fromEntries(Object.entries(expenses).map(([key, calc]) => [key, calc()])),
        unknownCoverage: [], unknownTerms: [] };

  const totals = sumIncrementalPaise(lines);
  const total = totals.totalIncrementalPaise;
  const contribution = contributionPaise(shipment.freightRevenueInr, total);
  const violations = [];
  if (shipment.confirmedCargoKg > vehicle.payloadCapacityKg) violations.push("overload");
  if (slack < 0) violations.push("missed_deadline");
  const inr = (paise) => paise === null ? null : paiseToInr(paise);
  return {
    vehicleId, routeId, evaluatedAtIso, tollResult: toll, currency: "INR",
    quotationId: vehicle.spotQuotation?.quotationId ?? null,
    linesPaise: lines, unknownCoverage, unknownTerms,
    isAllInclusiveSpotQuote: spot && !unknownTerms.length &&
      Object.keys(expenses).every((name) =>
        lines[name] === "not_applicable" || lines[name]?.coveredBy === "spotQuotation"),
    fixedLeaseCost: spot ? "not_applicable" : costs.fixedLeaseCost,
    knownSubtotalInr: inr(totals.knownSubtotalPaise),
    missingExpenses: totals.missingExpenses,
    financialCompleteness: total === null ? "partial_unknown_costs" : "complete_modeled",
    comparable: total !== null && !violations.length,
    totalIncrementalExpenditureInr: inr(total),
    estimatedContributionInr: inr(contribution),
    contributionMarginPercent: contributionMarginPercent(contribution, shipment.freightRevenueInr),
    costPerTonneInr: inr(costPerTonnePaise(total, shipment.confirmedCargoKg)),
    capacityUtilizationPercent: utilizationPercent(shipment.confirmedCargoKg, vehicle.payloadCapacityKg),
    completionDurationMinutes: duration,
    deliveryCompletionIso: new Date(completed).toISOString(),
    deliveryTimeSlackMinutes: slack,
    violations,
  };
}

module.exports = { evaluateVehicle };
