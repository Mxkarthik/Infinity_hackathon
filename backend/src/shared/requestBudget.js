function createRequestBudget({ maxKeys = 4096, now = Date.now } = {}) {
  const buckets = new Map();

  function consume(key, limit, windowMs) {
    const time = now();
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= time) {
      if (buckets.size >= maxKeys) {
        for (const [storedKey, storedBucket] of buckets) {
          if (storedBucket.resetAt <= time) buckets.delete(storedKey);
        }
      }
      if (buckets.size >= maxKeys) {
        return { allowed: false, retryAfterSeconds: Math.ceil(windowMs / 1000) };
      }
      bucket = { count: 0, resetAt: time + windowMs };
      buckets.set(key, bucket);
    }

    if (bucket.count >= limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - time) / 1000)),
      };
    }
    bucket.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  }

  return { consume };
}

module.exports = { createRequestBudget };
