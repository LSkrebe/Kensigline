/** Emails the owner once a day: yesterday, the last 7 days and the last 30, with a graph. */
import { sendResendEmail } from "../alerts/resend.js";
import { getWhop, whopCompanyId, whopConfigured } from "../billing/config.js";
import { db } from "../core/db.js";
import { ownerFunnel } from "../lifecycle/weekly-funnel.js";
import { stoppedSources } from "../shared/source-health.js";
import { buildDays, GRAPH_ID, reportEmail, toPayment, type Payment, type WhopPaymentLike } from "./report-email.js";
import { reportGraph } from "./report-graph.js";
import { claimAttributionReportSend, dailyVisitors, markAttributionReportSent, releaseAttributionReportClaim } from "./store.js";
import { addCalendarDays, previousVilniusDayWindow, utcInstantForZonedWallTime } from "./tz.js";

const DAYS = 30;
/** A payment can go through weeks after Whop created it, when a card is retried. */
const RETRY_DAYS = 35;

export function attributionReportRecipient(): string {
  return String(process.env.ATTRIBUTION_REPORT_TO ?? "lukas.skrebe@gmail.com").trim() || "lukas.skrebe@gmail.com";
}

export function attributionReportEnabled(): boolean {
  return String(process.env.ATTRIBUTION_REPORT_ENABLED ?? "1").trim() !== "0";
}

/** Null when Whop cannot be read: the email then says so, because a 0 would be a lie. */
async function paymentsSince(start: Date): Promise<Payment[] | null> {
  const companyId = whopCompanyId();
  if (!whopConfigured() || !companyId) return null;
  try {
    const found: Payment[] = [];
    const page = await getWhop().payments.list({
      company_id: companyId,
      first: 100,
      created_after: new Date(start.getTime() - RETRY_DAYS * 86_400_000).toISOString(),
    });
    for await (const item of page) {
      const payment = toPayment(item as WhopPaymentLike);
      if (payment) found.push(payment);
    }
    return found;
  } catch (err) {
    console.error("[attribution-report] Whop payments could not be read", err instanceof Error ? err.message : err);
    return null;
  }
}

export type AttributionDailyReportResult =
  | { ok: true; day: string; id: string; visited: number; paid: number | null }
  | { ok: false; reason: string };

export async function runAttributionDailyReport(opts?: {
  to?: string;
  now?: Date;
  force?: boolean;
}): Promise<AttributionDailyReportResult> {
  if (!attributionReportEnabled() && !opts?.to) return { ok: false, reason: "disabled" };
  const to = String(opts?.to ?? attributionReportRecipient()).trim();
  if (!to) return { ok: false, reason: "no_recipient" };

  const { end, label, timeZone } = previousVilniusDayWindow(opts?.now);
  const labels = Array.from({ length: DAYS }, (_, i) => addCalendarDays(label, i - DAYS + 1));
  const start = utcInstantForZonedWallTime(labels[0]!, 0, 0, 0, timeZone);

  const dayKey = `vilnius:${label}`;
  if (!(await claimAttributionReportSend(dayKey, Boolean(opts?.force)))) return { ok: false, reason: "already_sent" };

  try {
    const [visited, payments, trials, funnel, stopped] = await Promise.all([
      dailyVisitors(start, end, timeZone),
      paymentsSince(start),
      db.queryApi<{ n: number }>(`SELECT count(*)::int AS n FROM billing_accounts WHERE status = 'trialing'`, [], 8_000),
      // Yesterday's numbers must arrive even when the weekly ones cannot be read.
      ownerFunnel(end, timeZone).catch((err) => {
        console.error("[attribution-report] weekly numbers could not be read", err instanceof Error ? err.message : err);
        return null;
      }),
      stoppedSources(opts?.now).catch((err) => {
        console.error("[attribution-report] filing sources could not be checked", err instanceof Error ? err.message : err);
        return [];
      }),
    ]);
    const days = buildDays(labels, visited, payments ?? [], timeZone);
    const paymentsKnown = payments !== null;
    // The numbers matter more than the picture, so a drawing problem must not stop the email.
    const graph = await reportGraph(days, paymentsKnown).catch((err) => {
      console.error("[attribution-report] graph could not be drawn", err);
      return null;
    });
    const email = reportEmail({ days, paymentsKnown, onTrial: trials[0]?.n ?? 0, funnel, stopped, hasGraph: graph !== null });
    const attachments = graph ? [{ filename: "graph.png", content: graph.toString("base64"), content_id: GRAPH_ID }] : [];
    const sent = await sendResendEmail({ sender: "report", to, ...email, attachments });
    if (!sent.ok) {
      await releaseAttributionReportClaim(dayKey);
      return { ok: false, reason: sent.error };
    }
    await markAttributionReportSent(dayKey, sent.id);
    return { ok: true, day: label, id: sent.id, visited: days.at(-1)!.visited, paid: payments ? days.at(-1)!.paid : null };
  } catch (err) {
    await releaseAttributionReportClaim(dayKey).catch(() => {});
    throw err;
  }
}
