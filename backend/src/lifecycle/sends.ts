import { db } from "../core/db.js";
import { frontendOrigin } from "../alerts/config.js";
import { sendResendEmail } from "../alerts/resend.js";
import { postalAddress, renderEmail, type EmailContent } from "../email/layout.js";
import { signPurposeToken, verifyPurposeToken } from "../core/signed-token.js";

let ready: Promise<void> | null = null;

export function ensureSendTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.queryApi(`
        CREATE TABLE IF NOT EXISTS email_sends (
          dedupe_key text PRIMARY KEY,
          kind text NOT NULL,
          email text NOT NULL,
          sent_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.queryApi(`CREATE INDEX IF NOT EXISTS email_sends_sent_idx ON email_sends (sent_at DESC)`);
      await db.queryApi(`
        CREATE TABLE IF NOT EXISTS email_suppressions (
          email text PRIMARY KEY,
          created_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      await db.queryApi(`ALTER TABLE email_sends ENABLE ROW LEVEL SECURITY`);
      await db.queryApi(`ALTER TABLE email_suppressions ENABLE ROW LEVEL SECURITY`);
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

/** Billing and win-back email stays off until the owner turns it on. Account links are always sent. */
export function lifecycleEmailsEnabled(): boolean {
  return String(process.env.LIFECYCLE_EMAILS_ENABLED ?? "0").trim() === "1";
}

/** Resend's free plan stops at 100 emails a day, so bulk jobs stay below that unless told otherwise. */
export function dailyEmailCap(): number {
  const n = Math.floor(Number(process.env.EMAIL_DAILY_CAP ?? 80));
  return Number.isFinite(n) && n >= 0 ? n : 80;
}

export async function sendsInLastDay(): Promise<number> {
  await ensureSendTables();
  const row = await db.oneApi<{ n: number }>(
    `SELECT count(*)::int AS n FROM email_sends WHERE sent_at > now() - interval '24 hours'`,
  );
  return Number(row?.n ?? 0);
}

export type SendOutcome = "sent" | "duplicate" | "suppressed" | "no_postal_address" | "failed" | "rate_limited";

/**
 * Send one email at most once per dedupe key.
 * `marketing` adds the unsubscribe link and headers, and respects earlier unsubscribes.
 */
export async function sendOnce(input: {
  dedupeKey: string;
  kind: string;
  email: string;
  content: EmailContent;
  marketing: boolean;
}): Promise<SendOutcome> {
  await ensureSendTables();
  const email = input.email.trim().toLowerCase();
  if (input.marketing) {
    if (!postalAddress()) return "no_postal_address";
    if (await db.oneApi(`SELECT 1 AS hit FROM email_suppressions WHERE email = $1`, [email])) return "suppressed";
  }
  const claimed = await db.oneApi<{ dedupe_key: string }>(
    `INSERT INTO email_sends (dedupe_key, kind, email) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING dedupe_key`,
    [input.dedupeKey, input.kind, email],
  );
  if (!claimed) return "duplicate";

  const token = input.marketing ? signPurposeToken("unsubscribe", email) : null;
  const content = token
    ? { ...input.content, unsubscribeUrl: `${frontendOrigin()}/unsubscribe#t=${token}` }
    : input.content;
  let failure: string | null = null;
  let status = 0;
  try {
    const result = await sendResendEmail({
      sender: input.marketing ? "news" : input.kind === "follow_alert" ? "alerts" : "account",
      to: email,
      subject: content.subject,
      ...renderEmail(content),
      ...(token
        ? {
            headers: {
              "List-Unsubscribe": `<${frontendOrigin()}/api/public/unsubscribe?t=${encodeURIComponent(token)}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          }
        : {}),
    });
    if (!result.ok) {
      failure = result.error;
      status = result.status;
    }
  } catch (err) {
    failure = err instanceof Error ? err.message : String(err);
  }
  if (failure === null) return "sent";
  // Give the slot back so the next run retries it.
  await db.queryApi(`DELETE FROM email_sends WHERE dedupe_key = $1`, [input.dedupeKey]);
  console.warn("[email] send_failed", { kind: input.kind, status, error: failure });
  return status === 429 ? "rate_limited" : "failed";
}

export async function unsubscribeWithToken(tokenRaw: unknown): Promise<boolean> {
  const email = verifyPurposeToken("unsubscribe", tokenRaw);
  if (!email) return false;
  await ensureSendTables();
  await db.queryApi(`INSERT INTO email_suppressions (email) VALUES ($1) ON CONFLICT DO NOTHING`, [email]);
  return true;
}
