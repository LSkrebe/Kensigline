# Settings / billing

Frontend: **Settings** side tab (`activeTab=settings`).

Whop checkout (embedded), membership status, webhooks, and referral tracking (`?r=`). Auth identity lives in `core/auth-session.ts`.

Attribution funnel (`?r=` / short links `/yt` `/twt` `/ig` → signups → checkouts → paid) lives in `../attribution/` and `billing_accounts.referral_ref`. Organic traffic is logged as `direct`. Landing engagement (sessions, scroll, sections, buy clicks) posts to `POST /api/attribution/track`. Daily owner email (Europe/Vilnius day) rolls up sources + funnel + engagement: `scripts/send-attribution-daily.ts` / `scripts/run-attribution-report.sh` (`--force` to resend).

Apply DB migrations after `billing.sql`:

```bash
psql "$DATABASE_URL" -f backend/db/billing-whop.sql
psql "$DATABASE_URL" -f backend/db/attribution.sql
psql "$DATABASE_URL" -f backend/db/attribution-analytics.sql
```

Tables are also created at runtime by `attribution/store.ts` ensureDDL.

Owner-only summary: `GET /api/attribution/summary` (Bearer token with `billing_exempt` / owner role).

Whop dashboard setup:

1. Create the plans on sale with `npm run whop:plans` (dry run), then `npm run whop:plans -- --create`. It reads the prices from `prices.ts` ($10 a month, $96 a year) and prints the four env lines: `WHOP_PLAN_ID_MEMBER_MONTHLY`, `WHOP_PLAN_ID_MEMBER_YEARLY` and the same two with `_TRIAL`. Until they are set, checkout answers "not configured" and nobody can be charged an old price.
2. Keep the older `WHOP_PLAN_ID_*` variables. They are no longer sold, but members who bought them keep their plan and price.
3. Developer → Webhooks → `https://api.mercerline.com/api/billing/webhook` with `payment.succeeded`, `payment.failed`, `membership.activated`, `membership.deactivated`, `membership.trial_ending_soon`, `membership.cancel_at_period_end_changed`.
4. Copy API key + webhook secret + company ID (`biz_`) into server `.env`.
5. Set `VITE_WHOP_COMPANY_ID` for the Whop pixel in frontend builds.

6. The trial shows only when both `_TRIAL` plans are set. `WHOP_TRIAL_DAYS` must match the trial length in Whop.

After payment the buyer goes straight in: the server gives the browser that opened the checkout a secret, and `POST /api/billing/claim` trades it for a session. A receipt alone never signs anyone in. If the address already has a password, they sign in; everyone also gets an emailed link.

Members whose payment is `past_due` keep access while Whop retries the card.

There is one price for every country. Existing subscribers are never repriced.
