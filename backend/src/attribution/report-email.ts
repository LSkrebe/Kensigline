/** The owner's daily email: yesterday, the last seven days and the last thirty. Pure, so it can be tested without a server. */
import { EMAIL_COLORS, emailHeading, emailItems, emailPage, emailTable, type EmailItem } from "../email/layout.js";
import { formatYmdInTimeZone } from "./tz.js";

export type Payment = { paidAt: Date; payer: string; netUsd: number };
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
export type ChannelRow = { channel: string; visitors: number; emails: number; paid: number };
export type Funnel = {
  weeks: FunnelWeek[];
  retention: { started: number; kept: number };
  channels: ChannelRow[];
  heard: { answer: string; people: number }[];
};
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

export const REPORT_COLORS = { ink: EMAIL_COLORS.ink, muted: EMAIL_COLORS.muted, rule: "#c9c9ce", grid: EMAIL_COLORS.rule, visited: EMAIL_COLORS.ink, paid: EMAIL_COLORS.up, sheet: EMAIL_COLORS.bg };
const C = REPORT_COLORS;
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
const percent = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "no data yet");
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** How far the last seven days' visitors got, then where people came from. */
export function funnelItems({ weeks, retention, channels, heard }: Funnel): EmailItem[] {
  const last = weeks[0]!;
  const steps: [string, number, number][] = [
    ["Visitors who gave an email", last.emails, last.visitors],
    ["Emails confirmed", last.confirmed, last.emails],
    ["Visitors who opened checkout", last.checkouts, last.visitors],
    ["Checkouts that became a trial or payment", last.trials + last.paid, last.checkouts],
  ];
  return [
    ...steps.map(([title, part, whole]) => ({ title: `${title}: ${percent(part, whole)}`, detail: `${part} of ${whole}` })),
    { title: `Still paying after month one: ${percent(retention.kept, retention.started)}`, detail: `${retention.kept} of ${retention.started} who first paid 35 to 95 days ago` },
    ...channels.map((c) => ({ title: `${c.channel.startsWith("Direct") ? c.channel : `From ${c.channel}`}: ${c.paid} paid`, detail: `${count(c.visitors, "new visitor")} and ${count(c.emails, "email")} in four weeks` })),
    ...(heard.length ? [{ title: "New members say they heard about us from", detail: heard.map((h) => `${HEARD[h.answer] ?? h.answer} (${h.people})`).join(", ") }] : []),
  ];
}

const funnelTable = (weeks: FunnelWeek[]) => ({
  head: ["From", "Visits", "Emails", "Checkout", "Trial", "Paid", "Failed", "Left"],
  rows: weeks.map((w) => [shortDay(w.week), ...[w.visitors, w.emails, w.checkouts, w.trials, w.paid, w.failed, w.canceled].map(String)]),
});

export function reportEmail(input: { days: DayRow[]; paymentsKnown: boolean; onTrial: number; funnel: Funnel | null; hasGraph: boolean; stopped?: { title: string; since: Date }[] }): {
  subject: string;
  html: string;
  text: string;
} {
  const { days, paymentsKnown, onTrial, funnel, hasGraph, stopped = [] } = input;
  const last = days.at(-1)!;
  const before = days.at(-2);
  const sum = days.reduce((t, d) => ({ visited: t.visited + d.visited, paid: t.paid + d.paid, netUsd: t.netUsd + d.netUsd }), { visited: 0, paid: 0, netUsd: 0 });
  const paid = (n: number) => (paymentsKnown ? String(n) : "?");
  const money = (n: number) => (paymentsKnown ? usd(n) : "?");

  const subject = `${shortDay(last.day)}: ${last.visited} visited, ${paid(last.paid)} paid, ${money(last.netUsd)}`;
  const today: EmailItem[] = [
    { title: `Visited: ${last.visited.toLocaleString("en-US")}`, ...(before ? { detail: `${before.visited.toLocaleString("en-US")} the day before` } : {}) },
    { title: `Paid: ${paid(last.paid)}`, detail: paymentsKnown ? `${money(last.netUsd)} for you` : "Whop did not answer this morning, so payments and money are missing from this email." },
    ...(onTrial > 0 ? [{ title: `On a free trial now: ${onTrial}`, detail: "They pay when it ends, unless they cancel." }] : []),
    ...stopped.map((s) => ({ title: s.title, detail: `Last worked on ${shortDay(s.since.toISOString().slice(0, 10))}. It needs a look.` })),
  ];
  const week = funnel ? funnelItems(funnel) : [{ title: "The weekly numbers could not be read this morning." }];
  const month: EmailItem[] = [{ title: `${sum.visited.toLocaleString("en-US")} visited, ${paid(sum.paid)} paid`, detail: `${money(sum.netUsd)} for you` }];

  const gap = `<div style="height:26px;line-height:26px">&nbsp;</div>`;
  const key = (color: string, label: string) =>
    `<span style="display:inline-block;padding-right:18px;white-space:nowrap"><span style="color:${color};font-size:18px;line-height:1">&#9679;</span> ${label}</span>`;
  const range = `${shortDay(days[0]!.day)} to ${shortDay(last.day)}`;
  const graph = hasGraph
    ? `<div style="padding:10px 0;font-size:13px;color:${C.muted}">${key(C.visited, "Visited")}${paymentsKnown ? key(C.paid, "Paid") : ""}</div>
<img src="cid:${GRAPH_ID}" width="540" alt="Line graph, ${range}: ${sum.visited} visited, ${paid(sum.paid)} paid" style="display:block;width:100%;max-width:540px;height:auto;border:0">`
    : "";
  const title = dayName(last.day, { weekday: "long", day: "numeric", month: "long" });
  const note = "“Visited” leaves out robots and anyone who left within 2 seconds. “For you” is after Whop’s fees and refunds. Days are in Lithuanian time.";

  const html = emailPage({
    subject,
    body: [
      emailHeading(title),
      emailItems(today),
      gap,
      emailHeading("Last 7 days"),
      emailItems(week),
      funnel ? emailTable(funnelTable(funnel.weeks)) : "",
      gap,
      emailHeading(`Last ${days.length} days`),
      emailItems(month),
      graph,
    ].join("\n"),
    footer: [note],
  });

  const lines = (items: EmailItem[]) => items.map((i) => `- ${i.title}${i.detail ? ` (${i.detail})` : ""}`);
  const table = funnel ? funnelTable(funnel.weeks) : null;
  const text = [
    title,
    ...lines(today),
    "",
    "Last 7 days",
    ...lines(week),
    ...(table ? [table.head, ...table.rows].map((r) => r.join(" | ")) : []),
    "",
    `Last ${days.length} days`,
    ...lines(month),
    "",
    note,
  ].join("\n");
  return { subject, html, text };
}
