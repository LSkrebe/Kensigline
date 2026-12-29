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

1. Create product + PPP plans (amounts must match `ppp.ts` / Tier table) → copy `plan_` IDs into env:
   - Tier 1: `WHOP_PLAN_ID_MONTHLY` / `WHOP_PLAN_ID_YEARLY` ($48.40 / $484)
   - Tier 2: `WHOP_PLAN_ID_T2_*` ($37.60 / $376)
   - Tier 3: `WHOP_PLAN_ID_T3_*` ($26.40 / $264)
   - Tier 4: `WHOP_PLAN_ID_T4_*` ($14.80 / $148)
2. Keep any legacy plan IDs in env so existing memberships still sync.
3. Developer → Webhooks → `https://api.mercerline.com/api/billing/webhook` with `payment.succeeded`, `payment.failed`, `membership.activated`, `membership.deactivated`, `membership.trial_ending_soon`, `membership.cancel_at_period_end_changed`.
4. Copy API key + webhook secret + company ID (`biz_`) into server `.env`.
5. Set `VITE_WHOP_COMPANY_ID` for the Whop pixel in frontend builds.

6. Optional trial: copy the paid plans with a trial period, set the `WHOP_PLAN_ID_*_TRIAL` IDs, and make `WHOP_TRIAL_DAYS` match. A tier offers a trial only when both its monthly and yearly trial plans are set.

After payment the buyer goes straight in: the server gives the browser that opened the checkout a secret, and `POST /api/billing/claim` trades it for a session. A receipt alone never signs anyone in. If the address already has a password, they sign in; everyone also gets an emailed link.

Members whose payment is `past_due` keep access while Whop retries the card.

PPP geo: server reads `CF-IPCountry` (Cloudflare). Country → tier map lives in `ppp.ts`. Missing tier plan IDs fall back to Tier 1 for both display and checkout. Existing subscribers are never repriced.
