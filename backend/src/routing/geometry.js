const { createHash } = require("node:crypto");
const { ProviderError } = require("./tomtomClient");

function routeGeometry(legs) {
  const coordinates = [];
  for (const { points } of legs) {
    for (const { longitude, latitude } of points) {
      const last = coordinates.at(-1);
      if (!last || last[0] !== longitude || last[1] !== latitude) coordinates.push([longitude, latitude]);
    }
  }
  if (coordinates.length < 2) throw new ProviderError("TOMTOM_INVALID_RESPONSE");
  const routeId = "tt-" + createHash("sha256").update(JSON.stringify(coordinates)).digest("hex");
  return { routeId, routeGeometry: { type: "LineString", coordinates } };
}

module.exports = { routeGeometry };
