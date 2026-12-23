const test = require("node:test");
const assert = require("node:assert/strict");
const { authorizeStrategyRequest } = require("../src/shared/strategyAccess");

function request(remoteAddress, authorization) {
  return {
    socket: { remoteAddress },
    get: name => name.toLowerCase() === "authorization" ? authorization : undefined,
  };
}

test("strategy access accepts local and hosted proxy credentials without mixing owners", () => {
  const demoToken = "local-demo-token-that-is-long-enough-for-tests";
  const proxyToken = "hosted-proxy-token-that-is-long-enough-for-tests";

  const local = authorizeStrategyRequest(request("127.0.0.1", `Bearer ${demoToken}`), {
    demoToken,
    proxyToken,
  });
  const hosted = authorizeStrategyRequest(request("10.0.0.2", `Bearer ${proxyToken}`), {
    demoToken,
    proxyToken,
  });

  assert.equal(local.ok, true);
  assert.equal(hosted.ok, true);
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
});
