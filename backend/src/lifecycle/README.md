# Lifecycle email

What gets people from a first visit to a paid month, and keeps them. Member and reader email is off until `LIFECYCLE_EMAILS_ENABLED=1`. Confirmation and account links always go out, because people ask for them, and so do your weekly numbers.

| Email | Who gets it | When | Sent by |
|---|---|---|---|
| Confirm your address | Anyone who enters an email | At once | `POST /api/public/subscribe` |
| Weekly filings | Confirmed readers | Weekly, their investors and stocks first | `weekly` |
| Follow alert | Paying members | Minutes after a filing by an investor, or in a stock, on their list is stored | `follow-alerts` |
| Payment failed, trial ending | The member concerned | When Whop reports it | Billing webhook |
| Win-back | Members who left | 7 and 30 days after access ends | `win-back` |

Run them from cron with `backend/scripts/run-lifecycle.sh <job>`. The cron lines are at the top of that file.

## Rules

- `email_sends` holds one row per message, so running a job twice never sends twice.
- Bulk mail stops at `EMAIL_DAILY_CAP` a day. Whoever is left gets theirs on the next run.
- Weekly and win-back email need `MAIL_POSTAL_ADDRESS` and always carry a one-click unsubscribe. Leaving is permanent (`email_suppressions`) unless the person confirms again.
- Free readers never get anything newer than `PUBLIC_DELAY_HOURS`.

## Your numbers

Your daily report (`backend/scripts/run-attribution-report.sh`) shows yesterday, the last 7 days and the last 30. The 7-day part has visits, confirmed emails, trials, first payments, how many buyers are still paying after a month, which sites send people who pay (ChatGPT and other AI tools count separately), and what new members say when asked how they heard about us. A step with no data says so and does not show 0%.

## Tests

They need a throwaway local Postgres and refuse any other host:

```bash
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/ml_test npm run test:integration --prefix backend
```
