const { createHash, timingSafeEqual } = require("node:crypto");

const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const digest = value => createHash("sha256").update(value).digest();

function matchesBearer(req, token) {
  if (typeof token !== "string" || token.length < 32) return false;
  return timingSafeEqual(
    digest(req.get("Authorization") || ""),
    digest("Bearer " + token),
  );
}

function authorizeStrategyRequest(req, { demoToken, proxyToken } = {}) {
  const isLoopback = LOOPBACK_ADDRESSES.has(req.socket.remoteAddress);

  if (isLoopback && matchesBearer(req, demoToken)) {
    return { ok: true, owner: digest(demoToken).toString("hex") };
  }
  if (matchesBearer(req, proxyToken)) {
    return { ok: true, owner: digest(proxyToken).toString("hex") };
  }

  if (!isLoopback && !proxyToken) {
    return { ok: false, status: 403, code: "LOCAL_DEMO_ONLY" };
  }
  return { ok: false, status: 401, code: "DEMO_ACCESS_REQUIRED" };
}

module.exports = { authorizeStrategyRequest };
