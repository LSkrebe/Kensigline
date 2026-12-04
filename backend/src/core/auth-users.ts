import { db } from "./db.js";
import {
  authConfigured,
  hashPassword,
  normalizeEmail,
  passwordError,
  signAccessToken,
  verifyPassword,
} from "./auth-session.js";

export type AuthSession = {
  access_token: string;
  user: { id: string; email: string };
};

export type AuthResult =
  | { ok: true; session: AuthSession }
  | { ok: false; status: number; error: string; message: string };

type UserRow = { id: string; email: string; password_hash: string | null; billing_exempt: boolean };

let schemaReady: Promise<void> | null = null;

export function ensureAuthSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = db
      .queryApi(
        `
        CREATE TABLE IF NOT EXISTS app_users (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          email text NOT NULL,
          password_hash text,
          billing_exempt boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now()
        )
        `,
      )
      .then(() =>
        db.queryApi(
          `CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_key ON app_users (email)`,
        ),
      )
      .then(() => undefined)
      .catch((err) => {
        schemaReady = null;
        throw err;
      });
  }
  return schemaReady;
}

async function sessionFor(row: { id: string; email: string; billing_exempt: boolean }): Promise<AuthSession> {
  const access_token = await signAccessToken({
    id: row.id,
    email: row.email,
    billingExempt: row.billing_exempt === true,
  });
  return { access_token, user: { id: row.id, email: row.email } };
}

/** Whop checkout: find or create the person by email. Password is set later on the sign-in page. */
export async function ensureUserForEmail(email: string): Promise<string | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  if (!authConfigured()) throw new Error("auth_not_configured");
  await ensureAuthSchema();
  const existing = await db.oneApi<UserRow>(`SELECT id FROM app_users WHERE email = $1`, [normalized]);
  if (existing?.id) return existing.id;
  try {
    const created = await db.oneApi<UserRow>(
      `INSERT INTO app_users (email) VALUES ($1) RETURNING id`,
      [normalized],
    );
    return created?.id ?? null;
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "23505") {
      const again = await db.oneApi<UserRow>(`SELECT id FROM app_users WHERE email = $1`, [normalized]);
      return again?.id ?? null;
    }
    throw err;
  }
}

export async function signUpWithPassword(emailRaw: unknown, passwordRaw: unknown): Promise<AuthResult> {
  if (!authConfigured()) {
    return { ok: false, status: 503, error: "auth_not_configured", message: "Sign-in is not configured on the server." };
  }
  const email = normalizeEmail(emailRaw);
  if (!email) return { ok: false, status: 400, error: "invalid_email", message: "Enter a valid email." };
  const weak = passwordError(passwordRaw);
  if (weak) return { ok: false, status: 400, error: "weak_password", message: weak };
  const password = String(passwordRaw);
  await ensureAuthSchema();
  const passwordHash = await hashPassword(password);

  const existing = await db.oneApi<UserRow>(
    `SELECT id, email, password_hash, billing_exempt FROM app_users WHERE email = $1`,
    [email],
  );
  if (existing?.password_hash) {
    return {
      ok: false,
      status: 409,
      error: "email_taken",
      message: "An account with this email already exists. Sign in.",
    };
  }
  if (existing) {
    const claimed = await db.oneApi<UserRow>(
      `UPDATE app_users SET password_hash = $2 WHERE email = $1 AND password_hash IS NULL RETURNING id, email, billing_exempt`,
      [email, passwordHash],
    );
    if (!claimed) {
      return {
        ok: false,
        status: 409,
        error: "email_taken",
        message: "An account with this email already exists. Sign in.",
      };
    }
    return { ok: true, session: await sessionFor(claimed) };
  }

  try {
    const created = await db.oneApi<UserRow>(
      `INSERT INTO app_users (email, password_hash) VALUES ($1, $2) RETURNING id, email, billing_exempt`,
      [email, passwordHash],
    );
    if (!created) {
      return { ok: false, status: 500, error: "signup_failed", message: "Could not create the account." };
    }
    return { ok: true, session: await sessionFor(created) };
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code !== "23505") throw err;
    const claimed = await db.oneApi<UserRow>(
      `UPDATE app_users SET password_hash = $2 WHERE email = $1 AND password_hash IS NULL RETURNING id, email, billing_exempt`,
      [email, passwordHash],
    );
    if (!claimed) {
      return {
        ok: false,
        status: 409,
        error: "email_taken",
        message: "An account with this email already exists. Sign in.",
      };
    }
    return { ok: true, session: await sessionFor(claimed) };
  }
}

export async function signInWithPassword(emailRaw: unknown, passwordRaw: unknown): Promise<AuthResult> {
  if (!authConfigured()) {
    return { ok: false, status: 503, error: "auth_not_configured", message: "Sign-in is not configured on the server." };
  }
  const email = normalizeEmail(emailRaw);
  const password = String(passwordRaw ?? "");
  if (!email || !password) {
    return { ok: false, status: 400, error: "invalid_credentials", message: "Enter your email and password." };
  }
  await ensureAuthSchema();
  const row = await db.oneApi<UserRow>(
    `SELECT id, email, password_hash, billing_exempt FROM app_users WHERE email = $1`,
    [email],
  );
  if (row && !row.password_hash) {
    return {
      ok: false,
      status: 401,
      error: "password_not_set",
      message: "No password on this email yet. Use Create account to set one, then sign in.",
    };
  }
  const match = await verifyPassword(password, row?.password_hash ?? null);
  if (!row || !match) {
    return { ok: false, status: 401, error: "invalid_credentials", message: "Wrong email or password." };
  }
  return { ok: true, session: await sessionFor(row) };
}
