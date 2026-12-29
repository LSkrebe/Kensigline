import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import type http from "node:http";
import { promisify } from "node:util";
import * as jose from "jose";

const scrypt = promisify(scryptCb);

export type AuthUser = { sub: string; email: string | null; billingExempt: boolean };

const ISSUER = "mercerline";
const AUDIENCE = "authenticated";

type SessionCheck = (userId: string, issuedAtSeconds: number) => Promise<boolean>;
let sessionCheck: SessionCheck | null = null;

/** Lets the user store reject sessions issued before a password change. Kept as a hook so this file stays free of the database. */
export function registerSessionCheck(check: SessionCheck | null): void {
  sessionCheck = check;
}

export function authSecret(): string {
  return String(process.env.AUTH_SECRET ?? "").trim();
}

export function authConfigured(): boolean {
  return authSecret().length >= 32;
}

export function bearerToken(req: http.IncomingMessage): string | null {
  const raw = req.headers.authorization;
  if (!raw || typeof raw !== "string") return null;
  const m = raw.match(/^\s*Bearer\s+(\S+)\s*$/i);
  return m?.[1] ?? null;
}

export function normalizeEmail(raw: unknown): string | null {
  const email = String(raw ?? "").trim().toLowerCase();
  if (email.length < 3 || email.length > 320) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function passwordError(raw: unknown): string | null {
  const password = String(raw ?? "");
  if (password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 200) return "Password is too long.";
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = (await scrypt(password, salt, 32)) as Buffer;
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [kind, saltB64, keyB64] = stored.split("$");
  if (kind !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const salt = Buffer.from(saltB64, "base64");
  if (!expected.length || !salt.length) return false;
  const key = (await scrypt(password, salt, expected.length)) as Buffer;
  if (key.length !== expected.length) return false;
  return timingSafeEqual(key, expected);
}

export async function signAccessToken(user: {
  id: string;
  email: string;
  billingExempt: boolean;
}): Promise<string> {
  const key = new TextEncoder().encode(authSecret());
  return new jose.SignJWT({
    email: user.email,
    app_metadata: { billing_exempt: user.billingExempt },
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(key);
}

export async function verifyAccessToken(token: string): Promise<AuthUser | null> {
  if (!token || !authConfigured()) return null;
  try {
    const key = new TextEncoder().encode(authSecret());
    const { payload } = await jose.jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    const sub = String(payload.sub ?? "");
    if (!sub) return null;
    if (sessionCheck && !(await sessionCheck(sub, Number(payload.iat ?? 0)))) return null;
    const email = payload.email != null ? String(payload.email) : null;
    const meta = payload.app_metadata;
    let billingExempt = false;
    if (meta && typeof meta === "object") {
      const m = meta as Record<string, unknown>;
      billingExempt = m.billing_exempt === true || String(m.role ?? "").trim().toLowerCase() === "owner";
    }
    return { sub, email, billingExempt };
  } catch {
    return null;
  }
}
