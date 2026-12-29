import { frontendOrigin } from "../alerts/config.js";
import { lifecycleEmailsEnabled, sendOnce } from "./sends.js";

type Member = { email: string | null; membershipId: string; manageUrl: string | null };

const billingUrl = (member: Member) => member.manageUrl ?? `${frontendOrigin()}/settings`;

/** A renewal was declined. Most of these are expired cards, not people who want to leave. */
export async function sendPaymentFailedEmail(member: Member, paymentId: string): Promise<void> {
  if (!member.email || !lifecycleEmailsEnabled()) return;
  await sendOnce({
    dedupeKey: `payment_failed:${paymentId}`,
    kind: "payment_failed",
    email: member.email,
    marketing: false,
    content: {
      subject: "Your Mercerline payment did not go through",
      title: "We could not charge your card",
      paragraphs: [
        "Your access is still on while the payment is retried.",
        "Update your card to keep your alerts and dossiers.",
      ],
      cta: { label: "Update my card", url: billingUrl(member) },
      note: "Questions? Reply to this email.",
    },
  });
}

/** Tell people before the first charge, with a direct way to stop it. */
export async function sendTrialEndingEmail(member: Member, endsAt: string | null): Promise<void> {
  if (!member.email || !lifecycleEmailsEnabled()) return;
  const parsed = endsAt ? new Date(endsAt) : null;
  const when =
    parsed && !Number.isNaN(parsed.getTime())
      ? `on ${parsed.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}`
      : "soon";
  await sendOnce({
    dedupeKey: `trial_ending:${member.membershipId}`,
    kind: "trial_ending",
    email: member.email,
    marketing: false,
    content: {
      subject: `Your Mercerline trial ends ${when}`,
      title: `Your free trial ends ${when}`,
      paragraphs: [
        "Your membership then starts and your card is charged.",
        "If it is not for you, cancel before then and you pay nothing.",
      ],
      cta: { label: "Manage my membership", url: billingUrl(member) },
    },
  });
}
