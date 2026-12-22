const { nonnegative, positive, integer, roundedRatio, inrToPaise } = require("../shared/money");

function contributionPaise(freightRevenueInr, totalIncrementalPaise) {
  const revenuePaise = inrToPaise(nonnegative(freightRevenueInr));
  if (totalIncrementalPaise === null) return null;
  return revenuePaise - integer(nonnegative(totalIncrementalPaise));
}

// Percentages are rounded to hundredths of a percentage point.
function contributionMarginPercent(estimatedContributionPaise, freightRevenueInr) {
  const revenuePaise = inrToPaise(nonnegative(freightRevenueInr));
  if (estimatedContributionPaise === null) return null;
  integer(estimatedContributionPaise);
  if (revenuePaise === 0) return null;
  return roundedRatio(estimatedContributionPaise, 10000, revenuePaise) / 100;
}

function utilizationPercent(cargoKg, vehicleCapacityKg) {
  return roundedRatio(nonnegative(cargoKg), 10000, positive(vehicleCapacityKg)) / 100;
}

function costPerTonnePaise(totalIncrementalPaise, cargoKg) {
  positive(cargoKg);
  if (totalIncrementalPaise === null) return null;
  return roundedRatio(integer(nonnegative(totalIncrementalPaise)), 1000, cargoKg);
}

module.exports = { contributionPaise, contributionMarginPercent, utilizationPercent, costPerTonnePaise };
