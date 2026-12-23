const { createHash, timingSafeEqual } = require("node:crypto");

const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const digest = value => createHash("sha256").update(value).digest();

function normalizedToken(token) {
  if (typeof token !== "string") return null;
  const value = token.trim();
  return value.length >= 32 ? value : null;
}

function matchesBearer(req, token) {
  const value = normalizedToken(token);
  if (!value) return false;
  return timingSafeEqual(
    digest(req.get("Authorization") || ""),
    digest("Bearer " + value),
  );
}

function authorizeStrategyRequest(req, { demoToken, proxyToken } = {}) {
  const isLoopback = LOOPBACK_ADDRESSES.has(req.socket.remoteAddress);
  const localToken = normalizedToken(demoToken);
  const hostedToken = normalizedToken(proxyToken);

  if (isLoopback && localToken && matchesBearer(req, localToken)) {
    return { ok: true, owner: digest(localToken).toString("hex") };
  }
  if (hostedToken && matchesBearer(req, hostedToken)) {
    const guestSessionId = req.get("X-VQ-Demo-Session");
    if (guestSessionId !== undefined && !/^[a-f0-9]{32}$/.test(guestSessionId)) {
      return { ok: false, status: 403, code: "INVALID_DEMO_SESSION_SCOPE" };
    }
    return {
      ok: true,
      owner: digest(guestSessionId ? `${hostedToken}:${guestSessionId}` : hostedToken).toString("hex"),
      isGuest: guestSessionId !== undefined,
    };
  }

  if (!hostedToken && !isLoopback) {
    return { ok: false, status: 403, code: "LOCAL_DEMO_ONLY" };
  }
  if (!hostedToken && !localToken) {
    return { ok: false, status: 503, code: "PROXY_AUTH_NOT_CONFIGURED" };
  }
  return { ok: false, status: 401, code: "DEMO_ACCESS_REQUIRED" };
}

module.exports = { authorizeStrategyRequest };
