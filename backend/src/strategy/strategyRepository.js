const { randomUUID } = require("node:crypto");
const { computeFingerprint } = require("../voice/idempotencyStore");

class StrategyError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

// One process. Successful replay entries share the lifetime of their revisions.
// Reject capacity overflow rather than silently evicting history or replay keys.
function createStrategyRepository({ maxStrategies = 32, maxRevisions = 16, maxPending = 8, maxBytes = 32 * 1024 * 1024 } = {}) {
  const histories = new Map();
  const operations = new Map();
  let pending = 0;
  let storedBytes = 0;
  function lookup(owner, id) {
    const entry = histories.get(id);
    if (!entry || entry.owner !== owner) throw new StrategyError(404, "STRATEGY_NOT_FOUND");
    return entry.rows;
  }

  async function write({ owner, id, key, payload }, build) {
    const op = JSON.stringify([owner, id ?? null, key]);
    const fingerprint = computeFingerprint(payload);
    const existing = operations.get(op);
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw new StrategyError(409, "IDEMPOTENCY_KEY_REUSED");
      return structuredClone(await existing.promise);
    }
    const rows = id ? lookup(owner,id) : [];
    const expected = id ? payload.expectedRevision : 0;
    function check() {
      if (rows.length !== expected) throw new StrategyError(409, "REVISION_CONFLICT");
      if (rows.length >= maxRevisions || (!id && histories.size >= maxStrategies)) {
        throw new StrategyError(503, "STRATEGY_CAPACITY");
      }
    }
    check();
    if (pending >= maxPending) throw new StrategyError(503, "STRATEGY_BUSY");
    pending++;
    const strategyId = id ?? randomUUID();
    const promise = Promise.resolve().then(async () => {
      const value = await build(structuredClone(rows[expected - 1] ?? null));
      const record = structuredClone({ ...value, strategyId, revision: expected + 1, parentRevision: expected || null });
      // No await between compare and append. Another writer may have won during routing.
      check();
      const bytes = Buffer.byteLength(JSON.stringify(record));
      if (storedBytes + bytes > maxBytes) throw new StrategyError(503, "STRATEGY_CAPACITY");
      storedBytes += bytes;
      rows.push(record);
      if (!id) histories.set(strategyId, { owner, rows });
      return record;
    });
    operations.set(op, { fingerprint, promise });
    try {
      return structuredClone(await promise);
    } catch (err) {
      operations.delete(op);
      throw err;
    } finally {
      pending--;
    }
  }

  return {
    write,
    latest: (owner,id) => structuredClone(lookup(owner,id).at(-1)),
    revisions: (owner,id) => structuredClone(lookup(owner,id)),
  };
}

module.exports = { createStrategyRepository, StrategyError };
