import { resendApiBase, resendApiKey, resendFromAddress, resendMailboxAddress, type EmailSender } from "./config.js";

export type ResendAttachment = {
  filename: string;
  content?: string;
  path?: string;
  content_id?: string;
};

export type SendEmailInput = {
  sender: EmailSender;
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  attachments?: ResendAttachment[];
  headers?: Record<string, string>;
};

export type SendEmailResult =
  | { ok: true; id: string }
  | { ok: false; status: number; error: string };

export async function sendResendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = resendApiKey();
  if (!apiKey) {
    return { ok: false, status: 503, error: "resend_not_configured" };
  }

  const to = Array.isArray(input.to) ? input.to : [input.to];
  const payload: Record<string, unknown> = {
    from: resendFromAddress(input.sender),
    to,
    subject: input.subject,
    html: input.html,
    text: input.text,
    reply_to: input.replyTo ?? resendMailboxAddress(),
  };
  if (input.attachments?.length) payload.attachments = input.attachments;
  if (input.headers) payload.headers = input.headers;

  const res = await fetch(`${resendApiBase()}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      error: String(data?.message ?? `resend_http_${res.status}`),
    };
  }

  return { ok: true, id: String(data?.id ?? "") };
}
