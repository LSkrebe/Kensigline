/** What the owner's daily email says about each seven days: visit, email, checkout, trial, paid, and who stays. */
import { db } from "../core/db.js";
import type { ChannelRow, Funnel, FunnelWeek } from "../attribution/report-email.js";
import { ACTIVE_SUBSCRIPTION_STATUSES } from "../billing/config.js";
import { ensureAuthSchema } from "../core/auth-users.js";
import { ensureBillingEvents } from "./billing-events.js";
import { ensureSubscriberTables } from "./subscribers.js";

/** Robots and people who left at once are not visitors. The daily count uses the same rule. */
const REAL_VISIT = "(s.active_ms >= 2000 OR s.max_scroll_pct > 0)";

/** Seven days at a time, newest first, ending at `end`. The two hours keep the date right when the clocks change. */
export async function weeklyFunnel(weeks: number, end: Date, timeZone: string): Promise<FunnelWeek[]> {
  await Promise.all([ensureSubscriberTables(), ensureBillingEvents()]);
  return db.queryApi<FunnelWeek>(
    `SELECT ((w.week + interval '2 hours') AT TIME ZONE $3)::date::text AS week,
       (SELECT count(DISTINCT visitor_id)::int FROM analytics_sessions s WHERE s.started_at >= w.week AND s.started_at < w.week + interval '7 days' AND ${REAL_VISIT}) AS visitors,
       (SELECT count(*)::int FROM email_subscribers s WHERE s.created_at >= w.week AND s.created_at < w.week + interval '7 days') AS emails,
       (SELECT count(*)::int FROM email_subscribers s WHERE s.confirmed_at >= w.week AND s.confirmed_at < w.week + interval '7 days') AS confirmed,
       (SELECT count(DISTINCT coalesce(visitor_id, id::text))::int FROM analytics_events a WHERE a.event = 'checkout_opened' AND a.created_at >= w.week AND a.created_at < w.week + interval '7 days') AS checkouts,
       (SELECT count(*)::int FROM billing_events b WHERE b.kind = 'trial_started' AND b.created_at >= w.week AND b.created_at < w.week + interval '7 days') AS trials,
       (SELECT count(*)::int FROM billing_events b WHERE b.kind = 'paid' AND b.created_at >= w.week AND b.created_at < w.week + interval '7 days') AS paid,
       (SELECT count(*)::int FROM billing_events b WHERE b.kind = 'payment_failed' AND b.created_at >= w.week AND b.created_at < w.week + interval '7 days') AS failed,
       (SELECT count(*)::int FROM billing_events b WHERE b.kind = 'canceled' AND b.created_at >= w.week AND b.created_at < w.week + interval '7 days') AS canceled
     FROM (SELECT $1::timestamptz - make_interval(days => 7 * n) AS week FROM generate_series(1, $2::int) AS n) w
     ORDER BY w.week DESC`,
    [end.toISOString(), weeks, timeZone],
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

/** Everyone whose first visit was in the four weeks before `end`, by where that first visit came from. */
export async function channelFunnel(end: Date): Promise<ChannelRow[]> {
  await Promise.all([ensureSubscriberTables(), ensureBillingEvents()]);
  return db.queryApi<ChannelRow>(
    `WITH firsts AS (
       SELECT DISTINCT ON (visitor_id) visitor_id, started_at, ref AS r,
         lower(concat_ws(' ', nullif(referrer_host, 'mercerline.com'), utm_source)) || ' ' AS h
       FROM analytics_sessions s WHERE ${REAL_VISIT} ORDER BY visitor_id, started_at
     ), people AS (
       SELECT f.*, ${CHANNEL} AS channel,
         EXISTS (SELECT 1 FROM email_subscribers e WHERE e.visitor_id = f.visitor_id) AS gave_email,
         EXISTS (SELECT 1 FROM analytics_sessions s JOIN billing_events b ON b.user_id = s.user_id AND b.kind = 'paid'
                 WHERE s.visitor_id = f.visitor_id) AS paid
       FROM firsts f WHERE f.started_at >= $1::timestamptz - interval '28 days' AND f.started_at < $1::timestamptz
     )
     SELECT channel, count(*)::int AS visitors, count(*) FILTER (WHERE gave_email)::int AS emails, count(*) FILTER (WHERE paid)::int AS paid
     FROM people GROUP BY channel ORDER BY paid DESC, emails DESC, visitors DESC LIMIT 12`,
    [end.toISOString()],
    20_000,
  );
}

/** What new members said when asked. Catches people who saw us in an AI answer and typed the name later. */
export async function heardFrom(): Promise<{ answer: string; people: number }[]> {
  await ensureAuthSchema();
  return db.queryApi(
    `SELECT heard_from AS answer, count(*)::int AS people FROM app_users
     WHERE heard_from IS NOT NULL AND created_at >= now() - interval '28 days' GROUP BY 1 ORDER BY 2 DESC`,
  );
}

export async function ownerFunnel(end: Date, timeZone: string): Promise<Funnel> {
  const [weeks, retention, channels, heard] = await Promise.all([weeklyFunnel(6, end, timeZone), monthOneRetention(), channelFunnel(end), heardFrom()]);
  return { weeks, retention, channels, heard };
}
