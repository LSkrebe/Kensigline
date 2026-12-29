/** Scheduled email. Each job is safe to run as often as you like: nothing is sent twice. */
import { createHash } from "node:crypto";
import { db } from "../core/db.js";
import { frontendOrigin } from "../alerts/config.js";
import { ACTIVE_SUBSCRIPTION_STATUSES } from "../billing/config.js";
import { ensureAuthSchema } from "../core/auth-users.js";
import { listFilings, type PublicFiling } from "../public/filings.js";
import { filingHeadline } from "../public/format.js";
import { ensureBillingEvents } from "./billing-events.js";
import { filingItem, isNews, isStockNews, pickForReader, weekKey } from "./pick.js";
import { dailyEmailCap, lifecycleEmailsEnabled, sendOnce, sendsInLastDay, type SendOutcome } from "./sends.js";
import { ensureSubscriberTables } from "./subscribers.js";

export type JobResult = Partial<Record<SendOutcome, number>> & { stopped?: string };

const ACTIVE = [...ACTIVE_SUBSCRIPTION_STATUSES];
const link = (path: string, campaign: string) =>
  `${frontendOrigin()}${path}${path.includes("?") ? "&" : "?"}r=email&utm_source=mercerline&utm_medium=email&utm_campaign=${campaign}`;

/** Runs sends one by one and stops at the daily limit or when the provider asks us to slow down. */
async function sendAll(jobs: (() => Promise<SendOutcome>)[]): Promise<JobResult> {
  const result: JobResult = {};
  let room = dailyEmailCap() - (await sendsInLastDay());
  for (const job of jobs) {
    if (room <= 0) return { ...result, stopped: "daily_cap" };
    const outcome = await job();
    result[outcome] = (result[outcome] ?? 0) + 1;
    if (outcome === "sent") room -= 1;
    if (outcome === "rate_limited" || outcome === "no_postal_address") return { ...result, stopped: outcome };
  }
  return result;
}

/** Free weekly email. Run daily: whoever did not fit under the daily limit is sent the next day. */
export async function runWeeklyEmail(now = new Date()): Promise<JobResult> {
  await ensureSubscriberTables();
  const week = weekKey(now);
  const filings = await listFilings({ limit: 2_000, filedWithinDays: 7 });
  if (!filings.length) return { stopped: "no_filings" };
  const readers = await db.queryApi<{ email: string; investors: string[]; tickers: string[] }>(
    `SELECT s.email, s.investors, s.tickers FROM email_subscribers s
     WHERE s.confirmed_at IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM email_suppressions x WHERE x.email = s.email)
       AND NOT EXISTS (SELECT 1 FROM email_sends e WHERE e.dedupe_key = 'weekly:' || $1 || ':' || s.email)
       AND NOT EXISTS (SELECT 1 FROM billing_accounts b WHERE lower(b.email) = s.email AND b.status = ANY($2::text[]))
     ORDER BY s.confirmed_at`,
    [week, ACTIVE],
  );
  return sendAll(
    readers.map((reader) => () => {
      const picks = pickForReader(filings, reader.investors, 8, reader.tickers);
      const investors = new Set(filings.map((f) => f.investor.id)).size;
      return sendOnce({
        dedupeKey: `weekly:${week}:${reader.email}`,
        kind: "weekly",
        email: reader.email,
        marketing: true,
        content: {
          subject: filingHeadline(picks[0] ?? filings[0]!),
          title: "What they disclosed this week",
          paragraphs: [
            `${investors} of the investors we track disclosed ${filings.length} trade${filings.length === 1 ? "" : "s"} in the last 7 days.`,
          ],
          items: picks.map((f) => filingItem(f, link(`/investor/${f.investor.id}`, "weekly"))),
          cta: { label: "Get these the day they are filed", url: `${link("/", "weekly")}#pricing` },
        },
      });
    }),
  );
}

let alertLogReady: Promise<unknown> | null = null;
function ensureFollowAlertLog() {
  return (alertLogReady ??= db
    .queryApi(
      `CREATE TABLE IF NOT EXISTS follow_alert_log (
         user_id text NOT NULL, filing_key text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
         PRIMARY KEY (user_id, filing_key)
       )`,
    )
    .then(() => db.queryApi(`ALTER TABLE follow_alert_log ENABLE ROW LEVEL SECURITY`))
    .catch((err) => {
      alertLogReady = null;
      throw err;
    }));
}

