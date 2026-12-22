const { nonnegative, positive, integer, roundedRatio, inrToPaise } = require("../shared/money");

function fuelLitres(distanceKm, mileageKmPerLitre) {
  const litres = nonnegative(distanceKm) / positive(mileageKmPerLitre);
  if (distanceKm > 0 && litres === 0) throw new RangeError("Fuel volume underflow");
  return nonnegative(litres);
}

function fuelCostPaise(distanceKm, mileageKmPerLitre, fuelPriceInrPerLitre) {
  if (distanceKm === null || mileageKmPerLitre === null || fuelPriceInrPerLitre === null) {
    if (distanceKm !== null) nonnegative(distanceKm);
    if (mileageKmPerLitre !== null) positive(mileageKmPerLitre);
    if (fuelPriceInrPerLitre !== null) nonnegative(fuelPriceInrPerLitre);
    return null;
  }
  fuelLitres(distanceKm, mileageKmPerLitre);
  return roundedRatio(distanceKm, fuelPriceInrPerLitre, mileageKmPerLitre, 100);
}

function driverCostPaise(paidDutyMinutes, driverHourlyRateInr) {
  if (paidDutyMinutes !== null) nonnegative(paidDutyMinutes);
  if (driverHourlyRateInr !== null) nonnegative(driverHourlyRateInr);
  if (paidDutyMinutes === null || driverHourlyRateInr === null) return null;
  return roundedRatio(paidDutyMinutes, driverHourlyRateInr, 60, 100);
}

function handlingCostPaise(handlingInr) {
  return handlingInr === null ? null : inrToPaise(nonnegative(handlingInr));
}

// Each named line is integer paise (including zero), null (unknown),
// "not_applicable", or { coveredBy: "anotherLine" }. Missing core lines
// are unknown. Extra named charges, e.g. spotQuotation, are counted once.
function sumIncrementalPaise(linesPaise, currency = "INR") {
  if (currency !== "INR") throw new RangeError("Only INR is supported");
  if (!linesPaise || Object.getPrototypeOf(linesPaise) !== Object.prototype) {
    throw new TypeError("Expected named expense lines");
  }
  const lines = { fuel: null, driver: null, toll: null, handling: null, maintenance: null, ...linesPaise };
  const missingExpenses = [];
  let knownSubtotalPaise = 0;
  for (const [name, line] of Object.entries(lines)) {
    if (line === null) {
      missingExpenses.push(name);
    } else if (line === "not_applicable") {
      continue;
    } else if (typeof line === "object") {
      const charge = line.coveredBy;
      if (Object.keys(line).length !== 1 || typeof charge !== "string" ||
          !Object.hasOwn(lines, charge) || (lines[charge] !== null && typeof lines[charge] !== "number")) {
        throw new TypeError("Coverage must reference a known or unresolved charge");
      }
    } else {
      knownSubtotalPaise = integer(knownSubtotalPaise + integer(nonnegative(line)));
    }
  }
  return {
    knownSubtotalPaise,
    missingExpenses,
    totalIncrementalPaise: missingExpenses.length ? null : knownSubtotalPaise,
  };
}

// Durations must resolve to whole milliseconds. Completion is elapsed from departure.
function milliseconds(minutes) {
  const ms = roundedRatio(nonnegative(minutes), 60000, 1);
  if (ms / 60000 !== minutes) throw new RangeError("Duration needs millisecond precision");
  return ms;
}

function completionMinutes(drivingMinutes, loadingUnloadingMinutes) {
  const elapsedMs = integer(milliseconds(drivingMinutes) + milliseconds(loadingUnloadingMinutes));
  const minutes = elapsedMs / 60000;
  if (milliseconds(minutes) !== elapsedMs) throw new RangeError("Elapsed minutes lose precision");
  return minutes;
}

function completionEpochMs(departureEpochMs, completionDurationMinutes) {
  const arrival = integer(integer(departureEpochMs) + milliseconds(completionDurationMinutes));
  if (Math.abs(departureEpochMs) > 8.64e15 || Math.abs(arrival) > 8.64e15) {
    throw new RangeError("Timestamp outside JavaScript Date range");
  }
  return arrival;
}

function slackMinutes(deliveryAllowanceMinutes, completionDurationMinutes) {
  return (milliseconds(deliveryAllowanceMinutes) - milliseconds(completionDurationMinutes)) / 60000;
}

module.exports = {
  fuelLitres, fuelCostPaise, driverCostPaise, handlingCostPaise,
  sumIncrementalPaise, completionMinutes, completionEpochMs, slackMinutes,
};
