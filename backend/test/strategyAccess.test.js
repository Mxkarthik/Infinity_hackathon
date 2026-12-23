const test = require("node:test");
const assert = require("node:assert/strict");
const { authorizeStrategyRequest } = require("../src/shared/strategyAccess");
const { isSyntheticEstimate } = require("../src/strategy/strategyRouter");

function request(remoteAddress, authorization, demoSession) {
  return {
    socket: { remoteAddress },
    get: name => name.toLowerCase() === "authorization" ? authorization :
      name.toLowerCase() === "x-vq-demo-session" ? demoSession : undefined,
  };
}

test("strategy access accepts local and hosted proxy credentials without mixing owners", () => {
  const demoToken = "local-demo-token-that-is-long-enough-for-tests";
  const proxyToken = "hosted-proxy-token-that-is-long-enough-for-tests";

  const local = authorizeStrategyRequest(request("127.0.0.1", `Bearer ${demoToken}`), {
    demoToken,
    proxyToken,
  });

  test("guest planning accepts the existing synthetic estimated-request shape only", () => {
    const request = {
      dataMode: "mock",
      shipment: { sourceMode: "existing_freight", isSynthetic: true },
      demand: { isSynthetic: true },
      metadata: { isSyntheticData: true, planningMode: "estimated" },
      vehicleCandidates: [{ vehicleId: "LT-001" }],
    };
    assert.equal(isSyntheticEstimate(request), true);
    for (const [section, key, value] of [
      ["dataMode", null, "api"],
      ["shipment", "isSynthetic", false],
      ["demand", "isSynthetic", false],
      ["metadata", "planningMode", undefined],
      ["vehicleCandidates", null, []],
    ]) {
      const changed = structuredClone(request);
      if (key) changed[section][key] = value;
      else changed[section] = value;
      assert.equal(isSyntheticEstimate(changed), false);
    }
  });
  const hosted = authorizeStrategyRequest(request("10.0.0.2", `Bearer ${proxyToken}`), {
    demoToken,
    proxyToken,
  });
  const guestA = authorizeStrategyRequest(request("10.0.0.2", `Bearer ${proxyToken}`, "a".repeat(32)), {
    demoToken,
    proxyToken,
  });
  const guestB = authorizeStrategyRequest(request("10.0.0.2", `Bearer ${proxyToken}`, "b".repeat(32)), {
    demoToken,
    proxyToken,
  });

  assert.equal(local.ok, true);
  assert.equal(hosted.ok, true);
  assert.equal(guestA.isGuest, true);
  assert.notEqual(guestA.owner, guestB.owner);
  assert.notEqual(guestA.owner, hosted.owner);
  assert.notEqual(local.owner, hosted.owner);
  assert.equal(authorizeStrategyRequest(request("10.0.0.2", `Bearer ${demoToken}`), {
    demoToken,
    proxyToken,
  }).ok, false);
  assert.equal(authorizeStrategyRequest(request("10.0.0.2", ""), { demoToken }).code, "LOCAL_DEMO_ONLY");

  const paddedProxyToken = ` ${proxyToken} `;
  assert.equal(authorizeStrategyRequest(request("10.0.0.2", `Bearer ${proxyToken}`), {
    proxyToken: paddedProxyToken,
  }).ok, true);
  assert.equal(authorizeStrategyRequest(request("127.0.0.1", ""), {}).code, "PROXY_AUTH_NOT_CONFIGURED");
  assert.equal(authorizeStrategyRequest(request("10.0.0.2", "Bearer invalid"), {
    proxyToken,
  }).code, "DEMO_ACCESS_REQUIRED");
  assert.equal(authorizeStrategyRequest(request("10.0.0.2", `Bearer ${proxyToken}`, "invalid"), {
    proxyToken,
  }).code, "INVALID_DEMO_SESSION_SCOPE");
});
