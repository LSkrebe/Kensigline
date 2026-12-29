import { createHmac, timingSafeEqual } from "node:crypto";
import { authConfigured, authSecret } from "./auth-session.js";

/** Small signed links for email preferences. They never sign anyone in. */
export type TokenPurpose = "unsubscribe" | "confirm_email" | "update_list";

function signature(purpose: TokenPurpose, body: string): Buffer {
  // The purpose is part of the key, so a token for one action is useless for another.
  return createHmac("sha256", `${authSecret()}:${purpose}`).update(body).digest();
}

export function signPurposeToken(purpose: TokenPurpose, value: string, ttlMs?: number): string {
  if (!authConfigured()) throw new Error("auth_not_configured");
  const body = Buffer.from(JSON.stringify([value, ttlMs ? Date.now() + ttlMs : 0])).toString("base64url");
  return `${body}.${signature(purpose, body).toString("base64url")}`;
}

export function verifyPurposeToken(purpose: TokenPurpose, raw: unknown): string | null {
  const token = String(raw ?? "");
  if (!authConfigured() || token.length > 4_000) return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = signature(purpose, body);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const [value, expiresAt] = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as [unknown, unknown];
    if (typeof value !== "string" || !value) return null;
    if (Number(expiresAt) > 0 && Number(expiresAt) < Date.now()) return null;
    return value;
  } catch {
    return null;
  }
}
