import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDays, reportEmail, toPayment, usd, type DayRow } from "./report-email.js";

const paid = { id: "pay_1", status: "paid", paid_at: "2026-12-28T10:00:00Z", total: 37.6, usd_total: 37.6, amount_after_fees: 35, refunded_amount: 0, user: { id: "u1" } };
const day = (over: Partial<DayRow> = {}): DayRow => ({ day: "2026-12-28", came: 0, paid: 0, netUsd: 0, ...over });

test("only money that arrived counts, after fees and refunds", () => {
  assert.equal(toPayment(paid)?.netUsd, 35);
  assert.equal(toPayment({ ...paid, paid_at: "1798452000" })?.paidAt.toISOString(), "2026-12-28T10:00:00.000Z");
  assert.equal(toPayment({ ...paid, refunded_amount: 10 })?.netUsd, 25);
  for (const no of [{ status: "open" }, { paid_at: null }, { total: 0, usd_total: 0 }, { refunded_amount: 37.6 }]) assert.equal(toPayment({ ...paid, ...no }), null);
});

test("a payment just after midnight in Lithuania belongs to the new day, and one person is counted once", () => {
  const late = toPayment({ ...paid, paid_at: "2026-12-27T22:30:00Z" })!;
  const days = buildDays(["2026-12-27", "2026-12-28"], new Map([["2026-12-28", 9]]), [late, { ...late, netUsd: 5 }], "Europe/Vilnius");
  assert.deepEqual(days, [day({ day: "2026-12-27" }), day({ came: 9, paid: 1, netUsd: 40 })]);
});

test("the subject has the three numbers, and the graph has a bar for each busy day", () => {
  const { subject, html, text } = reportEmail({ days: [day({ day: "2026-12-26", came: 4 }), day({ day: "2026-12-27" }), day({ came: 12, paid: 2, netUsd: 70.5 })], paymentsKnown: true, onTrial: 1 });
  assert.equal(subject, "28 Dec: 12 came, 2 paid, $70.50");
  assert.equal(html.match(/border-radius:2px 2px 0 0/g)?.length, 3);
  assert.match(html, /1 person is on a free trial now/);
  assert.match(text, /Last 3 days: 16 came, 2 paid, \$70\.50 for you/);
  assert.ok(!/undefined|NaN|Infinity/.test(html + text));
});

test("when Whop cannot be read the email says so instead of showing zero", () => {
  const { subject, html } = reportEmail({ days: [day({ came: 3 })], paymentsKnown: false, onTrial: 0 });
  assert.equal(subject, "28 Dec: 3 came, ? paid, ?");
  assert.match(html, /Whop did not answer/);
  assert.ok(!html.includes("$0"));
});

test("money is written plainly", () => assert.deepEqual([usd(0), usd(1234), usd(35.5)], ["$0", "$1,234", "$35.50"]));
