// In-memory, IP-based rate limiter for Vercel serverless functions.
//
// Honest limitation: serverless instances are ephemeral and can scale to
// multiple concurrent containers, so this is NOT a perfectly accurate
// distributed limiter — a determined attacker spread across many cold
// starts could exceed it slightly. What it DOES reliably stop is the
// realistic threat for a hackathon demo: a single script or browser tab
// hammering the endpoint in a loop, which is the actual risk that burns
// through a 20-request/day Gemini quota in seconds. For production scale,
// swap this Map for Redis/Upstash with the same interface.

const WINDOW_MS = 60_000; // 1 minute window
const MAX_REQUESTS_PER_WINDOW = 5; // generous for real use, blocks scripted abuse

// Module-level Map persists across invocations within the same warm
// serverless instance (not across cold starts/instances — see note above).
const hits = new Map();

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    // x-forwarded-for can be a comma-separated list; first is the client.
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

// Periodically clear stale entries so the Map doesn't grow unbounded on
// a long-lived warm instance.
function pruneStale(now) {
  for (const [ip, record] of hits.entries()) {
    if (now - record.windowStart > WINDOW_MS) {
      hits.delete(ip);
    }
  }
}

/**
 * Checks and records a request against the rate limit for this IP.
 * Call this at the top of a handler before doing any expensive work.
 *
 * @returns {{allowed: boolean, retryAfterSeconds?: number}}
 */
export function checkRateLimit(req) {
  const ip = getClientIp(req);
  const now = Date.now();

  if (hits.size > 500) pruneStale(now);

  let record = hits.get(ip);
  if (!record || now - record.windowStart > WINDOW_MS) {
    record = { windowStart: now, count: 0 };
    hits.set(ip, record);
  }

  record.count += 1;

  if (record.count > MAX_REQUESTS_PER_WINDOW) {
    const retryAfterSeconds = Math.ceil((record.windowStart + WINDOW_MS - now) / 1000);
    return { allowed: false, retryAfterSeconds: Math.max(retryAfterSeconds, 1) };
  }

  return { allowed: true };
}

/**
 * Convenience wrapper: applies the rate limit check and writes a 429
 * response if exceeded. Returns true if the request was blocked (caller
 * should return immediately after calling this).
 */
export function enforceRateLimit(req, res) {
  const result = checkRateLimit(req);
  if (!result.allowed) {
    res.setHeader("Retry-After", String(result.retryAfterSeconds));
    res.status(429).json({
      error: "Too many requests",
      reason: "client_rate_limited",
      retryAfterSeconds: result.retryAfterSeconds,
    });
    return true;
  }
  return false;
}