/** One table a week: visit, email, checkout, trial, paid, and who is still paying after a month. */
import { db } from "../core/db.js";
import { sendResendEmail } from "../alerts/resend.js";
import { ACTIVE_SUBSCRIPTION_STATUSES } from "../billing/config.js";
import { renderEmail, type EmailContent } from "../email/layout.js";
import { ensureAuthSchema } from "../core/auth-users.js";
import { ensureBillingEvents } from "./billing-events.js";
import { ensureSubscriberTables } from "./subscribers.js";
import { weekKey } from "./pick.js";

export type FunnelWeek = {
  week: string;
  visitors: number;
  emails: number;
  confirmed: number;
  checkouts: number;
  trials: number;
  paid: number;
  failed: number;
  canceled: number;
};

export async function weeklyFunnel(weeks = 6, now = new Date()): Promise<FunnelWeek[]> {
  await Promise.all([ensureSubscriberTables(), ensureBillingEvents()]);
  // Finished weeks only, Monday to Sunday UTC.
  const end = weekKey(now);
  return db.queryApi<FunnelWeek>(
    `SELECT w.week::date::text AS week,
       (SELECT count(DISTINCT visitor_id)::int FROM analytics_sessions s WHERE s.started_at >= w.week AND s.started_at < w.week + interval '7 days') AS visitors,
       (SELECT count(*)::int FROM email_subscribers s WHERE s.created_at >= w.week AND s.created_at < w.week + interval '7 days') AS emails,
       (SELECT count(*)::int FROM email_subscribers s WHERE s.confirmed_at >= w.week AND s.confirmed_at < w.week + interval '7 days') AS confirmed,
       (SELECT count(DISTINCT coalesce(visitor_id, id::text))::int FROM analytics_events a WHERE a.event = 'checkout_opened' AND a.created_at >= w.week AND a.created_at < w.week + interval '7 days') AS checkouts,
       (SELECT count(*)::int FROM billing_events b WHERE b.kind = 'trial_started' AND b.created_at >= w.week AND b.created_at < w.week + interval '7 days') AS trials,
       (SELECT count(*)::int FROM billing_events b WHERE b.kind = 'paid' AND b.created_at >= w.week AND b.created_at < w.week + interval '7 days') AS paid,
       (SELECT count(*)::int FROM billing_events b WHERE b.kind = 'payment_failed' AND b.created_at >= w.week AND b.created_at < w.week + interval '7 days') AS failed,
       (SELECT count(*)::int FROM billing_events b WHERE b.kind = 'canceled' AND b.created_at >= w.week AND b.created_at < w.week + interval '7 days') AS canceled
     FROM generate_series(($1::date - ($2::int * 7))::timestamp AT TIME ZONE 'UTC', ($1::date - 7)::timestamp AT TIME ZONE 'UTC', interval '7 days') AS w(week)
     ORDER BY w.week DESC`,
    [end, weeks],
    15_000,
  );
}

/** Of the people who first paid 35 to 95 days ago, how many still have access. */
export async function monthOneRetention(): Promise<{ started: number; kept: number }> {
  await ensureBillingEvents();
  const row = await db.oneApi<{ started: number; kept: number }>(
    `SELECT count(*)::int AS started, count(*) FILTER (WHERE b.status = ANY($1::text[]))::int AS kept
     FROM (SELECT user_id, min(created_at) AS first_paid FROM billing_events WHERE kind = 'paid' GROUP BY user_id) p
     LEFT JOIN billing_accounts b ON b.user_id = p.user_id
     WHERE p.first_paid BETWEEN now() - interval '95 days' AND now() - interval '35 days'`,
    [[...ACTIVE_SUBSCRIPTION_STATUSES]],
  );
  return row ?? { started: 0, kept: 0 };
}

export type ChannelRow = { channel: string; visitors: number; emails: number; paid: number };

/** The site that sent someone, or the tag on the link when the app they came from hides itself. */
const CHANNEL = `CASE
  WHEN h ~ '(chatgpt\\.com|openai\\.com)' THEN 'ChatGPT'
  WHEN h ~ 'perplexity' THEN 'Perplexity'
  WHEN h ~ 'claude\\.ai' THEN 'Claude'
  WHEN h ~ 'gemini\\.google' THEN 'Gemini'
  WHEN h ~ 'copilot' THEN 'Copilot'
  WHEN h ~ '(grok|meta\\.ai|mistral|deepseek)' THEN 'Other AI'
  WHEN h ~ '(^|[ .])google\\.' THEN 'Google'
  WHEN h ~ '(bing\\.|duckduckgo|brave|yahoo|ecosia|yandex)' THEN 'Other search'
  WHEN h ~ 'reddit' THEN 'Reddit'
  WHEN r = 'twt' OR h ~ '(^|[ .])(t\\.co|x\\.com|twitter\\.com)' THEN 'X'
  WHEN r = 'yt' OR h ~ 'youtu' THEN 'YouTube'
  WHEN r = 'ig' OR h ~ 'instagram' THEN 'Instagram'
  WHEN r = 'email' OR h ~ 'mercerline ' THEN 'Our email'
  WHEN r IS NOT NULL AND r <> 'direct' THEN 'Link: ' || r
  WHEN h ~ '[a-z]' THEN 'Other sites'
  ELSE 'Direct or unknown' END`;

