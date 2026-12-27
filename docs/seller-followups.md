# Conversation reminders and seller availability checks

Local implementation. No scheduled job is installed by the migration. The worker ignores request bodies and requires a POST with the existing cron bearer secret.

## Behaviour to review

- Remind only the recipient of the latest unanswered text or pending offer, including counteroffers. Consecutive messages from one person share a clock. A reply switches the recipient and starts a new clock. System events do not count. Reading alone does not stop a reminder.
- Send at most once at 24 hours and once at 72 hours for each unanswered turn. Skip the first stage after 72 hours and stop after seven days. Exclude turns before SELLER_FOLLOWUPS_START_AT. Resolved offers close prior turns. Skip threads with matching orders.
- Exclude imported, hidden, test and reserved stock, admin and official accounts, suspended and deleting participants. Only confirmed, unbanned recipient email addresses can receive a send.
- Include existing active stock 30 days after publication or last confirmation. Send one review link per seller at most every 30 days. The authenticated My listings review shows all eligible items oldest first. It never automatically changes stock or visibility. Sold and removal actions go through existing edit controls.
- Prioritise unanswered enquiries and reserve at most one follow-up per recipient in a rolling 24 hours. Busy sellers may receive delayed or fewer reminders. No catch-up burst for a single seller.
- A fresh eligibility check and a unique log claim precede dispatch. A reply during the network send can still cross an email. Inspect pending or failed claims before any manual retry. A sent status means provider acceptance. Check marketplace_email_delivery for delivery evidence.

## Staged rollout (proposed, disabled)

Keep SELLER_FOLLOWUPS_ENABLED unset until approval. Both channels also default off.
Each enabled channel requires its own fixed UTC start and positive integer limits.

| Channel | Switch | Start | UK calendar day cap | Cumulative cap |
| --- | --- | --- | --- | --- |
| Conversation | ENQUIRY_REMINDERS_ENABLED | SELLER_FOLLOWUPS_START_AT | ENQUIRY_DAILY_LIMIT | Existing 24/72-hour rules |
| Availability | AVAILABILITY_CHECKS_ENABLED | AVAILABILITY_START_AT | AVAILABILITY_DAILY_LIMIT | AVAILABILITY_TOTAL_LIMIT |

Only literal true enables a switch. Leave an unused channel off. Keep the availability start fixed across waves. Changing it resets the cumulative counting window. Every reservation counts, even if skipped, failed or pending. The database serialises claims across workers. Disabling a channel stops future runs, not an in-flight send.

For the first approved pilot set both availability limits to 10. Pause for at least 72 hours after the last send. Hold the wider rollout until the app and its download links are live and the pilot is reviewed. Increase the cumulative limit by each approved wave without resetting the start. Recheck eligibility and provider suppressions before each wave. Stop on unexpected failures, bounces, complaints or missing delivery evidence.

Availability waits seven days after a sent or pending logged email. Rank due stock by buyer messages/offers within 90 days, then saves within 30 days, multiple due items, recent activity and oldest due date. Signals exclude self, admin, official, suspended and deleting accounts. They are indicators, not proof of genuine demand. Conversations have first priority when enabled.

Read-only service-role preview for an availability-only pilot (replace now() with the same fixed availability start used by the worker for monitoring).

```sql
select public.followup_report(null, 0, 10, now(), 10);
```

Arguments in order are enquiry start, enquiry daily limit, availability daily limit, availability start and availability cumulative limit. Zero disables that channel in the preview. The report shows the next run before auth and provider checks, claims, send and delivery outcomes and distinct sellers/listings confirmed within 72 hours of a send. Only the latest confirmation per listing is stored. Review promptly. These counts show timing, not attribution.

## Local checks

Run node scripts/test-availability-review.mjs with Chrome installed. Run node scripts/test-seller-followups.mjs and node scripts/test-sendgrid-delivery.mjs with the path to @electric-sql/pglite/dist/index.js as the first argument for the isolated SQL suites. Without that argument only the mocked checks run.

## Activation after approval only

1. Apply 20261227200000_seller_followups.sql, 20261227210000_two_way_enquiry_reminders.sql and 20261227220000_followup_rollout.sql after the SendGrid delivery and QA visibility migrations in staging. Verify role grants and compare counts with expected sellers. Use the intended activation timestamp below. Only the service role or database operator can inspect the queue.
2. Deploy the My listings UI and seller-followups function with SELLER_FOLLOWUPS_ENABLED unset. Verify both links with signed-out and signed-in staging accounts. Check that existing SendGrid suppression settings cover these templates.
3. Use the generated emails/sendgrid/seller_enquiry_reminder and listing_availability_check HTML and plain-text files with subject {{{subject}}} for SENDGRID_TEMPLATE_SELLER_ENQUIRY_REMINDER and SENDGRID_TEMPLATE_LISTING_AVAILABILITY_CHECK. Check APP_BASE_URL, CRON_SECRET, SENDGRID_API_KEY and SENDGRID_FROM_EMAIL. The worker requires EMAIL_DRY_RUN explicitly false. Do not disable global dry-run for unrelated mail to test this job.
4. Configure only the approved channel flags, timestamps and caps above. Preview with followup_report. Keep the global switch off while verifying settings.
5. Only after approval, configure Supabase Cron to POST hourly to the function with an empty JSON object and Authorization Bearer header. Store the full function URL and secret in Vault under seller_followups_url and seller_followups_secret respectively. Example for the SQL scheduler below. Set SELLER_FOLLOWUPS_ENABLED=true last. Each invocation handles up to 25 recipients.
6. Monitor cron responses and the two template keys in marketplace_email_delivery. To stop future sends disable the flag and pause the cron job. Preserve audit records.

```sql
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
