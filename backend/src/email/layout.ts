/** One plain layout for account, billing and newsletter email. The filing brief keeps its own design. */
const C = {
  bg: "#080809",
  card: "#141416",
  ink: "#ffffff",
  muted: "#b8b8bc",
  rule: "#2a2a2e",
  button: "#ffffff",
  buttonInk: "#080809",
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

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

function renderTable(table: NonNullable<EmailContent["table"]>): string {
  const row = (cells: string[], tag: "th" | "td") =>
    `<tr>${cells
      .map(
        (cell, i) =>
          `<${tag} align="${i ? "right" : "left"}" style="padding:8px 6px;border-top:1px solid ${C.rule};font-family:${FONT};font-size:13px;font-weight:${tag === "th" ? 600 : 400};color:${tag === "th" ? C.muted : C.ink};">${escapeHtml(cell)}</${tag}>`,
      )
      .join("")}</tr>`;
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 14px 0;border-collapse:collapse;">${row(table.head, "th")}${table.rows.map((r) => row(r, "td")).join("")}</table>`;
}

export function renderEmail(content: EmailContent): { html: string; text: string } {
  const p = (text: string, extra = "") =>
    `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:15px;line-height:1.55;color:${C.muted};${extra}">${escapeHtml(text)}</p>`;
  const address = content.unsubscribeUrl ? postalAddress() : null;
  const table = content.table ?? { head: [], rows: [] };
  const footer = [
    "Mercerline tracks public filings. Not investment advice.",
    ...(address ? [address] : []),
  ];

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <title>${escapeHtml(content.subject)}</title>
</head>
<body bgcolor="${C.bg}" style="margin:0;padding:0;background-color:${C.bg};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(content.preheader ?? content.paragraphs?.[0] ?? "")}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.bg}">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;">
        <tr><td style="padding:0 0 20px 0;font-family:${FONT};font-size:12px;letter-spacing:2px;color:${C.muted};">MERCERLINE</td></tr>
        <tr><td bgcolor="${C.card}" style="padding:28px 24px;border-radius:14px;background-color:${C.card};">
          <h1 style="margin:0 0 14px 0;font-family:${FONT};font-size:22px;line-height:1.3;font-weight:600;color:${C.ink};">${escapeHtml(content.title)}</h1>
          ${(content.paragraphs ?? []).map((t) => p(t)).join("")}
          ${content.items?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 10px 0;">${content.items.map(renderItem).join("")}</table>` : ""}
          ${content.table ? renderTable(content.table) : ""}
          ${
            content.cta
              ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:10px 0 16px 0;"><tr><td bgcolor="${C.button}" style="border-radius:10px;"><a href="${escapeHtml(content.cta.url)}" style="display:inline-block;padding:13px 22px;font-family:${FONT};font-size:15px;font-weight:600;color:${C.buttonInk};text-decoration:none;">${escapeHtml(content.cta.label)}</a></td></tr></table>`
              : ""
          }
          ${content.note ? p(content.note, "margin-bottom:0;font-size:13px;") : ""}
        </td></tr>
        <tr><td style="padding:20px 8px 0 8px;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.muted};">
          ${footer.map(escapeHtml).join("<br>")}
          ${content.unsubscribeUrl ? `<br><a href="${escapeHtml(content.unsubscribeUrl)}" style="color:${C.muted};text-decoration:underline;">Unsubscribe</a>` : ""}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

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
