/** The owner's daily email: how many came, how many paid, how much money. Pure, so it can be tested without a server. */
import { formatYmdInTimeZone } from "./tz.js";

export type Payment = { paidAt: Date; payer: string; netUsd: number };
export type DayRow = { day: string; came: number; paid: number; netUsd: number };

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

export function buildDays(labels: string[], came: Map<string, number>, payments: Payment[], timeZone: string): DayRow[] {
  return labels.map((day) => {
    const mine = payments.filter((p) => formatYmdInTimeZone(p.paidAt, timeZone) === day);
    return {
      day,
      came: came.get(day) ?? 0,
      paid: new Set(mine.map((p) => p.payer)).size,
      netUsd: mine.reduce((sum, p) => sum + p.netUsd, 0),
    };
  });
}

const C = { ink: "#12211a", muted: "#43564a", rule: "#b9cabb", came: "#0b6440", paid: "#b87a00", page: "#edf3ec", sheet: "#f8fbf7" };
const FONT = "Archivo,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const CHART_PX = 110;

export function usd(n: number): string {
  const cents = n < 1000 && Math.round(n * 100) % 100 !== 0;
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
}

function dayName(ymd: string, opts: Intl.DateTimeFormatOptions): string {
  return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
}
const shortDay = (ymd: string) => dayName(ymd, { day: "numeric", month: "short" });

/**
 * Bars made of table cells. Mail apps strip SVG and often hide pictures until asked, but they all draw this.
 * Yesterday carries its number, and so does the busiest day unless the two would touch.
 */
function bars(rows: DayRow[], key: "came" | "paid", color: string): string {
  const max = Math.max(...rows.map((r) => r[key]));
  const peak = rows.findIndex((r) => r[key] === max);
  const cells = rows
    .map((r, i) => {
      const n = r[key];
      const height = n ? Math.max(3, Math.round((n / max) * CHART_PX)) : 0;
      const label = n && (i === rows.length - 1 || (i === peak && i < rows.length - 4)) ? n : "&nbsp;";
      const bar = height
        ? `<div style="height:${height}px;line-height:${height}px;font-size:1px;background:${color};border-radius:2px 2px 0 0">&nbsp;</div>`
        : "";
      return `<td valign="bottom" title="${shortDay(r.day)}: ${n}" style="padding:0 1px;vertical-align:bottom;height:${CHART_PX + 18}px;border-bottom:1px solid ${C.rule}"><div style="font-size:12px;line-height:18px;font-weight:700;text-align:center;white-space:nowrap;color:${C.ink}">${label}</div>${bar}</td>`;
    })
    .join("");
  const middle = rows[Math.floor(rows.length / 2)]!.day;
  const date = (ymd: string, align: string) =>
    `<td align="${align}" style="padding-top:6px;font-size:13px;color:${C.muted}">${shortDay(ymd)}</td>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse"><tr>${cells}</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse"><tr>${date(rows[0]!.day, "left")}${date(middle, "center")}${date(rows.at(-1)!.day, "right")}</tr></table>`;
}

export function reportEmail(input: { days: DayRow[]; paymentsKnown: boolean; onTrial: number }): {
  subject: string;
  html: string;
  text: string;
} {
  const { days, paymentsKnown, onTrial } = input;
  const last = days.at(-1)!;
  const sum = days.reduce((t, d) => ({ came: t.came + d.came, paid: t.paid + d.paid, netUsd: t.netUsd + d.netUsd }), { came: 0, paid: 0, netUsd: 0 });
  const paid = (n: number) => (paymentsKnown ? String(n) : "?");
  const money = (n: number) => (paymentsKnown ? usd(n) : "?");
  const share = sum.came ? `${((100 * sum.paid) / sum.came).toFixed(1).replace(/\.0$/, "")}%` : "0%";
  const notes = [
    ...(paymentsKnown ? [] : ["Whop did not answer this morning, so payments and money are missing from this email."]),
    ...(onTrial > 0 ? [`${onTrial} ${onTrial === 1 ? "person is" : "people are"} on a free trial now. They pay when it ends, unless they cancel.`] : []),
  ];

  const subject = `${shortDay(last.day)}: ${last.came} came, ${paid(last.paid)} paid, ${money(last.netUsd)}`;
  const row = (title: string, came: number, n: number, net: number, size: number) => {
    const cell = (value: string, label: string, width: number) =>
      `<td width="${width}%" valign="top" style="padding:0 8px 0 0"><div style="font-size:${size}px;line-height:1.1;font-weight:700;letter-spacing:-0.02em;color:${C.ink}">${value}</div><div style="padding-top:4px;font-size:15px;color:${C.muted}">${label}</div></td>`;
    return `<div style="padding-bottom:10px;font-size:15px;font-weight:700;color:${C.ink}">${title}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;table-layout:fixed;border-collapse:collapse"><tr>${cell(came.toLocaleString("en-US"), "came", 31)}${cell(paid(n), "paid", 23)}${cell(money(net), "for you", 46)}</tr></table>`;
  };
  const chart = (title: string, body: string) =>
    `<div style="padding:28px 0 0;font-size:15px;font-weight:700;color:${C.ink}">${title}</div>${body}`;
  const none = (text: string) => `<div style="padding-top:8px;font-size:15px;color:${C.muted}">${text}</div>`;

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${C.page}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:${C.sheet};border:1px solid ${C.rule};border-radius:6px"><tr><td style="padding:28px 24px;text-align:left;font-family:${FONT}">
${row(dayName(last.day, { weekday: "long", day: "numeric", month: "long" }), last.came, last.paid, last.netUsd, 36)}
<div style="height:24px;line-height:24px">&nbsp;</div>
${row(`Last ${days.length} days`, sum.came, sum.paid, sum.netUsd, 26)}
${notes.map((n) => `<div style="padding-top:18px;font-size:15px;line-height:1.45;color:${C.ink}">${n}</div>`).join("")}
${chart("People who came, each day", sum.came ? bars(days, "came", C.came) : none("Nobody yet."))}
${chart("People who paid, each day", !paymentsKnown ? none("Not available today.") : sum.paid ? bars(days, "paid", C.paid) : none("Nobody yet. The graph starts with the first payment."))}
<div style="padding-top:28px;font-size:13px;line-height:1.5;color:${C.muted}">${paymentsKnown ? `${share} of the people who came in these ${days.length} days paid. ` : ""}“Came” leaves out robots and anyone who left within 2 seconds. “For you” is after Whop’s fees and refunds. Days are in Lithuanian time.</div>
</td></tr></table>
</td></tr></table>
</body></html>`;

  const text = [
    `${dayName(last.day, { weekday: "long", day: "numeric", month: "long" })}: ${last.came} came, ${paid(last.paid)} paid, ${money(last.netUsd)} for you`,
    `Last ${days.length} days: ${sum.came} came, ${paid(sum.paid)} paid, ${money(sum.netUsd)} for you`,
    ...notes,
    "",
    "Day: came / paid / for you",
    ...days.map((d) => `${shortDay(d.day)}: ${d.came} / ${paid(d.paid)} / ${money(d.netUsd)}`),
  ].join("\n");
  return { subject, html, text };
}
