/** The one look for every email: white page, black text, hairlines. Plain on purpose, so mail apps treat it as a letter, not an ad. */
export const EMAIL_COLORS = { bg: "#ffffff", ink: "#0b0b0c", muted: "#5b5b61", rule: "#e6e6e9", wash: "#f5f5f6", up: "#0a7d4f", down: "#c4372b" };
const C = EMAIL_COLORS;
export const EMAIL_FONT = "Archivo,'Helvetica Neue',Helvetica,Arial,sans-serif";
const FONT = EMAIL_FONT;

export type EmailItem = { title: string; detail?: string; url?: string };

export type EmailContent = {
  subject: string;
  title: string;
  preheader?: string;
  paragraphs?: string[];
  items?: EmailItem[];
  table?: { head: string[]; rows: string[][] };
  cta?: { label: string; url: string };
  note?: string;
  /** Marketing email only: adds the unsubscribe link and postal address. */
  unsubscribeUrl?: string;
};

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Marketing email in the US must carry a postal address, so one is required before any goes out. */
export function postalAddress(): string | null {
  return String(process.env.MAIL_POSTAL_ADDRESS ?? "").trim() || null;
}

function renderItem(item: EmailItem): string {
  const title = escapeHtml(item.title);
  const heading = item.url
    ? `<a href="${escapeHtml(item.url)}" style="color:${C.ink};text-decoration:underline;">${title}</a>`
    : title;
  return `<tr><td style="padding:14px 0;border-top:1px solid ${C.rule};font-family:${FONT};font-size:15px;line-height:1.45;color:${C.ink};">${heading}${
    item.detail ? `<br><span style="font-size:13px;color:${C.muted};">${escapeHtml(item.detail)}</span>` : ""
  }</td></tr>`;
}

export function emailTable(table: NonNullable<EmailContent["table"]>): string {
  const row = (cells: string[], tag: "th" | "td") =>
    `<tr>${cells
      .map(
        (cell, i) =>
          `<${tag} align="${i ? "right" : "left"}" style="padding:8px ${i === cells.length - 1 ? 0 : 3}px 8px ${i ? 3 : 0}px;border-top:1px solid ${C.rule};font-family:${FONT};font-size:12px;white-space:nowrap;font-weight:${tag === "th" ? 600 : 400};color:${tag === "th" ? C.muted : C.ink};">${escapeHtml(cell)}</${tag}>`,
      )
      .join("")}</tr>`;
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 14px 0;border-collapse:collapse;">${row(table.head, "th")}${table.rows.map((r) => row(r, "td")).join("")}</table>`;
}

export function emailHeading(text: string): string {
  return `<h1 style="margin:0 0 14px 0;font-family:${FONT};font-size:24px;line-height:1.25;font-weight:700;letter-spacing:-0.4px;color:${C.ink};">${escapeHtml(text)}</h1>`;
}

/** Ruled lines: a statement, and a smaller one under it. */
export function emailItems(items: EmailItem[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 10px 0;border-bottom:1px solid ${C.rule};">${items.map(renderItem).join("")}</table>`;
}

/** Wraps ready-made HTML in the shared page: name on top, small print at the bottom. */
export function emailPage(input: { subject: string; preheader?: string | undefined; body: string; footer: string[] }): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(input.subject)}</title>
</head>
<body bgcolor="${C.bg}" style="margin:0;padding:0;background-color:${C.bg};">
  ${input.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(input.preheader)}</div>` : ""}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.bg}">
    <tr><td align="center" style="padding:28px 20px 36px 20px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;">
        <tr><td style="padding:0 0 14px 0;border-bottom:1px solid ${C.rule};font-family:${FONT};font-size:15px;line-height:1;font-weight:700;letter-spacing:0.3px;color:${C.ink};">MERCERLINE</td></tr>
        <tr><td style="padding:26px 0 24px 0;font-family:${FONT};color:${C.ink};text-align:left;">
${input.body}
        </td></tr>
        <tr><td style="padding:16px 0 0 0;border-top:1px solid ${C.rule};font-family:${FONT};font-size:12px;line-height:1.6;color:${C.muted};">${input.footer.join("<br>")}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

export function emailButton(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:12px 0 18px 0;"><tr><td bgcolor="${C.ink}" style="border-radius:6px;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 20px;font-family:${FONT};font-size:15px;line-height:1.2;font-weight:600;color:${C.bg};text-decoration:none;">${escapeHtml(label)}</a></td></tr></table>`;
}

export function renderEmail(content: EmailContent): { html: string; text: string } {
  const p = (text: string, extra = "") =>
    `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:15px;line-height:1.55;color:${C.ink};${extra}">${escapeHtml(text)}</p>`;
  const address = content.unsubscribeUrl ? postalAddress() : null;
  const table = content.table ?? { head: [], rows: [] };
  const footer = ["Mercerline tracks public filings. Not investment advice.", ...(address ? [address] : [])];

  const html = emailPage({
    subject: content.subject,
    preheader: content.preheader ?? content.paragraphs?.[0],
    body: [
      emailHeading(content.title),
      ...(content.paragraphs ?? []).map((t) => p(t)),
      content.items?.length ? emailItems(content.items) : "",
      content.table ? emailTable(content.table) : "",
      content.cta ? emailButton(content.cta.label, content.cta.url) : "",
      content.note ? p(content.note, `margin-bottom:0;font-size:13px;color:${C.muted};`) : "",
    ].join("\n"),
    footer: [
      ...footer.map(escapeHtml),
      ...(content.unsubscribeUrl ? [`<a href="${escapeHtml(content.unsubscribeUrl)}" style="color:${C.muted};text-decoration:underline;">Unsubscribe</a>`] : []),
    ],
  });

  const text = [
    content.title,
    "",
    ...(content.paragraphs ?? []),
    ...(content.items ?? []).map((i) => `- ${i.title}${i.detail ? ` (${i.detail})` : ""}${i.url ? `\n  ${i.url}` : ""}`),
    ...(content.table ? [table.head, ...table.rows].map((r) => r.join(" | ")) : []),
    ...(content.cta ? ["", `${content.cta.label}: ${content.cta.url}`] : []),
    ...(content.note ? ["", content.note] : []),
    "",
    ...footer,
    ...(content.unsubscribeUrl ? [`Unsubscribe: ${content.unsubscribeUrl}`] : []),
  ].join("\n");

  return { html, text };
}
