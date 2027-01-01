import { db } from "../core/db.js";
import { frontendOrigin } from "../alerts/config.js";
import { sendResendEmail } from "../alerts/resend.js";
import { ensureAlertPreferences } from "../alerts/store.js";
import { normalizeEmail } from "../core/auth-session.js";
import { signPurposeToken, verifyPurposeToken } from "../core/signed-token.js";
import { postalAddress, renderEmail } from "../email/layout.js";
import { cleanTickers, publicInvestor } from "../public/filings.js";
import { ensureSendTables } from "./sends.js";

let ready: Promise<void> | null = null;

export function ensureSubscriberTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.queryApi(`
        CREATE TABLE IF NOT EXISTS email_subscribers (
          email text PRIMARY KEY,
          investors text[] NOT NULL DEFAULT '{}',
          source text,
          ref text,
          visitor_id text,
          created_at timestamptz NOT NULL DEFAULT now(),
          asked_at timestamptz NOT NULL DEFAULT now(),
          confirmed_at timestamptz
        )
      `);
      await db.queryApi(`
        CREATE TABLE IF NOT EXISTS investor_follows (
          user_id text NOT NULL,
          investor_id text NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (user_id, investor_id)
        )
      `);
      await db.queryApi(`ALTER TABLE email_subscribers ADD COLUMN IF NOT EXISTS tickers text[] NOT NULL DEFAULT '{}'`);
      await db.queryApi(`
        CREATE TABLE IF NOT EXISTS stock_follows (
          user_id text NOT NULL,
          ticker text NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (user_id, ticker)
        )
      `);
      await db.queryApi(`CREATE INDEX IF NOT EXISTS stock_follows_ticker_idx ON stock_follows (ticker)`);
      await db.queryApi(`ALTER TABLE stock_follows ENABLE ROW LEVEL SECURITY`);
      await db.queryApi(`CREATE INDEX IF NOT EXISTS investor_follows_investor_idx ON investor_follows (investor_id)`);
      await db.queryApi(`ALTER TABLE alert_preferences ADD COLUMN IF NOT EXISTS follow_alerts boolean NOT NULL DEFAULT true`);
      await db.queryApi(`ALTER TABLE email_subscribers ENABLE ROW LEVEL SECURITY`);
      await db.queryApi(`ALTER TABLE investor_follows ENABLE ROW LEVEL SECURITY`);
      await ensureSendTables();
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

/** Keeps only investors we track, once each. */
export function cleanInvestorIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.slice(0, 100).flatMap((id) => publicInvestor(typeof id === "string" ? id : "")?.id ?? []))];
}

const shortText = (raw: unknown, max: number) => String(raw ?? "").trim().slice(0, max) || null;

export type SubscribeInput = {
  email: unknown;
  investors?: unknown;
  tickers?: unknown;
  source?: unknown;
  ref?: unknown;
  visitorId?: unknown;
};

/**
 * Double opt-in: nobody gets the weekly email until they click the link in this one.
 * Returns false only for an invalid address, so the response never reveals who is subscribed.
 */
export async function subscribe(input: SubscribeInput): Promise<boolean> {
  const email = normalizeEmail(input.email);
  if (!email) return false;
  await ensureSubscriberTables();
  const investors = cleanInvestorIds(input.investors);
  const tickers = cleanTickers(input.tickers ?? []);
  // At most one confirmation email per address every 10 minutes, and none once confirmed.
  const row = await db.oneApi<{ email: string }>(
    `INSERT INTO email_subscribers AS s (email, investors, tickers, source, ref, visitor_id)
     VALUES ($1, $2, $6, $3, $4, $5)
     ON CONFLICT (email) DO UPDATE SET
       investors = CASE WHEN cardinality(EXCLUDED.investors) > 0 THEN EXCLUDED.investors ELSE s.investors END,
       tickers = CASE WHEN cardinality(EXCLUDED.tickers) > 0 THEN EXCLUDED.tickers ELSE s.tickers END,
       asked_at = now()
     WHERE (s.confirmed_at IS NULL AND s.asked_at < now() - interval '10 minutes')
        OR EXISTS (SELECT 1 FROM email_suppressions x WHERE x.email = s.email AND s.asked_at < now() - interval '10 minutes')
     RETURNING s.email`,
    [email, investors, shortText(input.source, 60), shortText(input.ref, 32), shortText(input.visitorId, 64), tickers],
  );
  if (!row && !(await askedToChangeList(email, investors, tickers))) return true;

  // A confirmed reader's list only changes from their own mailbox, so the new list travels in the link.
  const token = row
    ? signPurposeToken("confirm_email", email, 7 * 86_400_000)
    : signPurposeToken("update_list", JSON.stringify({ email, investors, tickers }), 7 * 86_400_000);
  const names = investors.map((id) => publicInvestor(id)!.name);
  const content = {
    subject: row ? "Confirm your free Mercerline weekly email" : "Update your Mercerline list?",
    title: row ? "One click and you are in" : "Update your list",
    paragraphs: [
      row
        ? "Confirm this address to get a free weekly email with the biggest trades disclosed by the politicians, executives and funds we track." +
          (postalAddress() ? "" : " It has not started yet. You will get the first one.")
        : "You already get our weekly email. Confirm to change what comes first in it.",
      ...(names.length ? [`You will see these first: ${names.slice(0, 6).join(", ")}${names.length > 6 ? " and more" : ""}.`] : []),
      ...(tickers.length ? [`Trades in your stocks come first: ${tickers.slice(0, 8).join(", ")}${tickers.length > 8 ? " and more" : ""}.`] : []),
    ],
    cta: { label: row ? "Confirm my email" : "Update my list", url: `${frontendOrigin()}/confirm-email#t=${token}` },
    note: row ? "If you did not ask for this, ignore it and you will not hear from us again." : "If you did not ask for this, ignore it and nothing changes.",
  };
  const result = await sendResendEmail({ sender: "account", to: email, subject: content.subject, ...renderEmail(content) });
  if (!result.ok) {
    console.warn("[subscribe] confirm_send_failed", { status: result.status, error: result.error });
    // Let the person try again straight away.
    await db.queryApi(`UPDATE email_subscribers SET asked_at = 'epoch' WHERE email = $1`, [email]);
    throw new Error("confirm_send_failed");
  }
  return true;
}

