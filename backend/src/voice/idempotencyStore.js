const crypto = require("node:crypto");

const DEFAULT_TTL_MS = 15 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 500;

function canonicalize(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(",")}]`;
  }
  if (value && typeof value === "object") {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function computeFingerprint(payload) {
  return crypto.createHash("sha256").update(canonicalize(payload)).digest("hex");
}

function sha256Buffer(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

class IdempotencyConflictError extends Error {
  constructor(message = "Idempotency-Key was already used with a different request payload.") {
    super(message);
    this.name = "IdempotencyConflictError";
    this.code = "IDEMPOTENCY_KEY_REUSED";
    this.status = 409;
  }
}

/**
 * Bounded in-memory idempotency store with TTL expiry and in-flight deduplication.
 * Stores only request SHA-256 fingerprints and JSON responses — never raw audio buffers.
 */
function createIdempotencyStore(options = {}) {
  const ttlMs = Number(options.ttlMs || process.env.IDEMPOTENCY_TTL_MS || DEFAULT_TTL_MS);
  const maxEntries = Number(options.maxEntries || process.env.IDEMPOTENCY_MAX_ENTRIES || DEFAULT_MAX_ENTRIES);
  const nowFn = options.nowFn || Date.now;
  const entries = new Map();

  function prune(now = nowFn()) {
    for (const [k, entry] of entries.entries()) {
      if (entry.status === "completed" && now >= entry.expiresAt) {
        entries.delete(k);
      }
    }
    // Evict oldest completed entries first if over capacity
    if (entries.size >= maxEntries) {
      for (const [k, entry] of entries.entries()) {
        if (entries.size < maxEntries) break;
        if (entry.status === "completed") {
          entries.delete(k);
        }
      }
    }
    // Absolute safety cap if in-flight entries alone exceed bound
    while (entries.size >= maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      entries.delete(oldestKey);
    }
  }

  function buildScopeKey({ endpoint, userScope = "anon", sessionId, idempotencyKey }) {
    return `${endpoint}::${userScope || "anon"}::${sessionId}::${idempotencyKey}`;
  }

  /**
   * Executes `work()` once per scoped idempotency key.
   * - Concurrent identical calls await the same in-flight promise.
   * - Completed identical calls replay the stored { httpStatus, body }.
   * - Reusing a key with a different fingerprint throws IdempotencyConflictError (409).
   * - Unexpected thrown errors remove the in-flight entry so callers can investigate/retry safely.
   */
  async function execute({ endpoint, userScope, sessionId, idempotencyKey, fingerprint, work }) {
    if (!idempotencyKey) {
      const result = await work();
      return { ...result, replayed: false };
    }

    const scopeKey = buildScopeKey({ endpoint, userScope, sessionId, idempotencyKey });
    const now = nowFn();
    const existing = entries.get(scopeKey);

    if (existing) {
      if (existing.status === "completed" && now >= existing.expiresAt) {
        entries.delete(scopeKey);
      } else {
        if (existing.fingerprint !== fingerprint) {
          throw new IdempotencyConflictError();
        }
        if (existing.status === "in_progress") {
          const shared = await existing.promise;
          return { ...shared, replayed: true };
        }
        return {
          httpStatus: existing.httpStatus,
          body: existing.body,
          replayed: true,
        };
      }
    }

    prune(now);

    const promise = (async () => {
      try {
        const result = await work();
        const completed = {
          status: "completed",
          fingerprint,
          httpStatus: result.httpStatus,
          body: result.body,
          createdAt: nowFn(),
          expiresAt: nowFn() + ttlMs,
        };
        entries.set(scopeKey, completed);
        return result;
      } catch (err) {
        // Do not cache unexpected unhandled exceptions
        entries.delete(scopeKey);
        throw err;
      }
    })();

    entries.set(scopeKey, {
      status: "in_progress",
      fingerprint,
      promise,
      createdAt: now,
      expiresAt: now + ttlMs,
    });

    const result = await promise;
    return { ...result, replayed: false };
  }

  function size() {
    const now = nowFn();
    for (const [k, entry] of entries.entries()) {
      if (entry.status === "completed" && now >= entry.expiresAt) {
        entries.delete(k);
      }
    }
    return entries.size;
  }

  function clear() {
    entries.clear();
  }

  return {
    execute,
    size,
    clear,
    maxEntries,
    ttlMs,
  };
}

module.exports = {
  IdempotencyConflictError,
  computeFingerprint,
  sha256Buffer,
  createIdempotencyStore,
};
