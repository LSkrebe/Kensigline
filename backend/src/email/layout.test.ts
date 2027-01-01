import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { resendFromAddress } from "../alerts/config.js";
import type { DigestContent, DigestSlide } from "../alerts/digest-content.js";
import { buildDigestEmail } from "../alerts/digest-email.js";
import { sendResendEmail } from "../alerts/resend.js";
import { renderEmail } from "./layout.js";

const saved = { from: process.env.RESEND_FROM, name: process.env.RESEND_FROM_NAME, key: process.env.RESEND_API_KEY };
const put = (key: string, value: string | undefined) => (value === undefined ? delete process.env[key] : (process.env[key] = value));
const realFetch = globalThis.fetch;
afterEach(() => {
  put("RESEND_FROM", saved.from);
  put("RESEND_FROM_NAME", saved.name);
  put("RESEND_API_KEY", saved.key);
  globalThis.fetch = realFetch;
});

test("each kind of email has its own sender on our domain", () => {
  process.env.RESEND_FROM = "Mercerline <research@mercerline.com>";
  process.env.RESEND_FROM_NAME = "Mercerline";
  assert.equal(resendFromAddress("account"), "Mercerline <account@mercerline.com>");
  assert.equal(resendFromAddress("alerts"), "Mercerline <alerts@mercerline.com>");
  assert.equal(resendFromAddress("report"), "Mercerline report <report@mercerline.com>");
  assert.equal(resendFromAddress("news"), "Mercerline <research@mercerline.com>");
});

test("replies always reach the real mailbox", async () => {
  process.env.RESEND_FROM = "research@mercerline.com";
  process.env.RESEND_API_KEY = "test";
  let sent: Record<string, unknown> = {};
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    sent = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ id: "1" }));
  }) as typeof fetch;
  await sendResendEmail({ sender: "account", to: "a@example.com", subject: "s", html: "h", text: "t" });
  assert.match(String(sent.from), /<account@mercerline\.com>/);
  assert.equal(sent.reply_to, "research@mercerline.com");
});

test("text in an email cannot become HTML, and only newsletters can be unsubscribed from", () => {
  const plain = renderEmail({ subject: "S", title: "<b>T</b>", items: [{ title: "A & B", url: "https://mercerline.com/?a=1&b=2" }], cta: { label: "Go", url: "https://mercerline.com" } });
  assert.match(plain.html, /&lt;b&gt;T&lt;\/b&gt;/);
  assert.ok(!/Unsubscribe|undefined/.test(plain.html + plain.text));
  assert.match(renderEmail({ subject: "S", title: "T", unsubscribeUrl: "https://mercerline.com/unsubscribe#t=1" }).html, />Unsubscribe</);
});

test("the daily brief works with missing details", () => {
  const slide = { kicker: "Tim <Cook>", ticker: "AAPL", actionLabel: "Sell", investorType: null, perfLabel: null, perfTone: null, weightChangeLabel: null, portraitUrl: null, actorSlug: "tim-cook" } as DigestSlide;
  const content = { dayKey: "2027-01-01", displayDayKey: "2027-01-01", isFallback: false, generatedAt: "", heroSlides: [slide], headlineSlides: [] } as DigestContent;
  const { html } = buildDigestEmail(content);
  assert.match(html, /Tim &lt;Cook&gt;/);
  assert.match(html, /Sell AAPL/);
  assert.match(html, /1 filing</);
  assert.ok(!/undefined|null|<Cook>/.test(html));
});
