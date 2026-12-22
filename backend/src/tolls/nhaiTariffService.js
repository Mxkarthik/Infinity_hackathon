const { Tariff, Coverage } = require("./schemas");
const { integer, inrToPaise, paiseToInr } = require("../shared/money");
const { readFileSync } = require("node:fs");

// Only curated server-side evidence is accepted. Route IDs hash the ordered
// geometry; reverse travel therefore needs a separate coverage record.
function createNhaiTariffService({ tariffs = [], coverage = [] } = {}) {
  const records = tariffs.map(row => Tariff.parse(row));
  const inventories = coverage.map(row => Coverage.parse(row));

  function lookup({ route, vehicleClass, paymentMethod, profile }, nowMs) {
    const start = Date.parse(route.departureTimeIso);
    const end = Date.parse(route.estimatedArrivalTimeIso);
    const applies = row => row.vehicleClass === vehicleClass && row.paymentMethod === paymentMethod &&
      Date.parse(row.verifiedAtIso) <= nowMs && Date.parse(row.validFromIso) <= start &&
      end >= start && end < Date.parse(row.validUntilIso);
    const matches = inventories.filter(row => applies(row) && row.routeId === route.routeId &&
      row.grossVehicleWeightKg === profile.grossVehicleWeightKg);
    if (matches.length !== 1) return null;
    const [inventory] = matches;
    const plazas = [];
    let sum = 0;
    for (const plazaId of inventory.plazaIds) {
      const prices = records.filter(row => applies(row) && row.plazaId === plazaId &&
        row.direction === inventory.direction);
      if (prices.length !== 1) return null;
      sum = integer(sum + inrToPaise(prices[0].amountInr));
      plazas.push({ ...prices[0] });
    }
    return { source: "nhai", status: "verified", totalTollInr: paiseToInr(sum), plazas,
      coverageSourceUrl: inventory.sourceUrl, coverageVerifiedAtIso: inventory.verifiedAtIso };
  }
  return { lookup };
}

function loadNhaiTariffs(path = process.env.NHAI_TARIFF_DATA_PATH) {
  if (!path) return createNhaiTariffService();
  try {
    const data = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(data.tariffs) || !Array.isArray(data.coverage)) throw new Error();
    return createNhaiTariffService(data);
  } catch {
    // A bad optional dataset must not prevent routing or voice startup.
    return { lookup() { throw new Error("NHAI_DATA_INVALID"); } };
  }
}

module.exports = { createNhaiTariffService, loadNhaiTariffs };
