const crypto = require("node:crypto");

const DEFAULT_SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const DEFAULT_PENDING_TTL_MS = 5 * 60 * 1000;
const MAX_TURNS = 8;
const MAX_HISTORY_SNAPSHOTS = 10;

function createSessionStore(options = {}) {
  const sessionTtlMs = Number(options.sessionTtlMs || DEFAULT_SESSION_TTL_MS);
  const pendingTtlMs = Number(options.pendingTtlMs || DEFAULT_PENDING_TTL_MS);
  const sessions = new Map();

  function pruneExpired(now = Date.now()) {
    for (const [id, session] of sessions.entries()) {
      if (now - session.updatedAt > sessionTtlMs) {
        sessions.delete(id);
      }
    }
  }

  function getOrCreate(sessionId, tripId) {
    const now = Date.now();
    pruneExpired(now);

    let session = sessions.get(sessionId);
    if (!session) {
      session = {
        sessionId,
        tripId: tripId || "default-trip",
        preferredLanguage: "en-IN",
        activeRoute: null,
        historyStack: [],
        pendingAction: null,
        turns: [],
        createdAt: now,
        updatedAt: now,
      };
      sessions.set(sessionId, session);
    } else {
      if (tripId && tripId !== session.tripId) {
        session.tripId = tripId;
        session.activeRoute = null;
        session.pendingAction = null;
      }
      if (session.pendingAction && now > session.pendingAction.expiresAt) {
        session.pendingAction = null;
      }
      session.updatedAt = now;
    }

    return session;
  }

  function appendTurn(session, role, text, meta = {}) {
    session.turns.push({
      role,
      text: String(text || "").slice(0, 500),
      ...meta,
      at: Date.now(),
    });
    if (session.turns.length > MAX_TURNS) {
      session.turns.splice(0, session.turns.length - MAX_TURNS);
    }
    session.updatedAt = Date.now();
  }

  function setPending(session, action) {
    const now = Date.now();
    const pendingAction = {
      confirmationId: crypto.randomUUID(),
      operationId: action.operationId || crypto.randomUUID(),
      state: action.state || "pending",
      createdAt: now,
      expiresAt: now + pendingTtlMs,
      ...action,
    };
    session.pendingAction = pendingAction;
    session.updatedAt = now;
    return pendingAction;
  }

  function getActivePending(session) {
    if (!session.pendingAction) return null;
    if (Date.now() > session.pendingAction.expiresAt) {
      session.pendingAction = null;
      return null;
    }
    return session.pendingAction;
  }

  function consumePending(session, confirmationId) {
    const pending = getActivePending(session);
    if (!pending) return null;
    if (confirmationId && pending.confirmationId !== confirmationId) {
      return null;
    }
    session.pendingAction = null;
    session.updatedAt = Date.now();
    return pending;
  }

  function clearPending(session) {
    const hadPending = Boolean(getActivePending(session));
    session.pendingAction = null;
    session.updatedAt = Date.now();
    return hadPending;
  }

  function pushHistory(session, routeSnapshot) {
    if (!routeSnapshot) return;
    session.historyStack.push(structuredClone(routeSnapshot));
    if (session.historyStack.length > MAX_HISTORY_SNAPSHOTS) {
      session.historyStack.shift();
    }
    session.updatedAt = Date.now();
  }

  function popHistory(session) {
    const previous = session.historyStack.pop() || null;
    session.updatedAt = Date.now();
    return previous;
  }

  function reset() {
    sessions.clear();
  }

  function size() {
    pruneExpired();
    return sessions.size;
  }

  return {
    getOrCreate,
    appendTurn,
    setPending,
    getActivePending,
    consumePending,
    clearPending,
    pushHistory,
    popHistory,
    reset,
    size,
  };
}

module.exports = {
  createSessionStore,
};
