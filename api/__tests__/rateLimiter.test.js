import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit } from "../lib/rateLimiter.js";

function fakeReq(ip) {
  return { headers: { "x-forwarded-for": ip }, socket: { remoteAddress: ip } };
}

describe("checkRateLimit", () => {
  test("allows requests under the limit", () => {
    const req = fakeReq("1.2.3.4");
    for (let i = 0; i < 5; i++) {
      const result = checkRateLimit(req);
      assert.equal(result.allowed, true, `request ${i + 1} should be allowed`);
    }
  });

  test("blocks requests once the per-window limit is exceeded", () => {
    const req = fakeReq("5.6.7.8");
    let lastResult;
    for (let i = 0; i < 6; i++) {
      lastResult = checkRateLimit(req);
    }
    assert.equal(lastResult.allowed, false);
    assert.ok(lastResult.retryAfterSeconds > 0);
  });

  test("tracks different IPs independently", () => {
    const reqA = fakeReq("9.9.9.9");
    const reqB = fakeReq("8.8.8.8");
    for (let i = 0; i < 5; i++) checkRateLimit(reqA);
    const resultB = checkRateLimit(reqB);
    assert.equal(resultB.allowed, true, "a different IP should not be affected by reqA's usage");
  });

  test("falls back to socket.remoteAddress when x-forwarded-for is absent", () => {
    const req = { headers: {}, socket: { remoteAddress: "10.0.0.1" } };
    const result = checkRateLimit(req);
    assert.equal(result.allowed, true);
  });
});