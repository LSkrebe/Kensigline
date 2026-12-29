import type http from "node:http";
import { unwrapWebhook } from "@whop/sdk/helpers";

import { isActiveStatus } from "./config.js";
import { normalizeMembership } from "./membership-shape.js";
import { getBillingByWhopMembershipId, syncFromWhopMembership } from "./store.js";
import { recordBillingEvent } from "../lifecycle/billing-events.js";
import { sendPaymentFailedEmail, sendTrialEndingEmail } from "../lifecycle/billing-emails.js";
import { createWebhookDeliveryProcessor } from './webhook-delivery.js';

const processDelivery = createWebhookDeliveryProcessor();

type WhopWebhookEvent = {
  type?: string;
  id?: string;
  data?: Record<string, unknown>;
};

export async function handleBillingWebhook(req: http.IncomingMessage, res: http.ServerResponse, rawBody: Buffer) {
  const secret = String(process.env.WHOP_WEBHOOK_SECRET ?? "").trim();
  if (!secret) {
    res.writeHead(503, { "content-type": "text/plain" });
    res.end("webhook_not_configured");
    return;
  }

  const raw = rawBody.toString("utf8");
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === "string") headers[k] = v;
    else if (Array.isArray(v) && v[0]) headers[k] = v[0];
  }

  let event: WhopWebhookEvent;
  try {
    event = unwrapWebhook<WhopWebhookEvent>(raw, { headers, key: secret });
  } catch (err) {
    console.warn("[billing] webhook signature failed", err);
    res.writeHead(401, { "content-type": "text/plain" });
    res.end("invalid_signature");
    return;
  }

  const deliveryId = headers["webhook-id"] ?? event.id ?? "";
  try {
    const duplicate = await processDelivery(deliveryId, () => dispatchWhopEvent(event));
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ received: true, duplicate }));
  } catch (err) {
    console.error("[billing] webhook handler error", err);
    res.writeHead(500, { "content-type": "text/plain" });
    res.end("handler_error");
  }
}

function metaUserId(data: Record<string, unknown> | undefined): string | null {
  const meta = data?.metadata;
  if (!meta || typeof meta !== "object") return null;
  const uid = (meta as Record<string, unknown>).supabase_user_id;
  return typeof uid === "string" && uid.trim() ? uid.trim() : null;
}

async function dispatchWhopEvent(event: WhopWebhookEvent) {
  const type = String(event.type ?? "").trim();
  const data = event.data;
  // Field names only. Whop's payloads differ by API version, and this is how we find out which one we get.
  console.info("[billing] webhook", type, Object.keys(data ?? {}).join(","));

  switch (type) {
    case "payment.succeeded": {
      const membership = normalizeMembership(data?.membership, data);
      if (!membership) return;
      const known = metaUserId(data) || membership.user?.email || (await getBillingByWhopMembershipId(membership.id!));
      if (!known || !membership.plan?.id || !isActiveStatus(membership.status)) {
        // membership.activated carries the rest; failing here would only make Whop retry the same payload.
        console.info("[billing] payment.succeeded left to membership event", membership.id);
        return;
      }
      await syncFromWhopMembership(membership, metaUserId(data));
      return;
    }
    case "payment.failed": {
      const membershipId = normalizeMembership(data?.membership)?.id;
      const row = membershipId ? await getBillingByWhopMembershipId(membershipId) : null;
      // Declined first purchases have no membership here yet. The checkout already shows that error.
      if (!row || !membershipId || !isActiveStatus(row.status)) return;
      const paymentId = String(data?.id ?? "");
      const isNew = await recordBillingEvent({
        membershipId,
        kind: "payment_failed",
        occurrence: paymentId,
        userId: row.user_id,
        email: row.email,
        plan: row.plan,
      });
      if (isNew) await sendPaymentFailedEmail({ email: row.email, membershipId, manageUrl: row.manage_url }, paymentId);
      return;
    }
    case "membership.trial_ending_soon": {
      const membership = normalizeMembership(data);
      const row = membership ? await getBillingByWhopMembershipId(membership.id!) : null;
      if (!row || !membership) return;
      await sendTrialEndingEmail(
        { email: row.email, membershipId: membership.id!, manageUrl: row.manage_url },
        membership.renewal_period_end ?? row.current_period_end,
      );
      return;
    }
    case "membership.cancel_at_period_end_changed": {
      const membershipId = normalizeMembership(data)?.id;
      const row = membershipId ? await getBillingByWhopMembershipId(membershipId) : null;
      if (row && membershipId && data?.cancel_at_period_end === true) {
        await recordBillingEvent({
          membershipId,
          kind: "cancel_scheduled",
          occurrence: String(row.current_period_end ?? ""),
          userId: row.user_id,
          email: row.email,
          plan: row.plan,
        });
      }
      return;
    }
    case "membership.activated":
    case "membership.deactivated":
    case "membership.updated": {
      const membership = normalizeMembership(data);
      if (membership) await syncFromWhopMembership(membership, metaUserId(data));
      return;
    }
    default:
      return;
  }
}