/** Everyone whose first visit was in the last four finished weeks, by where that first visit came from. */
export async function channelFunnel(now = new Date()): Promise<ChannelRow[]> {
  await Promise.all([ensureSubscriberTables(), ensureBillingEvents()]);
  return db.queryApi<ChannelRow>(
    `WITH firsts AS (
       SELECT DISTINCT ON (visitor_id) visitor_id, started_at, ref AS r,
         lower(concat_ws(' ', nullif(referrer_host, 'mercerline.com'), utm_source)) || ' ' AS h
       FROM analytics_sessions ORDER BY visitor_id, started_at
     ), people AS (
       SELECT f.*, ${CHANNEL} AS channel,
         EXISTS (SELECT 1 FROM email_subscribers e WHERE e.visitor_id = f.visitor_id) AS gave_email,
         EXISTS (SELECT 1 FROM analytics_sessions s JOIN billing_events b ON b.user_id = s.user_id AND b.kind = 'paid'
                 WHERE s.visitor_id = f.visitor_id) AS paid
       FROM firsts f WHERE f.started_at >= $1::date - 28 AND f.started_at < $1::date
     )
     SELECT channel, count(*)::int AS visitors, count(*) FILTER (WHERE gave_email)::int AS emails, count(*) FILTER (WHERE paid)::int AS paid
     FROM people GROUP BY channel ORDER BY paid DESC, emails DESC, visitors DESC LIMIT 12`,
    [weekKey(now)],
    20_000,
  );
}

const HEARD: Record<string, string> = {
  ai: "ChatGPT or another AI",
  search: "Google or another search",
  x: "X",
  reddit: "Reddit",
  youtube: "YouTube",
  social: "Instagram or TikTok",
  friend: "a friend",
  other: "somewhere else",
};

/** What new members said when asked. Catches people who saw us in an AI answer and typed the name later. */
export async function heardFrom(): Promise<{ answer: string; people: number }[]> {
  await ensureAuthSchema();
  return db.queryApi(
    `SELECT heard_from AS answer, count(*)::int AS people FROM app_users
     WHERE heard_from IS NOT NULL AND created_at >= now() - interval '28 days' GROUP BY 1 ORDER BY 2 DESC`,
  );
}

const percent = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "no data yet");

export function funnelEmail(
  weeks: FunnelWeek[],
  retention: { started: number; kept: number },
  channels: ChannelRow[] = [],
  heard: { answer: string; people: number }[] = [],
): EmailContent {
  const last = weeks[0]!;
  const steps: [string, number, number][] = [
    ["Visitors who gave an email", last.emails, last.visitors],
    ["Emails confirmed", last.confirmed, last.emails],
    ["Visitors who opened checkout", last.checkouts, last.visitors],
    ["Checkouts that became a trial or payment", last.trials + last.paid, last.checkouts],
  ];
  return {
    subject: `Weekly funnel: ${last.visitors} visitors, ${last.emails} emails, ${last.paid} new paying`,
    title: `Week of ${last.week}`,
    items: [
      ...steps.map(([title, part, whole]) => ({ title: `${title}: ${percent(part, whole)}`, detail: `${part} of ${whole}` })),
      {
        title: `Still paying after month one: ${percent(retention.kept, retention.started)}`,
        detail: `${retention.kept} of ${retention.started} who first paid 35 to 95 days ago`,
      },
      ...channels.map((c) => ({
        title: `From ${c.channel}: ${c.paid} paid`,
        detail: `${c.visitors} new visitors and ${c.emails} emails in four weeks`,
      })),
      ...(heard.length
        ? [
            {
              title: "New members say they heard about us from",
              detail: heard.map((h) => `${HEARD[h.answer] ?? h.answer} (${h.people})`).join(", "),
            },
          ]
        : []),
    ],
    table: {
      head: ["Week", "Visits", "Emails", "Checkout", "Trial", "Paid", "Failed", "Left"],
      rows: weeks.map((w) =>
        [w.week.slice(5), w.visitors, w.emails, w.checkouts, w.trials, w.paid, w.failed, w.canceled].map(String),
      ),
    },
    note: "Trials, payments and cancellations are counted from the day this version went live.",
  };
}

export async function sendWeeklyFunnel(to: string): Promise<{ ok: boolean; error?: string }> {
  const content = funnelEmail(await weeklyFunnel(), await monthOneRetention(), await channelFunnel(), await heardFrom());
  const result = await sendResendEmail({ sender: "report", to, subject: content.subject, ...renderEmail(content) });
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}
