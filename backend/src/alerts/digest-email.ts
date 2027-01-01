import { EMAIL_COLORS, EMAIL_FONT, emailButton, emailPage, escapeHtml } from "../email/layout.js";
import { frontendOrigin } from "./config.js";
import type { ResendAttachment } from "./resend.js";
import type { DigestContent, DigestSlide } from "./digest-content.js";

const C = EMAIL_COLORS;

export type DigestEmailBundle = {
  html: string;
  attachments: ResendAttachment[];
};

/** Short subject / hero date — e.g. Mon 28 Sep */
function formatDigestDateShort(dayKey: string): string {
  const d = new Date(`${dayKey}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dayKey;
  return d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function filingCountLabel(n: number): string {
  return n === 1 ? "1 filing" : `${n} filings`;
}

function eventUrl(slide: DigestSlide): string {
  const slug = String(slide.actorSlug ?? "")
    .trim()
    .toLowerCase();
  if (slug) return `${frontendOrigin()}/explore/${encodeURIComponent(slug)}`;
  return `${frontendOrigin()}/explore`;
}

function portrait(slide: DigestSlide): string {
  const box = `width:40px;height:40px;border-radius:20px;background-color:${C.wash};`;
  if (slide.portraitUrl) {
    return `<img src="${escapeHtml(slide.portraitUrl)}" width="40" height="40" alt="" style="display:block;${box}object-fit:cover;object-position:center 22%;border:0;">`;
  }
  const letter = escapeHtml(String(slide.kicker || "?").trim().slice(0, 1).toUpperCase() || "?");
  return `<div style="${box}font-size:15px;font-weight:700;line-height:40px;text-align:center;color:${C.muted};">${letter}</div>`;
}

function renderTrade(slide: DigestSlide): string {
  const ticker = String(slide.ticker || "").trim().toUpperCase();
  const perf = String(slide.perfLabel ?? "").trim();
  const perfColor = slide.perfTone === "down" ? C.down : slide.perfTone === "flat" ? C.muted : C.up;
  const small = `font-size:13px;line-height:1.4;color:${C.muted};`;
  const who = [
    slide.investorType ? escapeHtml(slide.investorType) : "",
    perf ? `1Y <span style="color:${perfColor};">${escapeHtml(perf)}</span>` : "",
  ].filter(Boolean);
  return `<tr>
  <td width="52" valign="middle" style="padding:14px 0;border-top:1px solid ${C.rule};">${portrait(slide)}</td>
  <td valign="middle" style="padding:14px 8px 14px 0;border-top:1px solid ${C.rule};font-family:${EMAIL_FONT};font-size:15px;line-height:1.35;font-weight:600;"><a href="${eventUrl(slide)}" style="color:${C.ink};text-decoration:none;">${escapeHtml(slide.kicker || "Investor")}</a>${who.length ? `<div style="${small}font-weight:400;">${who.join(" · ")}</div>` : ""}</td>
  <td valign="middle" align="right" style="padding:14px 0;border-top:1px solid ${C.rule};font-family:${EMAIL_FONT};font-size:15px;line-height:1.35;font-weight:600;color:${C.ink};white-space:nowrap;">${escapeHtml([slide.actionLabel, ticker].filter(Boolean).join(" ") || "-")}${slide.weightChangeLabel ? `<div style="${small}font-weight:400;">${escapeHtml(slide.weightChangeLabel)}</div>` : ""}</td>
</tr>`;
}

export function buildDigestSubject(content: DigestContent): string {
  const slides = [...content.heroSlides, ...content.headlineSlides];
  const n = slides.length;
  const short = formatDigestDateShort(content.displayDayKey || content.dayKey);
  if (n <= 0) return `Mercerline filing brief ${short}`;

  const first = slides[0]!;
  const name = String(first.kicker || "Investor").trim() || "Investor";
  const ticker = String(first.ticker || "").trim().toUpperCase();
  const verb = subjectVerb(first.actionLabel);
  const hook = ticker ? `${name} ${verb} ${ticker}` : `${name} ${verb}`;
  if (n === 1) return hook;
  return `${hook} and ${n - 1} more`;
}

function subjectVerb(action: string | null | undefined): string {
  switch (String(action ?? "").trim()) {
    case "Buy":
      return "bought";
    case "Sell":
      return "sold";
    case "Increase":
      return "added";
    case "Decrease":
      return "trimmed";
    case "New":
      return "opened";
    default:
      return "filed";
  }
}

export function buildDigestPreheader(content: DigestContent): string {
  const first = content.heroSlides[0] ?? content.headlineSlides[0];
  if (!first) return "New filings from tracked investors";
  const text = [first.kicker, first.ticker, first.actionLabel, first.weightChangeLabel || first.perfLabel]
    .filter(Boolean)
    .join(" ");
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

export function buildDigestPlainText(content: DigestContent): string {
  const lines: string[] = [];
  lines.push(buildDigestSubject(content));
  lines.push("");

  const all = [...content.heroSlides, ...content.headlineSlides];
  for (const slide of all) {
    lines.push(slide.kicker || "Investor");
    if (slide.investorType) lines.push(slide.investorType);
    if (slide.perfLabel) lines.push(slide.perfLabel);
    const tickerLine = [slide.ticker || "-", slide.actionLabel, slide.weightChangeLabel]
      .filter(Boolean)
      .join("  ");
    lines.push(tickerLine);
    lines.push(eventUrl(slide));
    lines.push("");
  }

  lines.push(`Open Mercerline: ${frontendOrigin()}/explore`);
  lines.push(`Manage alerts: ${frontendOrigin()}/settings`);
  lines.push("");
  lines.push("Sent by Mercerline");
  lines.push("research@mercerline.com");
  return lines.join("\n");
}

export function buildDigestEmail(content: DigestContent): DigestEmailBundle {
  const origin = frontendOrigin();
  const slides = [...content.heroSlides, ...content.headlineSlides];
  const date = formatDigestDateShort(content.displayDayKey || content.dayKey);
  const html = emailPage({
    subject: buildDigestSubject(content),
    preheader: buildDigestPreheader(content),
    body: `<div style="padding-bottom:6px;font-size:13px;color:${C.muted};">${escapeHtml(date)}</div>
<h1 style="margin:0 0 18px 0;font-size:24px;line-height:1.25;font-weight:700;letter-spacing:-0.4px;color:${C.ink};">${slides.length ? filingCountLabel(slides.length) : "No filings today"}</h1>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:10px;border-bottom:1px solid ${C.rule};">${slides.map(renderTrade).join("")}</table>
${emailButton("Open Mercerline", `${origin}/explore`)}`,
    footer: [
      "Sent when investors we track file. Not investment advice.",
      `<a href="${origin}/settings" style="color:${C.muted};text-decoration:underline;">Change or stop these emails</a>`,
    ],
  });
  return { html, attachments: [] };
}
