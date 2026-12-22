// Offline import. Only retain fields needed to identify and price plaza crossings.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const raw = fs.readFileSync(process.argv[2]);
const sha256 = createHash("sha256").update(raw).digest("hex");
const version = "2026-07-07";
if (sha256 !== "945c30f0803797bcbdb7e81f9dbcf9cbf22fc1a14cd55d636423028704919329") {
  throw new Error("Unreviewed snapshot. Check schema, terms, version and rates before changing the pin.");
}
const rows = JSON.parse(raw);
const plazas = [];
for (const row of rows) {
  if (!row.last_updated.startsWith(version) || !Number.isInteger(row.tollplaza_id)) throw new Error("Invalid source");
  const lat = Number(row.latitude), lon = Number(row.longitude);
  if (!(lat >= 6 && lat <= 38 && lon >= 68 && lon <= 98)) continue;
  const fields = ["bus_single","multiaxle_single","axle_4_6_single","axle_7_plus_single"];
  plazas.push({
    id: String(row.tollplaza_id), code: row.tollplaza_code.padStart(6,"0"), name: row.tollplaza_name,
    lat, lon, highway: row.nh_no, active: row.active, source: row.data_source, confidence: row.data_confidence,
    from: row.rate_effective_date, until: row.rate_revision_date,
    rates: fields.map(field => /^\d+(\.\d{1,2})?$/.test(row[field]) ? Number(row[field]) : null),
  });
}
const target = path.join(__dirname, "../data/tolls/forcegt-" + version + ".json");
fs.writeFileSync(target, JSON.stringify({ version, sha256, plazas }) + "\n");
console.log(plazas.length, "geolocated plazas imported,", rows.length - plazas.length, "excluded");
