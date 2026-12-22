const { createHash } = require("node:crypto");
const { ProviderError } = require("./tomtomClient");

function geometryId(coordinates) {
  return "tt-" + createHash("sha256").update(JSON.stringify(coordinates)).digest("hex");
}

function routeGeometry(legs, sections = []) {
  const coordinates = [];
  const indices = [];
  for (const { points } of legs) {
    for (const { longitude, latitude } of points) {
      const last = coordinates.at(-1);
      if (!last || last[0] !== longitude || last[1] !== latitude) coordinates.push([longitude, latitude]);
      indices.push(coordinates.length - 1);
    }
  }
  if (coordinates.length < 2) throw new ProviderError("TOMTOM_INVALID_RESPONSE");
  const routeId = geometryId(coordinates);
  const tollSections = sections.filter(s => ["TOLL", "TOLL_VIGNETTE"].includes(s.sectionType))
    .map(s => ({ type: s.sectionType, start: indices[s.startPointIndex], end: indices[s.endPointIndex] }));
  return { routeId, routeGeometry: { type: "LineString", coordinates }, tollSections };
}

module.exports = { routeGeometry, geometryId };
