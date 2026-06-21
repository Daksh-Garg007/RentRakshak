// Shared helper for calling the Gemini API with automatic retry on
// transient failures (429 rate-limited, 503 overloaded, network errors).
//
// Exponential backoff with jitter: 1s, 2s, 4s (+ up to 300ms random jitter
// each time), capped at MAX_RETRIES attempts total.
//
// Special case: a 429 can mean two very different things —
//   (a) a short-lived per-minute burst limit (retrying briefly helps), or
//   (b) the free tier's PER-DAY quota is fully exhausted (retrying is
//       pointless until the quota resets, often hours away).
// We inspect the error body to tell these apart and skip straight to
// failure on (b) instead of burning ~7s of backoff for nothing.

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1000;
const RETRYABLE_STATUS = new Set([429, 503]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Inspects a Gemini error body to check whether a 429 is a per-day quota
// exhaustion (not worth retrying) vs a short burst limit (worth retrying).
function isDailyQuotaExhausted(data) {
  const violations = data?.error?.details?.find(
    (d) => d["@type"] === "type.googleapis.com/google.rpc.QuotaFailure"
  )?.violations;
  if (!violations) return false;
  return violations.some((v) =>
    String(v.quotaId || "").toLowerCase().includes("perday")
  );
}

/**
 * Calls the Gemini generateContent endpoint, retrying on transient 429/503
 * and on network-level failures (fetch throwing). Fails fast (no retries)
 * on non-retryable client errors and on daily-quota exhaustion.
 *
 * @param {string} model - e.g. "gemini-2.5-flash"
 * @param {object} body - request body (contents, etc.)
 * @returns {Promise<{ok: boolean, status: number, data: any, dailyQuotaExhausted?: boolean}>}
 */
export async function callGemini(model, body) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;

  let lastError = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      // Success — return immediately.
      if (response.ok) {
        const data = await response.json();
        return { ok: true, status: response.status, data };
      }

      const data = await response.json().catch(() => null);

      // Daily quota exhausted — retrying will never help until reset,
      // so bail immediately regardless of how many attempts are left.
      if (response.status === 429 && isDailyQuotaExhausted(data)) {
        console.warn("Gemini daily quota exhausted — skipping retries.");
        return { ok: false, status: response.status, data, dailyQuotaExhausted: true };
      }

      // Other non-retryable client error (e.g. 400 bad request) — fail fast.
      if (!RETRYABLE_STATUS.has(response.status)) {
        return { ok: false, status: response.status, data };
      }

      // Retryable status — log and fall through to backoff, unless this
      // was the last attempt.
      console.warn(
        `Gemini call returned ${response.status} (attempt ${attempt + 1}/${MAX_RETRIES + 1})`
      );
      lastError = { status: response.status };

      if (attempt === MAX_RETRIES) {
        return { ok: false, status: response.status, data };
      }
    } catch (err) {
      // Network-level failure (DNS, timeout, connection reset, etc.)
      console.warn(
        `Gemini call threw on attempt ${attempt + 1}/${MAX_RETRIES + 1}:`,
        err.message
      );
      lastError = err;

      if (attempt === MAX_RETRIES) {
        return { ok: false, status: 0, data: null, error: err };
      }
    }

    // Exponential backoff with jitter before the next attempt.
    const delay = BASE_DELAY_MS * Math.pow(2, attempt) + Math.random() * 300;
    await sleep(delay);
  }

  // Should be unreachable, but just in case.
  return { ok: false, status: 0, data: null, error: lastError };
}

/**
 * Extracts a human-readable error category for the frontend, so the UI
 * can show a specific, honest message instead of a generic failure.
 */
export function classifyGeminiFailure(status, result) {
  if (result?.dailyQuotaExhausted) return "daily_quota_exhausted";
  if (status === 429) return "rate_limited";
  if (status === 503) return "overloaded";
  if (status === 0) return "network_error";
  return "unknown";
}