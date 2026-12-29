import { createHash } from "node:crypto";
import { db } from "./db.js";
import {
  authConfigured,
  hashPassword,
  normalizeEmail,
  passwordError,
  registerSessionCheck,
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

export type SignUpResult = AuthResult | { ok: true; checkEmail: true; userId: string; email: string };

export type UserRow = {
  id: string;
  email: string;
  password_hash: string | null;
  billing_exempt: boolean;
  email_verified_at: string | null;
};

const USER_COLUMNS = `id, email, password_hash, billing_exempt, email_verified_at::text AS email_verified_at`;

let schemaReady: Promise<void> | null = null;

export function ensureAuthSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await db.queryApi(`
        CREATE TABLE IF NOT EXISTS app_users (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          email text NOT NULL,
          password_hash text,
          billing_exempt boolean NOT NULL DEFAULT false,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.queryApi(`CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_key ON app_users (email)`);
      await db.queryApi(`
        ALTER TABLE app_users
          ADD COLUMN IF NOT EXISTS email_verified_at timestamptz,
          ADD COLUMN IF NOT EXISTS sessions_valid_from timestamptz,
          ADD COLUMN IF NOT EXISTS purchase_claim_hash text,
          ADD COLUMN IF NOT EXISTS purchase_claimed_at timestamptz,
          ADD COLUMN IF NOT EXISTS heard_from text
      `);
      await db.queryApi(`
        CREATE TABLE IF NOT EXISTS auth_links (
          token_hash text PRIMARY KEY,
          user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
          created_at timestamptz NOT NULL DEFAULT now(),
          expires_at timestamptz NOT NULL,
          used_at timestamptz
        )
      `);
      await db.queryApi(`CREATE INDEX IF NOT EXISTS auth_links_user_idx ON auth_links (user_id, created_at DESC)`);
      // The API connects as the table owner, so this only shuts out other database roles.
      await db.queryApi(`ALTER TABLE app_users ENABLE ROW LEVEL SECURITY`);
      await db.queryApi(`ALTER TABLE auth_links ENABLE ROW LEVEL SECURITY`);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

const SESSION_CHECK_TTL_MS = 60_000;
const validFromCache = new Map<string, { at: number; validFrom: number }>();

/** Sessions issued before the last password change stop working. */
async function sessionStillValid(userId: string, issuedAtSeconds: number): Promise<boolean> {
  const hit = validFromCache.get(userId);
  if (hit && Date.now() - hit.at < SESSION_CHECK_TTL_MS) return issuedAtSeconds >= hit.validFrom;
  try {
    await ensureAuthSchema();
    const row = await db.oneApi<{ valid_from: number | null }>(
      `SELECT extract(epoch FROM sessions_valid_from)::float8 AS valid_from FROM app_users WHERE id::text = $1`,
      [userId],
    );
    const validFrom = Number(row?.valid_from ?? 0) || 0;
    if (validFromCache.size > 5_000) validFromCache.clear();
    validFromCache.set(userId, { at: Date.now(), validFrom });
    return issuedAtSeconds >= validFrom;
  } catch (err) {
    // A database blip must not sign everyone out; the billing gate still needs the database to grant access.
    console.warn("[auth] session_check_failed", err instanceof Error ? err.message : err);
    return hit ? issuedAtSeconds >= hit.validFrom : true;
  }
}

registerSessionCheck(sessionStillValid);

export async function sessionFor(row: {
  id: string;
  email: string;
  billing_exempt: boolean;
}): Promise<AuthSession> {
  const access_token = await signAccessToken({
    id: row.id,
    email: row.email,
    billingExempt: row.billing_exempt === true,
  });
  return { access_token, user: { id: row.id, email: row.email } };
}

export async function findUserByEmail(emailRaw: unknown): Promise<UserRow | null> {
  const email = normalizeEmail(emailRaw);
  if (!email) return null;
  await ensureAuthSchema();
  return db.oneApi<UserRow>(`SELECT ${USER_COLUMNS} FROM app_users WHERE email = $1`, [email]);
}

export async function findUserById(id: string): Promise<UserRow | null> {
  await ensureAuthSchema();
  return db.oneApi<UserRow>(`SELECT ${USER_COLUMNS} FROM app_users WHERE id::text = $1`, [id]);
}

/** Set a password, end every older session, and optionally record that the mailbox was proven. */
export async function setUserPassword(
  userId: string,
  password: string,
  opts: { verifiedByEmail: boolean },
): Promise<UserRow | null> {
  const passwordHash = await hashPassword(password);
  const row = await db.oneApi<UserRow>(
    `UPDATE app_users
     SET password_hash = $2,
         sessions_valid_from = to_timestamp($4),
         email_verified_at = CASE WHEN $3::boolean THEN coalesce(email_verified_at, now()) ELSE email_verified_at END
     WHERE id = $1::uuid
     RETURNING ${USER_COLUMNS}`,
    // The app's clock, because the next session's issue time comes from it too.
    [userId, passwordHash, opts.verifiedByEmail, Math.floor(Date.now() / 1000)],
  );
  validFromCache.delete(userId);
  return row;
}

export function hashClaimToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Whop checkout: find or create the person by email.
 *
 * Anyone can register an address they do not own, so a password that was set without proving
 * the mailbox is dropped when a purchase arrives for that address. The buyer gets a link by
 * email to choose their own, and whoever set the old one loses access.
 */
export async function ensureUserForPurchase(
  emailRaw: string,
  claimHash: string | null,
): Promise<{ id: string; created: boolean } | null> {
  const email = normalizeEmail(emailRaw);
  if (!email) return null;
  if (!authConfigured()) throw new Error("auth_not_configured");
  await ensureAuthSchema();
  const created = await db.oneApi<{ id: string }>(
    `INSERT INTO app_users (email, purchase_claim_hash) VALUES ($1, $2)
     ON CONFLICT (email) DO NOTHING RETURNING id`,
    [email, claimHash],
  );
  if (created) return { id: created.id, created: true };

  const existing = await db.oneApi<{ id: string; dropped: boolean }>(
    `WITH target AS (SELECT id, password_hash, email_verified_at, purchase_claim_hash FROM app_users WHERE email = $1),
     dropped AS (
       UPDATE app_users u
       SET password_hash = NULL, sessions_valid_from = to_timestamp($3)
       FROM target t
       WHERE u.id = t.id AND t.password_hash IS NOT NULL AND t.email_verified_at IS NULL
         AND (t.purchase_claim_hash IS NULL OR t.purchase_claim_hash IS DISTINCT FROM $2::text)
       RETURNING u.id
     )
     SELECT t.id, EXISTS (SELECT 1 FROM dropped) AS dropped FROM target t`,
    [email, claimHash, Math.floor(Date.now() / 1000) + 1],
  );
  if (existing?.dropped) {
    validFromCache.delete(existing.id);
    console.warn("[auth] dropped unverified password after purchase", { user_id: existing.id });
  }
  return existing ? { id: existing.id, created: false } : null;
}

/**
 * The browser that opened a checkout holds a random secret; only its hash travels with the purchase.
 * It can open the account that purchase created, once, and never an account that already existed.
 */
export async function redeemPurchaseClaim(userId: string, claimHash: string): Promise<AuthSession | null> {
  await ensureAuthSchema();
  const row = await db.oneApi<UserRow>(
    `UPDATE app_users SET purchase_claimed_at = now()
     WHERE id::text = $1
       AND purchase_claim_hash = $2
       AND purchase_claimed_at IS NULL
       AND password_hash IS NULL
       AND email_verified_at IS NULL
       AND created_at > now() - interval '24 hours'
     RETURNING ${USER_COLUMNS}`,
    [userId, claimHash],
  );
  return row ? sessionFor(row) : null;
}

export async function signUpWithPassword(emailRaw: unknown, passwordRaw: unknown): Promise<SignUpResult> {
  if (!authConfigured()) {
    return { ok: false, status: 503, error: "auth_not_configured", message: "Sign-in is not configured on the server." };
  }
  const email = normalizeEmail(emailRaw);
  if (!email) return { ok: false, status: 400, error: "invalid_email", message: "Enter a valid email." };
  const weak = passwordError(passwordRaw);
  if (weak) return { ok: false, status: 400, error: "weak_password", message: weak };
  await ensureAuthSchema();
  const passwordHash = await hashPassword(String(passwordRaw));

  const created = await db.oneApi<UserRow>(
    `INSERT INTO app_users (email, password_hash) VALUES ($1, $2)
     ON CONFLICT (email) DO NOTHING RETURNING ${USER_COLUMNS}`,
    [email, passwordHash],
  );
  if (created) return { ok: true, session: await sessionFor(created) };

  const existing = await findUserByEmail(email);
  if (!existing) {
    return { ok: false, status: 500, error: "signup_failed", message: "Could not create the account." };
  }
  if (existing.password_hash) {
    return {
      ok: false,
      status: 409,
      error: "email_taken",
      message: "An account with this email already exists. Sign in, or reset your password.",
    };
  }
  // The account came from a purchase. Only its mailbox can choose the first password.
  return { ok: true, checkEmail: true, userId: existing.id, email: existing.email };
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
  const row = await findUserByEmail(email);
  const match = await verifyPassword(password, row?.password_hash ?? null);
  if (!row || !match) {
    // Same answer for a wrong password, an unknown email and an account with no password yet.
    return {
      ok: false,
      status: 401,
      error: "invalid_credentials",
      message: "Wrong email or password. If you have not set a password yet, choose \"Email me a link\".",
    };
  }
  return { ok: true, session: await sessionFor(row) };
}
