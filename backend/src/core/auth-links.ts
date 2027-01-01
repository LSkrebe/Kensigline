import { createHash, randomBytes } from "node:crypto";
import { db } from "./db.js";
import { frontendOrigin } from "../alerts/config.js";
import { sendResendEmail } from "../alerts/resend.js";
import { renderEmail } from "../email/layout.js";
import { passwordError } from "./auth-session.js";
import {
  ensureAuthSchema,
  findUserByEmail,
  sessionFor,
  setUserPassword,
  type AuthResult,
  type AuthSession,
} from "./auth-users.js";

export type AuthLinkReason = "reset" | "first_password" | "welcome";

const HOUR = 3_600_000;
const LINK_TTL_MS: Record<AuthLinkReason, number> = {
  reset: HOUR,
  first_password: HOUR,
  // Sent after a payment, which people may only open days later.
  welcome: 7 * 24 * HOUR,
};
const MAX_LINKS_PER_HOUR = 3;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function linkEmail(reason: AuthLinkReason, url: string) {
  if (reason === "welcome") {
    return {
      subject: "You're in. Set your Mercerline password",
      title: "Your membership is active",
      paragraphs: [
        "Choose a password so you can sign in on any device.",
        "This link works once and expires in 7 days.",
      ],
      cta: { label: "Set my password", url },
      note: "If you did not buy a Mercerline membership, reply to this email.",
    };
  }
  return {
    subject: reason === "reset" ? "Reset your Mercerline password" : "Set your Mercerline password",
    title: reason === "reset" ? "Choose a new password" : "Choose your password",
    paragraphs: ["This link works once and expires in 1 hour."],
    cta: { label: reason === "reset" ? "Reset password" : "Set password", url },
    note: "If you did not ask for this, ignore this email. Your account has not changed.",
  };
}

/** Email a one-time link that proves the mailbox. Returns false when it was throttled or could not be sent. */
export async function sendAuthLink(
  user: { id: string; email: string },
  reason: AuthLinkReason,
): Promise<boolean> {
  await ensureAuthSchema();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const allowed = await db.transactionApi(async (client) => {
    // One request at a time per account, or parallel requests all see the same count.
    await client.query(`SELECT id FROM app_users WHERE id = $1::uuid FOR UPDATE`, [user.id]);
    const recent = await client.query(
      `SELECT count(*)::int AS n FROM auth_links WHERE user_id = $1::uuid AND created_at > now() - interval '1 hour'`,
      [user.id],
    );
    if (recent.rows[0].n >= MAX_LINKS_PER_HOUR) return false;
    await client.query(`INSERT INTO auth_links (token_hash, user_id, expires_at) VALUES ($1, $2::uuid, $3::timestamptz)`, [
      tokenHash,
      user.id,
      new Date(Date.now() + LINK_TTL_MS[reason]).toISOString(),
    ]);
    return true;
  });
  if (!allowed) return false;

  // The token sits after "#", so it never reaches server logs, analytics or a Referer header.
  const content = linkEmail(reason, `${frontendOrigin()}/set-password#t=${token}`);
  const email = renderEmail(content);
  const result = await sendResendEmail({ sender: "account", to: user.email, subject: content.subject, ...email });
  if (!result.ok) {
    console.warn("[auth] link_send_failed", { reason, status: result.status, error: result.error });
    await db.queryApi(`DELETE FROM auth_links WHERE token_hash = $1`, [tokenHash]);
    return false;
  }
  return true;
}

/** Never tells the caller whether the email has an account. */
export async function requestAuthLink(emailRaw: unknown): Promise<void> {
  const user = await findUserByEmail(emailRaw);
  if (user) await sendAuthLink(user, user.password_hash ? "reset" : "first_password");
}

export async function setPasswordWithLink(tokenRaw: unknown, passwordRaw: unknown): Promise<AuthResult> {
  const token = String(tokenRaw ?? "").trim();
  const weak = passwordError(passwordRaw);
  if (weak) return { ok: false, status: 400, error: "weak_password", message: weak };
  const expired = {
    ok: false as const,
    status: 400,
    error: "link_expired",
    message: "This link has expired or was already used. Ask for a new one.",
  };
  if (!token || token.length > 200) return expired;
  await ensureAuthSchema();
  const link = await db.oneApi<{ user_id: string }>(
    `UPDATE auth_links SET used_at = now()
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [hashToken(token)],
  );
  if (!link) return expired;
  const user = await setUserPassword(link.user_id, String(passwordRaw), { verifiedByEmail: true });
  if (!user) return expired;
  await db.queryApi(`UPDATE auth_links SET used_at = now() WHERE user_id = $1::uuid AND used_at IS NULL`, [user.id]);
  const session: AuthSession = await sessionFor(user);
  return { ok: true, session };
}
