// Shared validation + CORS helpers for the API routes.

// --- CORS -------------------------------------------------------------
// Restricts which origins can call these endpoints. Set ALLOWED_ORIGIN
// in your environment to your deployed domain (e.g. https://rentrakshak.vercel.app).
// Falls back to allowing same-origin/no-origin requests (curl, server-to-server)
// but blocks arbitrary browser origins when the env var is set.

export function applyCors(req, res) {
  const allowedOrigin = process.env.ALLOWED_ORIGIN; // e.g. "https://rentrakshak.vercel.app"
  const origin = req.headers.origin;

  if (allowedOrigin) {
    if (origin === allowedOrigin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
    }
    // If origin doesn't match, we simply don't set the header — browser
    // will block the response from being read by JS on other origins.
  } else {
    // No env var configured (e.g. local dev) — allow same-origin freely.
    res.setHeader("Access-Control-Allow-Origin", origin || "*");
  }

  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true; // caller should return immediately
  }
  return false;
}

// --- Image validation ---------------------------------------------------

const MAX_BASE64_LENGTH = 8_000_000; // ~6MB decoded image cap, generous for phone photos
// Loose but real check: valid base64 charset, reasonable length.
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Validates an incoming image field. Returns { valid: true } or
 * { valid: false, error: "..." }.
 */
export function validateImage(image) {
  if (!image || typeof image !== "string") {
    return { valid: false, error: "Missing image" };
  }
  if (image.length > MAX_BASE64_LENGTH) {
    return { valid: false, error: "Image too large (max ~6MB)" };
  }
  if (image.length < 100) {
    return { valid: false, error: "Image data too short to be valid" };
  }
  if (!BASE64_PATTERN.test(image)) {
    return { valid: false, error: "Image is not valid base64 data" };
  }
  return { valid: true };
}

// --- Flags validation (for negotiate.js) ---------------------------------

const VALID_LEVELS = new Set(["HIGH", "MEDIUM", "INFO"]);
const VALID_SOURCES = new Set(["rule-engine", "ai-review", "system"]);
const MAX_FLAGS = 12;
const MAX_FIELD_LENGTH = 300;

/**
 * Validates and sanitizes a client-supplied flags array before it's
 * allowed anywhere near a prompt. This is the fix for the prompt-injection
 * vector: negotiate.js used to trust flags blindly. Now every field is
 * type-checked, length-capped, and stripped of characters commonly used
 * to break out of a prompt context (newlines collapsed, no raw control
 * chars).
 *
 * @returns {{valid: boolean, error?: string, sanitized?: Array}}
 */
export function validateAndSanitizeFlags(flags) {
  if (!Array.isArray(flags)) {
    return { valid: false, error: "flags must be an array" };
  }
  if (flags.length === 0) {
    return { valid: false, error: "flags array is empty" };
  }
  if (flags.length > MAX_FLAGS) {
    return { valid: false, error: `Too many flags (max ${MAX_FLAGS})` };
  }

  const sanitized = [];
  for (const flag of flags) {
    if (!flag || typeof flag !== "object") {
      return { valid: false, error: "Each flag must be an object" };
    }
    const { level, title, explanation } = flag;

    if (typeof title !== "string" || !title.trim()) {
      return { valid: false, error: "Each flag needs a non-empty string title" };
    }
    if (typeof explanation !== "string" || !explanation.trim()) {
      return { valid: false, error: "Each flag needs a non-empty string explanation" };
    }
    if (level !== undefined && !VALID_LEVELS.has(level)) {
      return { valid: false, error: `Invalid flag level: ${level}` };
    }

    sanitized.push({
      level: VALID_LEVELS.has(level) ? level : "INFO",
      title: sanitizeText(title),
      explanation: sanitizeText(explanation),
    });
  }

  return { valid: true, sanitized };
}

// Strips control characters / collapses newlines so a flag's text can't
// inject new instructions or fake delimiters into the prompt, and caps
// length so one giant field can't dominate the prompt or balloon cost.
function sanitizeText(str) {
  return str
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E\u00A0-\uFFFF]/g, "") // strip non-printable control chars
    .trim()
    .slice(0, MAX_FIELD_LENGTH);
}

export const __testing = { VALID_LEVELS, VALID_SOURCES, MAX_FLAGS, MAX_FIELD_LENGTH, sanitizeText };