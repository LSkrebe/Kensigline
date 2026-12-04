import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hashPassword,
  normalizeEmail,
  passwordError,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from "./auth-session.js";

test("email normalization", () => {
  assert.equal(normalizeEmail("  Ada@Example.com "), "ada@example.com");
  assert.equal(normalizeEmail("not-an-email"), null);
  assert.equal(normalizeEmail(""), null);
});

test("password length", () => {
  assert.equal(passwordError("short"), "Password must be at least 8 characters.");
  assert.equal(passwordError("longenough"), null);
});

test("password hash round trip", async () => {
  const stored = await hashPassword("correct-horse");
  assert.equal(await verifyPassword("correct-horse", stored), true);
  assert.equal(await verifyPassword("wrong-horse", stored), false);
  assert.equal(await verifyPassword("correct-horse", null), false);
  assert.equal(await verifyPassword("correct-horse", "nope"), false);
});

test("access token carries the user", async () => {
  process.env.AUTH_SECRET = "test-secret-test-secret-test-secret-32";
  const token = await signAccessToken({ id: "user-1", email: "a@b.co", billingExempt: true });
  const user = await verifyAccessToken(token);
  assert.equal(user?.sub, "user-1");
  assert.equal(user?.email, "a@b.co");
  assert.equal(user?.billingExempt, true);
  assert.equal(await verifyAccessToken(`${token}x`), null);
});
