import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { runRuleEngine, RULES } from "../lib/ruleEngine.js";

describe("runRuleEngine — security deposit", () => {
  test("flags deposit exceeding the 2-month cap", () => {
    const { flags, fairnessScore } = runRuleEngine({
      monthlyRentINR: 20000,
      securityDepositINR: 120000, // 6 months
    });
    const depositFlag = flags.find((f) => f.title.includes("Security deposit"));
    assert.ok(depositFlag, "expected a security deposit flag");
    assert.equal(depositFlag.level, "HIGH");
    assert.equal(fairnessScore, 75); // 100 - 25
  });

  test("does not flag deposit within the 2-month cap", () => {
    const { flags } = runRuleEngine({
      monthlyRentINR: 20000,
      securityDepositINR: 40000, // exactly 2 months
    });
    const depositFlag = flags.find((f) => f.title.includes("Security deposit"));
    assert.equal(depositFlag, undefined);
  });

  test("skips deposit check when rent or deposit is missing", () => {
    const { flags } = runRuleEngine({ monthlyRentINR: null, securityDepositINR: 50000 });
    const depositFlag = flags.find((f) => f.title.includes("Security deposit"));
    assert.equal(depositFlag, undefined);
  });
});

describe("runRuleEngine — rent hike notice period", () => {
  test("flags short notice period", () => {
    const { flags } = runRuleEngine({
      rentHikePercent: 10,
      noticePeriodDays: 30,
    });
    const hikeFlag = flags.find((f) => f.title.includes("rent-hike"));
    assert.ok(hikeFlag);
    assert.equal(hikeFlag.level, "MEDIUM");
  });

  test("does not flag notice period meeting the 90-day minimum", () => {
    const { flags } = runRuleEngine({
      rentHikePercent: 10,
      noticePeriodDays: 90,
    });
    const hikeFlag = flags.find((f) => f.title.includes("rent-hike") && f.title.includes("notice"));
    assert.equal(hikeFlag, undefined);
  });

  test("flags missing notice period entirely when a hike is stated", () => {
    const { flags } = runRuleEngine({
      rentHikePercent: 10,
      noticePeriodDays: null,
    });
    const hikeFlag = flags.find((f) => f.title.includes("no stated notice period"));
    assert.ok(hikeFlag);
  });
});

describe("runRuleEngine — registration", () => {
  test("flags when registration is explicitly false", () => {
    const { flags } = runRuleEngine({ registrationMentioned: false });
    assert.ok(flags.find((f) => f.title.includes("registration")));
  });

  test("does not flag when registration is true", () => {
    const { flags } = runRuleEngine({ registrationMentioned: true });
    assert.equal(flags.find((f) => f.title.includes("No mention of agreement registration")), undefined);
  });

  test("does not flag when registration is null (unknown, not stated as false)", () => {
    const { flags } = runRuleEngine({ registrationMentioned: null });
    assert.equal(flags.find((f) => f.title.includes("No mention of agreement registration")), undefined);
  });
});

describe("runRuleEngine — lock-in period", () => {
  test("flags lock-in of 11 months or more", () => {
    const { flags } = runRuleEngine({ lockInMonths: 11 });
    assert.ok(flags.find((f) => f.title.includes("lock-in")));
  });

  test("does not flag lock-in under 11 months", () => {
    const { flags } = runRuleEngine({ lockInMonths: 6 });
    assert.equal(flags.find((f) => f.title.includes("lock-in")), undefined);
  });
});

describe("runRuleEngine — otherClauses (AI-review flags)", () => {
  test("includes up to 3 other clauses, tagged ai-review", () => {
    const { flags } = runRuleEngine({
      otherClauses: [
        { title: "Subletting", summary: "Not allowed without consent." },
        { title: "Maintenance", summary: "Tenant pays minor repairs." },
        { title: "Pets", summary: "Not permitted." },
        { title: "Painting", summary: "Should be ignored, 4th item." },
      ],
    });
    const aiFlags = flags.filter((f) => f.source === "ai-review");
    assert.equal(aiFlags.length, 3);
    assert.ok(!aiFlags.some((f) => f.title === "Painting"));
  });

  test("ignores malformed clause entries missing title/summary", () => {
    const { flags } = runRuleEngine({
      otherClauses: [{ title: "Incomplete" }, { summary: "Also incomplete" }],
    });
    const aiFlags = flags.filter((f) => f.source === "ai-review");
    assert.equal(aiFlags.length, 0);
  });
});

describe("runRuleEngine — score math and fallback flag", () => {
  test("score of 100 and fallback flag when nothing is wrong", () => {
    const { flags, fairnessScore } = runRuleEngine({});
    assert.equal(fairnessScore, 100);
    assert.equal(flags.length, 1);
    assert.match(flags[0].title, /No major red flags detected/);
  });

  test("combines multiple deductions correctly (deposit + hike-no-notice + no registration)", () => {
    const { fairnessScore } = runRuleEngine({
      monthlyRentINR: 20000,
      securityDepositINR: 120000, // -25
      rentHikePercent: 10,
      noticePeriodDays: null, // -12
      registrationMentioned: false, // -8
    });
    assert.equal(fairnessScore, 100 - 25 - 12 - 8); // 55
  });

  test("score never goes below 0 even with every deduction stacked", () => {
    const { fairnessScore } = runRuleEngine({
      monthlyRentINR: 10000,
      securityDepositINR: 100000, // -25
      rentHikePercent: 50,
      noticePeriodDays: 0, // -15
      registrationMentioned: false, // -8
      lockInMonths: 24, // -5
    });
    // 100 - 25 - 15 - 8 - 5 = 47, doesn't actually hit the floor with
    // these rules — assert the real computed value and that it's clamped
    // within [0, 100] regardless.
    assert.equal(fairnessScore, 47);
    assert.ok(fairnessScore >= 0 && fairnessScore <= 100);
  });

  test("documented rule weights are stable (regression guard against accidental changes)", () => {
    assert.equal(RULES.MAX_DEPOSIT_MONTHS, 2);
    assert.equal(RULES.MIN_NOTICE_DAYS, 90);
    assert.equal(RULES.MAX_REGISTRATION_DAYS, 60);
  });

  test("score is always within [0, 100] regardless of how many flags fire", () => {
    // Note: with current rule weights (max combined deduction = 53), the
    // 0-floor can't actually be hit via public input — this test documents
    // that fact rather than faking a scenario that reaches it. The
    // Math.max(0, ...) clamp in the implementation remains a defensive
    // guard for if/when new rules with larger deductions are added.
    const { fairnessScore } = runRuleEngine({
      monthlyRentINR: 10000,
      securityDepositINR: 100000,
      rentHikePercent: 50,
      noticePeriodDays: 0,
      registrationMentioned: false,
      lockInMonths: 24,
    });
    assert.ok(fairnessScore >= 0 && fairnessScore <= 100);
  });
});