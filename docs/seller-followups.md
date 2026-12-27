# Seller follow-ups

Local implementation. No scheduled job is installed by the migration. The worker ignores request bodies and requires a POST with the existing cron bearer secret.

## Behaviour to review

- Start the clock at the first buyer text or pending buyer offer. Send at most one reminder per conversation at 24 hours and one final reminder at 72 hours. Skip the first stage if already past 72 hours. Stop after seven days. Exclude enquiries before SELLER_FOLLOWUPS_START_AT.
- Skip any thread with a seller text, counteroffer, resolved offer or matching order. Subsequent messages in an already answered conversation do not restart reminders.
- Exclude imported, hidden, test and reserved stock, admin and official accounts, suspended and deleting participants. Only confirmed, unbanned seller email addresses can receive a send.
- Include existing active stock 30 days after publication or last confirmation. Send one review link per seller at most every 30 days. The authenticated My listings review shows all eligible items oldest first. It never automatically changes stock or visibility. Sold and removal actions go through existing edit controls.
- Prioritise unanswered enquiries and reserve at most one follow-up per seller in a rolling 24 hours. Busy sellers may receive delayed or fewer reminders. No catch-up burst for a single seller.
- A fresh eligibility check and a unique log claim precede dispatch. A reply during the network send can still cross an email. Inspect pending or failed claims before any manual retry. A sent status means provider acceptance. Check marketplace_email_delivery for delivery evidence.

## Local checks

Run node scripts/test-availability-review.mjs with Chrome installed. Run node scripts/test-seller-followups.mjs and node scripts/test-sendgrid-delivery.mjs with the path to @electric-sql/pglite/dist/index.js as the first argument for the isolated SQL suites. Without that argument only the mocked checks run.

## Activation after approval only

1. Apply 20261227200000_seller_followups.sql after the SendGrid delivery and QA visibility migrations in staging. Verify role grants and compare counts with expected sellers. Use the intended activation timestamp below. Only the service role or database operator can inspect the queue.
2. Deploy the My listings UI and seller-followups function with SELLER_FOLLOWUPS_ENABLED unset. Verify both links with signed-out and signed-in staging accounts. Check that existing SendGrid suppression settings cover these templates.
3. Use emails/dist/master.html with the existing dynamic fields and subject for SENDGRID_TEMPLATE_SELLER_ENQUIRY_REMINDER and SENDGRID_TEMPLATE_LISTING_AVAILABILITY_CHECK. Check APP_BASE_URL, CRON_SECRET, SENDGRID_API_KEY and SENDGRID_FROM_EMAIL. The worker requires EMAIL_DRY_RUN explicitly false. Do not disable global dry-run for unrelated mail to test this job.
4. Set SELLER_FOLLOWUPS_START_AT to an explicit UTC activation instant. Preview counts with the same timestamp. Older listings can qualify immediately even though old enquiries cannot.
5. Only after approval, configure Supabase Cron to POST hourly to the function with an empty JSON object and Authorization Bearer header. Store the full function URL and secret in Vault under seller_followups_url and seller_followups_secret respectively. Example for the SQL scheduler below. Set SELLER_FOLLOWUPS_ENABLED=true last. Each invocation handles up to 25 sellers.
6. Monitor cron responses and the two template keys in marketplace_email_delivery. To stop future sends disable the flag and pause the cron job. Preserve audit records.

```sql
select template, stage, count(*)
from public.due_seller_followups(now()) -- substitute the proposed fixed start instant
group by template, stage;

-- Optional activation step only
select cron.schedule('equipd-seller-followups', '12 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='seller_followups_url'),
    headers := jsonb_build_object('Content-Type','application/json','Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='seller_followups_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 90000
  );
$job$);
```
