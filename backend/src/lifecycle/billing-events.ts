import { db } from "../core/db.js";

/** What happened to a membership, once each. Drives lifecycle email and the weekly funnel. */
export type BillingEventKind =
  | "trial_started"
  | "paid"
  | "payment_failed"
  | "cancel_scheduled"
  | "canceled";

let ready: Promise<void> | null = null;

export function ensureBillingEvents(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await db.queryApi(`
        CREATE TABLE IF NOT EXISTS billing_events (
          membership_id text NOT NULL,
          kind text NOT NULL,
          occurrence text NOT NULL DEFAULT '',
          user_id text NOT NULL,
          email text,
          plan text,
          created_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (membership_id, kind, occurrence)
        )
      `);
      await db.queryApi(`CREATE INDEX IF NOT EXISTS billing_events_kind_idx ON billing_events (kind, created_at DESC)`);
      await db.queryApi(`CREATE INDEX IF NOT EXISTS billing_events_user_idx ON billing_events (user_id, created_at DESC)`);
      await db.queryApi(`ALTER TABLE billing_events ENABLE ROW LEVEL SECURITY`);
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

/** Returns true only the first time, so retried webhooks never repeat an email or a count. */
export async function recordBillingEvent(event: {
  membershipId: string;
  kind: BillingEventKind;
  occurrence?: string;
  userId: string;
  email?: string | null;
  plan?: string | null;
}): Promise<boolean> {
  await ensureBillingEvents();
  const row = await db.oneApi<{ membership_id: string }>(
    `INSERT INTO billing_events (membership_id, kind, occurrence, user_id, email, plan)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT DO NOTHING RETURNING membership_id`,
    [event.membershipId, event.kind, event.occurrence ?? "", event.userId, event.email ?? null, event.plan ?? null],
  );
  return Boolean(row);
}

const HAS_ACCESS = new Set(["active", "trialing", "completed", "past_due"]);
const HAS_PAID = new Set(["active", "completed", "past_due"]);

/** Which event a status change represents, or null when nothing notable changed. */
export function transitionKind(
  previous: string | null | undefined,
  next: string,
): Extract<BillingEventKind, "trial_started" | "paid" | "canceled"> | null {
  const before = String(previous ?? "").toLowerCase();
  const after = next.toLowerCase();
  if (after === "trialing" && !HAS_ACCESS.has(before)) return "trial_started";
  if ((after === "active" || after === "completed") && !HAS_PAID.has(before)) return "paid";
  if ((after === "canceled" || after === "expired") && HAS_ACCESS.has(before)) return "canceled";
  return null;
}