/** Members hear about a followed investor or stock minutes after a filing is stored. Run every few minutes. */
export async function runFollowAlerts(now = new Date()): Promise<JobResult> {
  if (!lifecycleEmailsEnabled()) return { stopped: "lifecycle_emails_disabled" };
  await Promise.all([ensureSubscriberTables(), ensureAuthSchema(), ensureFollowAlertLog()]);
  const filings = (
    await listFilings({
      limit: 1_000,
      delayHours: 0,
      storedAfter: new Date(now.getTime() - 86_400_000),
      filedWithinDays: 5,
    })
  ).filter((f) => isNews(f, now.getTime()));
  if (!filings.length) return {};
  // One list for both kinds of follow. Investor ids are lower case and symbols upper case, so keys never clash.
  const byFollow = new Map<string, PublicFiling[]>();
  const file = (key: string, f: PublicFiling) => byFollow.set(key, [...(byFollow.get(key) ?? []), f]);
  for (const f of filings) {
    file(f.investor.id, f);
    if (isStockNews(f)) file(f.ticker, f);
  }

  const members = await db.queryApi<{ user_id: string; email: string; follows: { id: string; at: string }[] }>(
    `SELECT u.id::text AS user_id, u.email, jsonb_agg(jsonb_build_object('id', w.id, 'at', w.created_at)) AS follows
     FROM (SELECT user_id, investor_id AS id, created_at FROM investor_follows
           UNION ALL SELECT user_id, ticker, created_at FROM stock_follows) w
     JOIN app_users u ON u.id::text = w.user_id
     LEFT JOIN billing_accounts b ON b.user_id = w.user_id
     LEFT JOIN alert_preferences p ON p.user_id = w.user_id
     WHERE w.id = ANY($1::text[]) AND (u.billing_exempt OR b.status = ANY($2::text[]))
       AND coalesce(p.follow_alerts, true)
     GROUP BY u.id, u.email`,
    [[...byFollow.keys()], ACTIVE],
  );

  return sendAll(
    members.map((member) => async () => {
      const matches = member.follows.flatMap(({ id, at }) =>
        // Following starts alerts from that moment, not with yesterday's filings.
        (byFollow.get(id) ?? []).filter((f) => Date.parse(f.storedAt) > Date.parse(at)),
      );
      // Someone can follow both the investor and the stock.
      const due = [...new Map(matches.map((f) => [f.id, f])).values()];
      if (!due.length) return "duplicate";
      const claimed = await db.queryApi<{ filing_key: string }>(
        `INSERT INTO follow_alert_log (user_id, filing_key) SELECT $1, unnest($2::text[])
         ON CONFLICT DO NOTHING RETURNING filing_key`,
        [member.user_id, due.map((f) => f.id)],
      );
      const keys = new Set(claimed.map((c) => c.filing_key));
      const fresh = due.filter((f) => keys.has(f.id)).sort((a, b) => (b.amountLow ?? 0) - (a.amountLow ?? 0));
      if (!fresh.length) return "duplicate";
      const shown = fresh.slice(0, 8);
      const outcome = await sendOnce({
        dedupeKey: `follow:${member.user_id}:${createHash("sha256").update([...keys].sort().join()).digest("hex").slice(0, 32)}`,
        kind: "follow_alert",
        email: member.email,
        marketing: false,
        content: {
          subject: fresh.length === 1 ? filingHeadline(fresh[0]!) : `${filingHeadline(fresh[0]!)} and ${fresh.length - 1} more`,
          title: fresh.length === 1 ? "New filing on your list" : `${fresh.length} new filings on your list`,
          items: shown.map((f) => filingItem(f, `${frontendOrigin()}/explore/${f.investor.id}`)),
          ...(fresh.length > shown.length ? { paragraphs: [`Showing the ${shown.length} largest.`] } : {}),
          cta: { label: "Open Mercerline", url: `${frontendOrigin()}/explore` },
          note: `Change what you follow or turn these off in Settings: ${frontendOrigin()}/settings`,
        },
      });
      if (outcome !== "sent") {
        await db.queryApi(`DELETE FROM follow_alert_log WHERE user_id = $1 AND filing_key = ANY($2::text[])`, [
          member.user_id,
          [...keys],
        ]);
      }
      return outcome;
    }),
  );
}

const WIN_BACK_DAYS = [7, 30];

/** Two emails after someone leaves, showing what they missed. Only cancellations recorded from now on count. */
export async function runWinBack(): Promise<JobResult> {
  if (!lifecycleEmailsEnabled()) return { stopped: "lifecycle_emails_disabled" };
  await Promise.all([ensureSubscriberTables(), ensureBillingEvents()]);
  const jobs: (() => Promise<SendOutcome>)[] = [];
  for (const days of WIN_BACK_DAYS) {
    const people = await db.queryApi<{ user_id: string; email: string; membership_id: string; follows: string[]; tickers: string[] }>(
      `SELECT DISTINCT ON (e.user_id) e.user_id, lower(e.email) AS email, e.membership_id,
         ARRAY(SELECT w.investor_id FROM investor_follows w WHERE w.user_id = e.user_id) AS follows,
         ARRAY(SELECT w.ticker FROM stock_follows w WHERE w.user_id = e.user_id) AS tickers
       FROM billing_events e LEFT JOIN billing_accounts b ON b.user_id = e.user_id
       WHERE e.kind = 'canceled' AND e.email IS NOT NULL
         AND e.created_at BETWEEN now() - make_interval(days => $1::int + 3) AND now() - make_interval(days => $1::int)
         AND NOT (coalesce(b.status, 'none') = ANY($2::text[]))
       ORDER BY e.user_id, e.created_at DESC`,
      [days, ACTIVE],
    );
    if (!people.length) continue;
    const filings = await listFilings({ limit: 2_000, filedWithinDays: days });
    if (!filings.length) continue;
    for (const person of people) {
      jobs.push(() =>
        sendOnce({
          dedupeKey: `win_back_${days}:${person.membership_id}`,
          kind: "win_back",
          email: person.email,
          marketing: true,
          content: {
            subject: `${filings.length} trades disclosed since you left`,
            title: "What you missed",
            paragraphs: ["Here are the largest trades disclosed since your membership ended."],
            items: pickForReader(filings, person.follows, 5, person.tickers).map((f) => filingItem(f, link(`/investor/${f.investor.id}`, "win_back"))),
            cta: { label: "Restart my membership", url: `${link("/", "win_back")}#pricing` },
            note: "Left because something was missing? Reply and tell us.",
          },
        }),
      );
    }
  }
  return sendAll(jobs);
}