/** True when a confirmed reader sent a different list and we have not emailed them in the last 10 minutes. */
async function askedToChangeList(email: string, investors: string[], tickers: string[]): Promise<boolean> {
  if (!investors.length && !tickers.length) return false;
  const row = await db.oneApi(
    `UPDATE email_subscribers SET asked_at = now()
     WHERE email = $1 AND confirmed_at IS NOT NULL AND asked_at < now() - interval '10 minutes'
       AND ((cardinality($2::text[]) > 0 AND investors <> $2::text[]) OR (cardinality($3::text[]) > 0 AND tickers <> $3::text[]))
     RETURNING email`,
    [email, investors, tickers],
  );
  return Boolean(row);
}

export async function confirmSubscriber(tokenRaw: unknown): Promise<{ investors: string[] } | null> {
  await ensureSubscriberTables();
  const change = verifyPurposeToken("update_list", tokenRaw);
  if (change) {
    const { email, investors, tickers } = JSON.parse(change) as { email: string } & Follows;
    return db.oneApi<{ investors: string[] }>(
      `UPDATE email_subscribers SET
         investors = CASE WHEN cardinality($2::text[]) > 0 THEN $2::text[] ELSE investors END,
         tickers = CASE WHEN cardinality($3::text[]) > 0 THEN $3::text[] ELSE tickers END
       WHERE email = $1 RETURNING investors`,
      [email, investors, tickers],
    );
  }
  const email = verifyPurposeToken("confirm_email", tokenRaw);
  if (!email) return null;
  const row = await db.oneApi<{ investors: string[] }>(
    `UPDATE email_subscribers SET confirmed_at = coalesce(confirmed_at, now()) WHERE email = $1 RETURNING investors`,
    [email],
  );
  if (!row) return null;
  // Someone who left and has now asked again wants the email back.
  await db.queryApi(
    `DELETE FROM email_suppressions x USING email_subscribers s
     WHERE x.email = $1 AND s.email = x.email AND s.asked_at > x.created_at`,
    [email],
  );
  return row;
}

export type Follows = { investors: string[]; tickers: string[] };

export async function listFollows(userId: string): Promise<Follows> {
  await ensureSubscriberTables();
  const row = await db.oneApi<Follows>(
    `SELECT ARRAY(SELECT investor_id FROM investor_follows WHERE user_id = $1 ORDER BY created_at, investor_id) AS investors,
       ARRAY(SELECT ticker FROM stock_follows WHERE user_id = $1 ORDER BY created_at, ticker) AS tickers`,
    [userId],
  );
  return row ?? { investors: [], tickers: [] };
}

/** Rows that stay keep their date, because alerts only cover filings stored after someone started following. */
async function replaceList(table: "investor_follows" | "stock_follows", column: string, userId: string, values: string[]) {
  await ensureSubscriberTables();
  await db.transactionApi(async (client) => {
    await client.query(`DELETE FROM ${table} WHERE user_id = $1 AND NOT (${column} = ANY($2::text[]))`, [userId, values]);
    await client.query(`INSERT INTO ${table} (user_id, ${column}) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`, [
      userId,
      values,
    ]);
  });
}

export const replaceFollows = (userId: string, investors: string[]) =>
  replaceList("investor_follows", "investor_id", userId, investors);
export const replaceStockFollows = (userId: string, tickers: string[]) =>
  replaceList("stock_follows", "ticker", userId, tickers);

export async function followAlertsOn(userId: string): Promise<boolean> {
  const row = await db.oneApi<{ on: boolean }>(`SELECT follow_alerts AS on FROM alert_preferences WHERE user_id = $1`, [userId]);
  return row?.on ?? true;
}

export async function setFollowAlerts(userId: string, email: string, on: boolean): Promise<void> {
  await ensureSubscriberTables();
  await ensureAlertPreferences(userId, email, "UTC");
  await db.queryApi(`UPDATE alert_preferences SET follow_alerts = $2, updated_at = now() WHERE user_id = $1`, [userId, on]);
}

/** Picks made with a free email carry over to the paid account with the same address. */
export async function followsFromSubscription(emailRaw: string | null): Promise<Follows> {
  const none = { investors: [], tickers: [] };
  const email = normalizeEmail(emailRaw);
  if (!email) return none;
  await ensureSubscriberTables();
  return (await db.oneApi<Follows>(`SELECT investors, tickers FROM email_subscribers WHERE email = $1`, [email])) ?? none;
}

export const HEARD_FROM = ["ai", "search", "x", "reddit", "youtube", "social", "friend", "other"] as const;

/** Someone who found us in ChatGPT often arrives later by typing the name, so we also ask. First answer stays. */
export async function saveHeardFrom(userId: string, answer: unknown): Promise<void> {
  const known = HEARD_FROM.find((a) => a === answer);
  if (known) await db.queryApi(`UPDATE app_users SET heard_from = $2 WHERE id::text = $1 AND heard_from IS NULL`, [userId, known]);
}
