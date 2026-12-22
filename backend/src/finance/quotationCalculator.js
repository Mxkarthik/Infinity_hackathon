const { inrToPaise } = require("../shared/money");

// Exact labels only. A conditional surcharge is not evidence of full coverage.
const labels = new Map([
  ["base vehicle hire", "hire"], ["fuel", "fuel"], ["driver", "driver"],
  ["vendor-provided driver", "driver"], ["toll", "toll"], ["tolls", "toll"],
  ["handling", "handling"], ["loading & handling", "handling"],
  ["maintenance", "maintenance"],
]);

// The planning DTO omits scope. A trusted caller must resolve it against
// the original quotation and bind the result to this vehicle and shipment.
function quotationLines({ vehicle, shipment, applicability, evaluationMs, expenses, tollApplicable }) {
  const quote = vehicle.spotQuotation;
  if (!quote || vehicle.ownershipType !== "spot") throw new Error("Missing or incompatible spot quotation");
  if (Date.parse(quote.validUntilIso) <= evaluationMs) throw new Error("Expired spot quotation");
  if (applicability?.quotationId !== quote.quotationId ||
      applicability.vehicleId !== vehicle.vehicleId || applicability.shipmentId !== shipment.shipmentId ||
      applicability.origin !== shipment.origin || applicability.destination !== shipment.destination ||
      applicability.currency !== "INR") {
    throw new Error("Missing or incompatible quotation scope");
  }

  const coverage = new Map();
  const unknownTerms = [];
  for (const [state, terms] of [["included", quote.includedExpenses], ["excluded", quote.excludedExpenses]]) {
    for (const term of terms) {
      const name = labels.get(term.trim().toLowerCase());
      if (!name) {
        unknownTerms.push(term);
        continue;
      }
      if ((coverage.has(name) && coverage.get(name) !== state) || (name === "hire" && state === "excluded")) {
        throw new Error("Conflicting quotation terms for " + name);
      }
      coverage.set(name, state);
    }
  }

  const lines = { spotQuotation: inrToPaise(quote.amountInr) };
  const unknownCoverage = [];
  for (const [name, calculate] of Object.entries(expenses)) {
    if (name === "toll" && !tollApplicable) {
      lines.toll = "not_applicable";
      continue;
    }
    switch (coverage.get(name)) {
      case "included":
        lines[name] = { coveredBy: "spotQuotation" };
        break;
      case "excluded":
        lines[name] = calculate();
        break;
      default:
        lines[name] = null;
        unknownCoverage.push(name);
    }
  }
  if (unknownTerms.length) lines.unclassifiedQuotationTerms = null;
  return { lines, unknownCoverage, unknownTerms };
}

module.exports = { quotationLines };
