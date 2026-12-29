export function resendApiKey(): string | null {
  const key = String(process.env.RESEND_API_KEY ?? "").trim();
  return key || null;
}

/** Overridable so tests can point at a local stub instead of sending real email. */
export function resendApiBase(): string {
  return String(process.env.RESEND_API_BASE ?? "").trim().replace(/\/$/, "") || "https://api.resend.com";
}

export function resendFromAddress(): string {
  const raw = String(process.env.RESEND_FROM ?? "research@mercerline.com").trim() || "research@mercerline.com";
  if (raw.includes("<")) return raw;
  const name = String(process.env.RESEND_FROM_NAME ?? "Mercerline").trim() || "Mercerline";
  return `${name} <${raw}>`;
}

/** Bare mailbox for reply-to headers (no display name). */
export function resendMailboxAddress(): string {
  const raw = String(process.env.RESEND_FROM ?? "research@mercerline.com").trim() || "research@mercerline.com";
  const m = raw.match(/<([^>]+)>/);
  return (m?.[1] ?? raw).trim();
}

export function resendConfigured(): boolean {
  return Boolean(resendApiKey());
}

export function frontendOrigin(): string {
  const u = String(process.env.FRONTEND_URL ?? process.env.APP_URL ?? "https://mercerline.com").trim();
  return u.replace(/\/$/, "");
}

export function digestTestRecipient(): string | null {
  const v = String(process.env.DIGEST_TEST_TO ?? "").trim();
  return v || null;
}

export function digestEnabled(): boolean {
  return String(process.env.DIGEST_ENABLED ?? "1").trim() !== "0";
}
