const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { observation, laneKey } = require("./schemas");

function loadHistory(records) {
  if (records === undefined) {
    const path = process.env.DEMAND_HISTORY_PATH || join(__dirname, "../../data/demand/synthetic-v1.json");
    records = JSON.parse(readFileSync(path, "utf8"));
  }
  const lanes = new Map();
  for (const row of observation.array().min(1).parse(records)) {
    const key = laneKey(row);
    if (!lanes.has(key)) lanes.set(key, new Map());
    const dates = lanes.get(key);
    if (dates.has(row.date)) throw new Error("Duplicate daily observation");
    dates.set(row.date, row);
  }
  return lanes;
}

module.exports = { loadHistory };
