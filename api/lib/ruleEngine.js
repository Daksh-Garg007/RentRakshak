// Deterministic rule engine — pure function, no I/O, no Gemini calls.
// Extracted from analyze.js so it can be unit tested in isolation.
//
// Gemini's job is ONLY to extract facts from the document image; this
// module is the only thing that decides fairness, applies legal
// thresholds, and computes the score. Keeping this separate from the
// HTTP handler and from the AI call is what makes the score auditable
// and testable — same input facts always produce the same output.

// Legal thresholds (Model Tenancy Act, 2021 + 2025 rent rules)
export const RULES = {
  MAX_DEPOSIT_MONTHS: 2,      // security deposit should not exceed 2 months' rent
  MIN_NOTICE_DAYS: 90,        // rent hikes require at least 90 days' written notice
  MAX_REGISTRATION_DAYS: 60,  // agreements must be registered within 60 days
};

/**
 * @param {object} facts - structured facts extracted by Gemini Vision
 * @returns {{flags: Array, fairnessScore: number}}
 */
export function runRuleEngine(facts) {
  const flags = [];
  let score = 100;

  const {
    monthlyRentINR,
    securityDepositINR,
    noticePeriodDays,
    rentHikePercent,
    registrationMentioned,
    lockInMonths,
    otherClauses,
  } = facts;

  // 1. Security deposit cap
  if (monthlyRentINR && securityDepositINR) {
    const depositMonths = securityDepositINR / monthlyRentINR;
    if (depositMonths > RULES.MAX_DEPOSIT_MONTHS) {
      flags.push({
        level: "HIGH",
        title: `Security deposit: ₹${securityDepositINR.toLocaleString("en-IN")} (${depositMonths.toFixed(1)} months' rent)`,
        explanation: `Exceeds the ${RULES.MAX_DEPOSIT_MONTHS}-month cap set under India's 2025 rent rules.`,
        source: "rule-engine",
      });
      score -= 25;
    }
  }

  // 2. Rent hike notice period
  if (rentHikePercent && noticePeriodDays !== null && noticePeriodDays !== undefined) {
    if (noticePeriodDays < RULES.MIN_NOTICE_DAYS) {
      flags.push({
        level: "MEDIUM",
        title: `${rentHikePercent}% rent-hike clause with ${noticePeriodDays}-day notice`,
        explanation: `Increases require at least ${RULES.MIN_NOTICE_DAYS} days' written notice — this falls short.`,
        source: "rule-engine",
      });
      score -= 15;
    }
  } else if (rentHikePercent && (noticePeriodDays === null || noticePeriodDays === undefined)) {
    flags.push({
      level: "MEDIUM",
      title: `${rentHikePercent}% rent-hike clause with no stated notice period`,
      explanation: `Increases require at least ${RULES.MIN_NOTICE_DAYS} days' written notice — none is specified.`,
      source: "rule-engine",
    });
    score -= 12;
  }

  // 3. Registration
  if (registrationMentioned === false) {
    flags.push({
      level: "INFO",
      title: "No mention of agreement registration",
      explanation: `Agreements must be registered within ${RULES.MAX_REGISTRATION_DAYS} days to stay legally valid.`,
      source: "rule-engine",
    });
    score -= 8;
  }

  // 4. Lock-in period
  if (lockInMonths && lockInMonths >= 11) {
    flags.push({
      level: "INFO",
      title: `${lockInMonths}-month lock-in period`,
      explanation: "Check what happens to your deposit if you need to leave early — this is a common dispute point.",
      source: "rule-engine",
    });
    score -= 5;
  }

  // 5. Other clauses Gemini noticed but couldn't be rule-checked.
  // Marked "ai-review" so the frontend can visually distinguish these
  // from deterministic rule-engine findings.
  if (Array.isArray(otherClauses)) {
    otherClauses.slice(0, 3).forEach((clause) => {
      if (clause?.title && clause?.summary) {
        flags.push({
          level: "INFO",
          title: clause.title,
          explanation: clause.summary,
          source: "ai-review",
        });
      }
    });
  }

  if (flags.length === 0) {
    flags.push({
      level: "INFO",
      title: "No major red flags detected",
      explanation: "Based on what we could extract, this agreement looks broadly within the standard rules — always read the full document yourself.",
      source: "rule-engine",
    });
  }

  score = Math.max(0, Math.min(100, score));

  return { flags, fairnessScore: score };
}