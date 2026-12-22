const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const { inrToPaise, integer, paiseToInr } = require("../shared/money");
const official = require("../../data/tolls/nhai-corridors.json");

function loadSnapshot() {
  try {
    const bytes = readFileSync(join(__dirname, "../../data/tolls/forcegt-2026-07-07.json"));
    if (createHash("sha256").update(bytes).digest("hex") !==
        "b886cdb44194a454bc30b968c8f1be7392cb7bcb2ee49486305331fdabd0a963") return null;
    return JSON.parse(bytes);
  } catch {
    return null;
  }
}

// Project the point onto each short road segment in a local tangent plane.
// Consecutive touches form one visit until the route leaves the search radius.
function crossings(points, plazas) {
  const hits = [];
  const metres = Math.PI * 6371000 / 180;
  const radius = 100;
  const bounds = points.reduce(([w,e,s,n],[x,y]) =>
    [Math.min(w,x), Math.max(e,x), Math.min(s,y), Math.max(n,y)], [180,-180,90,-90]);
  for (const p of plazas) {
    if (p.lon < bounds[0] - .002 || p.lon > bounds[1] + .002 ||
        p.lat < bounds[2] - .002 || p.lat > bounds[3] + .002) continue;
    const east = metres * Math.cos(p.lat * Math.PI / 180);
    let visit;
    for (let i = 1; i < points.length; i++) {
      const [lon, lat] = points[i-1];
      const x = (lon-p.lon)*east, y = (lat-p.lat)*metres;
      const dx = (points[i][0]-lon)*east, dy = (points[i][1]-lat)*metres;
      const length2 = dx*dx + dy*dy;
      if (!length2) continue;
      const fraction = Math.max(0, Math.min(1, -(x*dx+y*dy)/length2));
      const distance = Math.hypot(x + fraction*dx, y + fraction*dy);
      if (distance > radius) { visit = undefined; continue; }
      // Even adjacent segments can recross after a distant turn-around vertex.
      if (!visit || Math.hypot(x,y) > radius) {
        visit = { plaza: p, distance: Infinity };
        hits.push(visit);
      }
      if (distance < visit.distance) {
        Object.assign(visit, { distance, position: i-1+fraction,
          bearing: (Math.atan2(dx,dy)*180/Math.PI+360)%360 });
      }
    }
  }
  // Collapse duplicate records only at the same traversal position. Conflicting
  // records for a crossing must not be silently priced.
  const visits = new Map();
  for (const hit of hits) {
    const key = hit.plaza.id + ":" + hit.position;
    const prior = visits.get(key);
    if (prior && JSON.stringify(prior.plaza) !== JSON.stringify(hit.plaza)) prior.conflict = true;
    if (!prior) visits.set(key, hit);
  }
  return [...visits.values()].sort((a,b) => a.position-b.position);
}

function tariff(p, axles, cards, nowMs, start, end, snapshot) {
  const column = axles === 2 ? 0 : axles === 3 ? 1 : axles <= 6 ? 2 : 3;
  const card = cards.cards.find(c => c.code === p.code && c.name === p.name);
  const row = card ? {
    from: card.from + "T00:00:00+05:30", until: cards.revisionDue + "T00:00:00+05:30", rates: card.rates,
  } : p;
  const amount = row.rates[column];
  if (!p.active || p.source !== "nhai" || p.confidence !== "complete" ||
      !(Date.parse(row.from) <= start && end < Date.parse(row.until) && nowMs < Date.parse(row.until)) ||
      !Number.isFinite(amount) || amount <= 0) return null;
  if (card) {
    if (Date.parse(cards.verifiedAtIso) > nowMs) return null;
  } else {
    // ForceGT calls the first two columns Bus and MultiAxle. Do not infer a truck class.
    if (column < 2 || Math.max(nowMs, end) - Date.parse(snapshot.version) > 180 * 86400000 ||
        start < Date.parse(snapshot.version)) return null;
  }
  return { amountInr: amount, validFromIso: row.from, validUntilIso: row.until,
    sourceUrl: card ? cards.sourceUrl : "https://github.com/ForceGT/india-toll-plazas",
    verifiedAtIso: card ? cards.verifiedAtIso : null };
}

function createDataset(snapshot = loadSnapshot(), cards = official) {
  const cache = new WeakMap();
  function lookup({ route, paymentMethod, profile }, nowMs) {
    if (!snapshot) return { warning: "SNAPSHOT_UNAVAILABLE", potentialPlazas: [] };
    const points = route.routeGeometry.coordinates;
    if (!cache.has(points)) cache.set(points, crossings(points, snapshot.plazas));
    const hits = cache.get(points);
    const sections = [...(route.tollSections ?? [])].sort((a,b) => a.start-b.start);
    const potentialPlazas = hits.map(h => ({ plazaId: h.plaza.id, plazaName: h.plaza.name,
      distanceMetres: Math.round(h.distance), bearingDegrees: Math.round(h.bearing)%360 }));
    const evidence = { snapshotDate: snapshot.version, potentialPlazas };
    const fail = warning => ({ ...evidence, warning });
    if (!hits.length) return fail("NO_PLAZA_MATCH");
    if (paymentMethod !== "FASTag") return fail("UNSUPPORTED_DATASET_PAYMENT");
    // Require an ordered one-to-one correspondence. A nearby service road,
    // endpoint, unmatched toll section or multiple plausible gates is ambiguous.
    if (sections.length !== hits.length) return fail("AMBIGUOUS_COVERAGE");
    const start = Date.parse(route.departureTimeIso), end = Date.parse(route.estimatedArrivalTimeIso);
    const plazas = [];
    let total = 0;
    for (const [i,h] of hits.entries()) {
      const section = sections[i];
      if (h.conflict || section.type !== "TOLL" || !(section.start >= 0 && section.end < points.length &&
          section.start <= h.position && h.position <= section.end) ||
          h.position === 0 || h.position === points.length-1 || h.distance > 35 ||
          (i && (sections[i-1].end > section.start || hits[i-1].position === h.position))) {
        return fail("AMBIGUOUS_COVERAGE");
      }
      const price = tariff(h.plaza, profile.axleCount, cards, nowMs, start, end, snapshot);
      if (!price) return fail("TARIFF_UNAVAILABLE");
      total = integer(total + inrToPaise(price.amountInr));
      plazas.push({ ...potentialPlazas[i], ...price });
    }
    return { ...evidence, source: "dataset", status: "estimated", plazas, totalTollInr: paiseToInr(total) };
  }
  return { lookup };
}

module.exports = { createDataset, crossings, loadSnapshot };
