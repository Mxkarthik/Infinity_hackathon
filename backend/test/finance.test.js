const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { inrToPaise, paiseToInr } = require("../src/shared/money");
const {
  fuelLitres, fuelCostPaise, driverCostPaise, handlingCostPaise,
  sumIncrementalPaise, completionMinutes, completionEpochMs, slackMinutes,
} = require("../src/finance/costCalculator");
const {
  contributionPaise, contributionMarginPercent, utilizationPercent, costPerTonnePaise,
} = require("../src/finance/contribution");

const syntheticLines = Object.freeze({
  fuel: fuelCostPaise(100, 5, 95),
  driver: driverCostPaise(150, 200),
  toll: inrToPaise(250),
  handling: handlingCostPaise(300),
  maintenance: inrToPaise(100),
});

describe("Synthetic transportation calculations", () => {
  it("matches every supplied expected value", () => {
    assert.equal(fuelLitres(100, 5), 20);
    assert.equal(paiseToInr(syntheticLines.fuel), 1900);
    assert.equal(paiseToInr(syntheticLines.driver), 500);
    const totals = sumIncrementalPaise(syntheticLines);
    assert.deepEqual(totals, {
      knownSubtotalPaise: 305000, totalIncrementalPaise: 305000, missingExpenses: [],
    });
    const contribution = contributionPaise(4500, totals.totalIncrementalPaise);
    assert.equal(paiseToInr(contribution), 1450);
    assert.equal(contributionMarginPercent(contribution, 4500), 32.22);
    assert.equal(utilizationPercent(8000, 10000), 80);
    assert.equal(paiseToInr(costPerTonnePaise(totals.totalIncrementalPaise, 8000)), 381.25);
    const completion = completionMinutes(120, 30);
    assert.equal(completion, 150);
    assert.equal(slackMinutes(180, completion), 30);
  });

  it("computes absolute completion across midnight without a system clock", () => {
    const start = Date.parse("2030-01-01T23:00:00+05:30");
    assert.equal(completionEpochMs(start, completionMinutes(120, 30)),
      Date.parse("2030-01-02T01:30:00+05:30"));
    assert.throws(() => completionEpochMs(8.64e15, 1), RangeError);
    assert.throws(() => completionEpochMs(0, 0.000001), RangeError);
  });

  it("rounds half-paise ties away from zero including decimal and exponent inputs", () => {
    assert.equal(inrToPaise(1.005), 101);
    assert.equal(inrToPaise(-1.005), -101);
    assert.equal(inrToPaise(1.00499), 100);
    assert.equal(fuelCostPaise(0.29, 0.58, 2.01), 101);
    assert.equal(fuelCostPaise(1e-7, 2e-7, 0.01), 1);
    assert.equal(driverCostPaise(1, 0.30), 1);
    assert.equal(costPerTonnePaise(1, 2000), 1);
    assert.equal(contributionMarginPercent(-1, 8), -0.13);
  });

  it("uses unrounded litres and rates, then aggregates individually rounded lines", () => {
    assert.equal(fuelCostPaise(1, 3, 100), 3333);
    assert.equal(driverCostPaise(120, 0.004), 1);
    const result = sumIncrementalPaise({
      fuel: fuelCostPaise(1, 2, 0.01), driver: driverCostPaise(30, 0.01),
      toll: 0, handling: handlingCostPaise(0.005), maintenance: 0,
    });
    assert.equal(result.totalIncrementalPaise, 3);
  });

  it("preserves zeroes and returns null for zero-revenue margin", () => {
    assert.equal(fuelCostPaise(100, 5, 0), 0);
    assert.equal(fuelCostPaise(0, 5, 95), 0);
    assert.equal(driverCostPaise(0, 200), 0);
    assert.equal(handlingCostPaise(0), 0);
    assert.equal(contributionPaise(0, 0), 0);
    assert.equal(contributionMarginPercent(-100, 0), null);
    assert.equal(utilizationPercent(0, 8000), 0);
    assert.equal(costPerTonnePaise(0, 8000), 0);
  });

  it("keeps losses, overload and late delivery visible", () => {
    assert.equal(contributionPaise(100, 15000), -5000);
    assert.equal(contributionMarginPercent(-5000, 100), -50);
    assert.equal(utilizationPercent(1250, 1000), 125);
    assert.equal(slackMinutes(100, 150), -50);
    assert.equal(slackMinutes(0.3, completionMinutes(0.1, 0.2)), 0);
  });

  it("propagates unknown charges and omitted required lines", () => {
    assert.equal(fuelCostPaise(100, null, 95), null);
    assert.equal(fuelCostPaise(100, 5, null), null);
    assert.equal(driverCostPaise(150, null), null);
    assert.equal(handlingCostPaise(null), null);
    const { toll, ...partial } = syntheticLines;
    const result = sumIncrementalPaise({ ...partial, maintenance: null });
    assert.deepEqual(result, {
      knownSubtotalPaise: 270000, totalIncrementalPaise: null, missingExpenses: ["toll", "maintenance"],
    });
    assert.equal(contributionPaise(4500, result.totalIncrementalPaise), null);
    assert.equal(contributionMarginPercent(null, 4500), null);
    assert.equal(costPerTonnePaise(null, 8000), null);
  });

  it("counts a covering charge once and tracks an unresolved quote", () => {
    const covered = { coveredBy: "spotQuotation" };
    const lines = {
      fuel: covered, driver: covered, toll: covered, handling: 0,
      maintenance: "not_applicable", spotQuotation: 50000,
    };
    assert.equal(sumIncrementalPaise(lines).totalIncrementalPaise, 50000);
    assert.deepEqual(sumIncrementalPaise({ ...lines, spotQuotation: null }), {
      knownSubtotalPaise: 0, totalIncrementalPaise: null, missingExpenses: ["spotQuotation"],
    });
    assert.throws(() => sumIncrementalPaise({ fuel: covered }), TypeError);
    assert.throws(() => sumIncrementalPaise({ fuel: { coveredBy: "fuel" } }), TypeError);
  });

  it("repeats without mutation or accumulation drift", () => {
    const expected = sumIncrementalPaise(syntheticLines);
    for (let i = 0; i < 1000; i++) {
      assert.deepEqual(sumIncrementalPaise(syntheticLines), expected);
      assert.equal(fuelCostPaise(100, 5, 95), 190000);
    }
  });

  for (const [name, calculate] of Object.entries({
    "negative distance": () => fuelLitres(-1, 5),
    "zero mileage": () => fuelCostPaise(0, 0, 0),
    "negative mileage": () => fuelLitres(10, -5),
    "negative rate with unknown mileage": () => fuelCostPaise(1, null, -1),
    "negative driver cost": () => driverCostPaise(5, -1),
    "negative handling": () => handlingCostPaise(-1),
    "negative revenue": () => contributionPaise(-1, 0),
    "negative expense": () => sumIncrementalPaise({ toll: -1 }),
    "fractional paise": () => sumIncrementalPaise({ fuel: 1.2 }),
    "invalid duty": () => driverCostPaise(-1, 0),
    "invalid loading duration": () => completionMinutes(1, NaN),
    "invalid allowance": () => slackMinutes(-1, 0),
    "zero cargo divisor": () => costPerTonnePaise(100, 0),
    "zero capacity": () => utilizationPercent(0, 0),
    "infinite input": () => fuelCostPaise(1, 5, Infinity),
    "unsupported currency": () => inrToPaise(1, "USD"),
    "non-INR subtotal": () => sumIncrementalPaise(syntheticLines, "USD"),
    "unsafe conversion": () => inrToPaise(Number.MAX_SAFE_INTEGER),
    "unsafe total": () => sumIncrementalPaise({ fuel: Number.MAX_SAFE_INTEGER, toll: 1 }),
    "unsafe duration": () => completionMinutes(Number.MAX_SAFE_INTEGER, 1),
    "unsafe cost ratio": () => fuelCostPaise(100, 1, Number.MAX_SAFE_INTEGER),
    "lossy INR output": () => paiseToInr(Number.MAX_SAFE_INTEGER),
  })) {
    it("rejects " + name, () => assert.throws(calculate, RangeError));
  }
});
