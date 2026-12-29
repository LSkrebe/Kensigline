import { getWhop, whopCompanyId } from "./config.js";
import type { WhopMembershipLike } from "./store.js";

const has = (meta: Record<string, unknown> | null | undefined, key: string) =>
  typeof meta?.[key] === "string" && String(meta[key]).trim() !== "";

/**
 * Work out who bought a membership when its record does not say.
 *
 * Whop promises to copy what we attach at checkout to the payment, not to the membership, and a free
 * trial has no payment. The membership names the checkout it came from, and that still holds our data.
 */
export async function identifyBuyer(membership: WhopMembershipLike): Promise<WhopMembershipLike> {
  let metadata = membership.metadata ?? {};
  const named = has(metadata, "supabase_user_id") || has(metadata, "purchase_token");
  if (!named && membership.checkout_id) {
    const checkout = await getWhop().checkoutConfigurations.retrieve({ id: membership.checkout_id });
    metadata = { ...((checkout.metadata as Record<string, unknown> | null) ?? {}), ...metadata };
  }

  let email = membership.user?.email ?? null;
  const whopUserId = membership.user?.id ?? null;
  if (!email && whopUserId && !has(metadata, "supabase_user_id")) {
    const accountId = whopCompanyId();
    const page = await getWhop().members.list({
      ...(accountId ? { account_id: accountId } : {}),
      order: "created_at",
      direction: "desc",
      first: 50,
    });
    // The SDK's type leaves out the email that the API returns.
    const member = page.data.find((m) => m.user?.id === whopUserId) as { email?: string | null } | undefined;
    email = member?.email ?? null;
  }
  return { ...membership, metadata, user: { id: whopUserId, email } };
}
