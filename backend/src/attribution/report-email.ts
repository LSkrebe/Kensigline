/** The owner's daily email: how many visited, how many paid, how much money. Pure, so it can be tested without a server. */
import { formatYmdInTimeZone } from "./tz.js";

export type Payment = { paidAt: Date; payer: string; netUsd: number };
export type DayRow = { day: string; visited: number; paid: number; netUsd: number };

/** The parts of a Whop payment this report needs. */
export type WhopPaymentLike = {
  id: string;
  status?: string | null;
  paid_at?: string | number | null;
  total?: number | null;
  usd_total?: number | null;
  amount_after_fees?: number | null;
  refunded_amount?: number | null;
  user?: { id?: string | null } | null;
};

function parseTime(value: string | number | null | undefined): Date | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  const date = Number.isFinite(n) ? new Date(n < 1e12 ? n * 1000 : n) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Money that arrived, after Whop's fees and any refund. Null for anything that was not a real payment. */
export function toPayment(p: WhopPaymentLike): Payment | null {
  const paidAt = parseTime(p.paid_at);
  const total = Number(p.total ?? p.usd_total ?? 0);
  if (!paidAt || p.status !== "paid" || !(total > 0)) return null;
  const refunded = Number(p.refunded_amount ?? 0);
  if (refunded >= total) return null;
  const inUsd = p.usd_total != null ? Number(p.usd_total) / total : 1;
  const net = (Number(p.amount_after_fees ?? total) - refunded) * inUsd;
  return { paidAt, payer: p.user?.id || p.id, netUsd: Math.max(0, net) };
}

export function buildDays(labels: string[], visited: Map<string, number>, payments: Payment[], timeZone: string): DayRow[] {
  return labels.map((day) => {
    const mine = payments.filter((p) => formatYmdInTimeZone(p.paidAt, timeZone) === day);
    return {
      day,
      visited: visited.get(day) ?? 0,
      paid: new Set(mine.map((p) => p.payer)).size,
      netUsd: mine.reduce((sum, p) => sum + p.netUsd, 0),
    };
  });
}

export const REPORT_COLORS = { ink: "#12211a", muted: "#43564a", rule: "#b9cabb", grid: "#dfeade", visited: "#0b7a4e", paid: "#c77700", page: "#edf3ec", sheet: "#f8fbf7" };
const C = REPORT_COLORS;
const FONT = "Archivo,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
/** The graph travels inside the email, so mail apps show it without asking. */
export const GRAPH_ID = "mercerline-graph";

export function usd(n: number): string {
  const cents = n < 1000 && Math.round(n * 100) % 100 !== 0;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
}

function dayName(ymd: string, opts: Intl.DateTimeFormatOptions): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
}
export const shortDay = (ymd: string) => dayName(ymd, { day: "numeric", month: "short" });

export function reportEmail(input: { days: DayRow[]; paymentsKnown: boolean; onTrial: number; hasGraph: boolean }): {
  subject: string;
  html: string;
  text: string;
} {
  const { days, paymentsKnown, onTrial, hasGraph } = input;
  const last = days.at(-1)!;
  const sum = days.reduce((t, d) => ({ visited: t.visited + d.visited, paid: t.paid + d.paid, netUsd: t.netUsd + d.netUsd }), { visited: 0, paid: 0, netUsd: 0 });
  const paid = (n: number) => (paymentsKnown ? String(n) : "?");
  const money = (n: number) => (paymentsKnown ? usd(n) : "?");
  const share = sum.visited ? `${((100 * sum.paid) / sum.visited).toFixed(1).replace(/\.0$/, "")}%` : "0%";
  const notes = [
    ...(paymentsKnown ? [] : ["Whop did not answer this morning, so payments and money are missing from this email."]),
    ...(onTrial > 0 ? [`${onTrial} ${onTrial === 1 ? "person is" : "people are"} on a free trial now. They pay when it ends, unless they cancel.`] : []),
  ];

  const subject = `${shortDay(last.day)}: ${last.visited} visited, ${paid(last.paid)} paid, ${money(last.netUsd)}`;
  const row = (title: string, visited: number, n: number, net: number, size: number) => {
    const cell = (value: string, label: string, width: number) =>
      `<td width="${width}%" valign="top" style="padding:0 8px 0 0"><div style="font-size:${size}px;line-height:1.1;font-weight:700;letter-spacing:-0.02em;color:${C.ink}">${value}</div><div style="padding-top:4px;font-size:15px;color:${C.muted}">${label}</div></td>`;
    return `<div style="padding-bottom:10px;font-size:15px;font-weight:700;color:${C.ink}">${title}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse"><tr>${cell(visited.toLocaleString("en-US"), "visited", 31)}${cell(paid(n), "paid", 23)}${cell(money(net), "for you", 46)}</tr></table>`;
  };
  const key = (color: string, label: string) =>
    `<span style="display:inline-block;padding-right:18px;white-space:nowrap"><span style="color:${color};font-size:18px;line-height:1">&#9679;</span> ${label}</span>`;
  const range = `${shortDay(days[0]!.day)} to ${shortDay(last.day)}`;
  const graph = hasGraph
    ? `<div style="padding:28px 0 10px;font-size:15px;font-weight:700;color:${C.ink}">Each day${"&nbsp;".repeat(4)}${key(C.visited, "Visited")}${paymentsKnown ? key(C.paid, "Paid") : ""}</div>
<img src="cid:${GRAPH_ID}" width="510" alt="Line graph, ${range}: ${sum.visited} visited, ${paid(sum.paid)} paid" style="display:block;width:100%;max-width:510px;height:auto;border:0">`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${C.page}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:${C.sheet};border:1px solid ${C.rule};border-radius:6px"><tr><td style="padding:28px 24px;text-align:left;font-family:${FONT}">
${row(dayName(last.day, { weekday: "long", day: "numeric", month: "long" }), last.visited, last.paid, last.netUsd, 36)}
<div style="height:24px;line-height:24px">&nbsp;</div>
${row(`Last ${days.length} days`, sum.visited, sum.paid, sum.netUsd, 26)}
${notes.map((n) => `<div style="padding-top:18px;font-size:15px;line-height:1.45;color:${C.ink}">${n}</div>`).join("")}
${graph}
<div style="padding-top:28px;font-size:13px;line-height:1.5;color:${C.muted}">${paymentsKnown ? `${share} of the people who visited in these ${days.length} days paid. ` : ""}“Visited” leaves out robots and anyone who left within 2 seconds. “For you” is after Whop’s fees and refunds. Days are in Lithuanian time.</div>
</td></tr></table>
</td></tr></table>
</body></html>`;

  const text = [
    `${dayName(last.day, { weekday: "long", day: "numeric", month: "long" })}: ${last.visited} visited, ${paid(last.paid)} paid, ${money(last.netUsd)} for you`,
    `Last ${days.length} days: ${sum.visited} visited, ${paid(sum.paid)} paid, ${money(sum.netUsd)} for you`,
    ...notes,
    "",
    "Day: visited / paid / for you",
    ...days.map((d) => `${shortDay(d.day)}: ${d.visited} / ${paid(d.paid)} / ${money(d.netUsd)}`),
  ].join("\n");
  return { subject, html, text };
}
