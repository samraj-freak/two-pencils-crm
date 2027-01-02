import test from "node:test";
import assert from "node:assert/strict";
import { withRetry } from "../src/lib/retry.ts";
import { canAccessPath, isFullAccessRole } from "../src/lib/access.ts";

test("withRetry retries transient failures and resolves on success", async () => {
  let attempts = 0;
  const result = await withRetry(
    async () => {
      attempts += 1;
      if (attempts < 3) throw new Error("Transient 503");
      return "ok";
    },
    { maxAttempts: 4, baseDelayMs: 10 }
  );
  assert.equal(result, "ok");
  assert.equal(attempts, 3);
});

test("withRetry throws after exhausting maxAttempts", async () => {
  let attempts = 0;
  await assert.rejects(
    () =>
      withRetry(
        async () => {
          attempts += 1;
          throw new Error("Persistent failure");
        },
        { maxAttempts: 2, baseDelayMs: 10 }
      ),
    /Persistent failure/
  );
  assert.equal(attempts, 2);
});

test("role-based module access restricts employee accounts to granted modules only", () => {
  assert.equal(isFullAccessRole("super_admin"), true);
  assert.equal(isFullAccessRole("founder"), true);
  assert.equal(isFullAccessRole("designer"), false);

  // Super Admin & Founder always have full access even if moduleAccess is restricted
  assert.equal(canAccessPath("super_admin", ["tasks"], "/finance/revenue"), true);
  assert.equal(canAccessPath("founder", ["tasks"], "/team"), true);

  // Employee with ["tasks", "projects"] can access /tasks and /projects, but not /finance or /team
  assert.equal(canAccessPath("designer", ["tasks", "projects"], "/tasks"), true);
  assert.equal(canAccessPath("designer", ["tasks", "projects"], "/projects"), true);
  assert.equal(canAccessPath("designer", ["tasks", "projects"], "/finance/revenue"), false);
  assert.equal(canAccessPath("designer", ["tasks", "projects"], "/team"), false);
  assert.equal(canAccessPath("designer", ["tasks", "projects"], "/leads"), false);
});
