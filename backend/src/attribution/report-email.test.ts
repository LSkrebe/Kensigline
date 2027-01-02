import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDays, reportEmail, toPayment, usd, type DayRow } from "./report-email.js";
import { axisTicks, reportGraph } from "./report-graph.js";

const paid = { id: "pay_1", status: "paid", paid_at: "2026-12-28T10:00:00Z", total: 37.6, usd_total: 37.6, amount_after_fees: 35, refunded_amount: 0, user: { id: "u1" } };
const week = { week: "2026-12-22", visitors: 16, emails: 2, confirmed: 1, checkouts: 4, trials: 1, paid: 1, failed: 0, canceled: 0 };
const funnel = { weeks: [week, { ...week, week: "2026-12-15", visitors: 0 }], retention: { started: 0, kept: 0 }, channels: [{ channel: "Google", visitors: 1, emails: 1, paid: 0 }], heard: [{ answer: "ai", people: 2 }] };
const day = (over: Partial<DayRow> = {}): DayRow => ({ day: "2026-12-28", visited: 0, paid: 0, netUsd: 0, ...over });

test("only money that arrived counts, after fees and refunds", () => {
  assert.equal(toPayment(paid)?.netUsd, 35);
  assert.equal(toPayment({ ...paid, paid_at: "1798452000" })?.paidAt.toISOString(), "2026-12-28T10:00:00.000Z");
  assert.equal(toPayment({ ...paid, refunded_amount: 10 })?.netUsd, 25);
  for (const no of [{ status: "open" }, { paid_at: null }, { total: 0, usd_total: 0 }, { refunded_amount: 37.6 }]) assert.equal(toPayment({ ...paid, ...no }), null);
});

test("a payment just after midnight in Lithuania belongs to the new day, and one person is counted once", () => {
  const late = toPayment({ ...paid, paid_at: "2026-12-27T22:30:00Z" })!;
  const days = buildDays(["2026-12-27", "2026-12-28"], new Map([["2026-12-28", 9]]), [late, { ...late, netUsd: 5 }], "Europe/Vilnius");
  assert.deepEqual(days, [day({ day: "2026-12-27" }), day({ visited: 9, paid: 1, netUsd: 40 })]);
});

test("the subject has the three numbers, and the picture is described for apps that hide it", () => {
  const { subject, html, text } = reportEmail({ days: [day({ day: "2026-12-26", visited: 4 }), day({ day: "2026-12-27" }), day({ visited: 12, paid: 2, netUsd: 70.5 })], paymentsKnown: true, onTrial: 1, funnel, hasGraph: true });
  assert.equal(subject, "28 Dec: 12 visited, 2 paid, $70.50");
  assert.match(html, /src="cid:mercerline-graph"[^>]+alt="Line graph, 26 Dec to 28 Dec: 16 visited, 2 paid"/);
  assert.match(html, /On a free trial now: 1/);
  assert.match(text, /Visited: 12 \(0 the day before\)/);
  assert.match(text, /Last 3 days\n- 16 visited, 2 paid \(\$70\.50 for you\)/);
  assert.ok(!/undefined|NaN|Infinity/.test(html + text));
});

test("every daily email carries the last seven days", () => {
  const { html, text } = reportEmail({ days: [day({ visited: 3 })], paymentsKnown: true, onTrial: 0, funnel, hasGraph: false });
  for (const line of ["Visitors who gave an email: 12.5%", "Checkouts that became a trial or payment: 50.0%", "Still paying after month one: no data yet", "From Google: 0 paid", "1 new visitor and 1 email in four weeks", "ChatGPT or another AI (2)", "22 Dec"]) {
    assert.ok(html.includes(line) && text.includes(line), line);
  }
  assert.match(reportEmail({ days: [day({ visited: 3 })], paymentsKnown: true, onTrial: 0, funnel: null, hasGraph: false }).html, /weekly numbers could not be read/);
});

test("when Whop cannot be read the email says so instead of showing zero", () => {
  const { subject, html } = reportEmail({ days: [day({ visited: 3 })], paymentsKnown: false, onTrial: 0, funnel: null, hasGraph: false });
  assert.equal(subject, "28 Dec: 3 visited, ? paid, ?");
  assert.match(html, /Whop did not answer/);
  assert.ok(!html.includes("$0") && !html.includes("cid:"));
});

test("a filing source that stops is named, and nothing is said while all of them work", () => {
  const input = { days: [day({ visited: 3 })], paymentsKnown: true, onTrial: 0, funnel, hasGraph: false };
  const { html, text } = reportEmail({ ...input, stopped: [{ title: "Filings stopped arriving: Senate", since: new Date("2026-12-20T08:00:00Z") }] });
  for (const body of [html, text]) assert.match(body, /Filings stopped arriving: Senate[\s\S]*Last worked on 20 Dec/);
  assert.ok(!reportEmail(input).text.includes("stopped"));
});

test("money is written plainly", () => assert.deepEqual([usd(0), usd(1234), usd(35.5)], ["$0", "$1,234", "$35.50"]));

test("the graph's scale is whole round numbers that reach the busiest day", () => {
  assert.deepEqual([0, 1, 7, 312].map(axisTicks), [[0, 1], [0, 1], [0, 2, 4, 6, 8], [0, 100, 200, 300, 400]]);
  for (let n = 0; n < 3000; n++) {
    const t = axisTicks(n);
    assert.ok(t.at(-1)! >= n && t.length <= 6 && t.every(Number.isInteger), String(n));
  }
});

test("the graph is a picture, also with nothing to show", async () => {
  for (const days of [[day(), day()], [day({ visited: 5, paid: 1 }), day({ visited: 900 })]]) assert.equal((await reportGraph(days, true)).subarray(1, 4).toString(), "PNG");
});
