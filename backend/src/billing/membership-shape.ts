import type { WhopMembershipLike } from "./store.js";

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/**
 * Whop describes a membership differently depending on where it comes from:
 *   - webhooks and lists nest it: plan.id, user.email, renewal_period_end
 *   - memberships.retrieve is flat: plan_id, user_id, current_period_end, and no email
 *   - a payment only carries the membership's id and status, with plan and user beside it
 * Everything downstream reads the one shape returned here.
 */
export function normalizeMembership(raw: unknown, paymentRaw?: unknown): WhopMembershipLike | null {
  const membership = obj(raw);
  const id = str(membership?.id);
  if (!membership || !id) return null;
  const payment = obj(paymentRaw);
  const user = obj(membership.user);
  const paymentUser = obj(payment?.user);
  const metadata = { ...(obj(payment?.metadata) ?? {}), ...(obj(membership.metadata) ?? {}) };
  return {
    id,
    status: str(membership.status),
    metadata,
    checkout_id: str(membership.checkout_configuration_id) ?? str(payment?.checkout_configuration_id),
    manage_url: str(membership.manage_url),
    renewal_period_end: str(membership.renewal_period_end) ?? str(membership.current_period_end),
    plan: { id: str(obj(membership.plan)?.id) ?? str(membership.plan_id) ?? str(obj(payment?.plan)?.id) },
    user: {
      id: str(user?.id) ?? str(membership.user_id) ?? str(paymentUser?.id),
      email: str(user?.email) ?? str(paymentUser?.email),
    },
  };
}
