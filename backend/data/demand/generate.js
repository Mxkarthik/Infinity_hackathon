// Run with node data/demand/generate.js. Fictional patterns only.
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
let seed = 605;
const rows = [];
for (const [originHub, destinationHub, base] of [
  ["Anakapalli", "Hyderabad", 9000],
  ["Hyderabad", "Anakapalli", 4800],
  ["Anakapalli", "Visakhapatnam", 6500],
]) {
  for (let i = 0; i < 210; i++) {
    const day = new Date(Date.UTC(2025, 0, 1 + i));
    seed = seed * 16807 % 2147483647;
    const seasonal = [0.5, 1.2, 1, 0.9, 1.1, 1.3, 0.8][day.getUTCDay()];
    const factor = i % 61 === 20 ? 0 : i % 47 === 10 ? 2 : i % 55 < 4 ? 0.35 : 1;
    rows.push({ date: day.toISOString().slice(0,10), originHub, destinationHub,
      cargoCategory: "general", actualDemandKg: Math.round((base * seasonal + seed % 801 - 400) * factor),
      source: "synthetic-demo-v1", isSynthetic: true });
  }
}
writeFileSync(join(__dirname, "synthetic-v1.json"), "[\n" + rows.map(r => JSON.stringify(r)).join(",\n") + "\n]\n");
