# Marketplace email delivery monitoring

Local implementation only. No provider settings are changed by the code.

## Reading the report

Run in an authorised SQL editor. Use a start time on or after activation. Historical emails have no correlation argument. The report includes both directions of message notifications, buyer offers and counteroffers. It counts notifications, not unique people.

```sql
select template_key, send_status, delivery_status, count(*) as notifications,
       count(*) filter (
         where send_status = 'sent' and delivery_status in ('unknown','processed','deferred')
           and sent_at < now() - interval '24 hours'
       ) as unresolved_over_24h
from public.marketplace_email_delivery
where created_at >= now() - interval '7 days'
group by template_key, send_status, delivery_status
order by 1, 2, 3;
```

- Sent means the SendGrid API accepted the request. Delivered means the receiving server accepted it. Neither establishes inbox placement or reading.
- Unknown means no matching event has arrived. Check the webhook and Edge Function response codes if many remain unknown. Processed and deferred may resolve later. The 24-hour flag is a review threshold only.
- Inspect bounce, blocked and dropped events in SendGrid promptly. Do not automatically resend. Use the existing log ID to find the provider message ID internally.
- The latest terminal outcome wins over interim updates. Identical event IDs are ignored. Evidence is per log row, so retries reusing the same row share a history. Deleting the original row removes associated evidence.
- The event table stores event ID, email log ID, outcome and timestamps only. Keep raw request logging off. No opens or clicks are collected.

## Activation after approval

1. Apply only `20261227150000_sendgrid_delivery.sql` to staging. Verify service-only permissions.
2. Deploy `sendgrid-delivery` with the supplied configuration. The public POST endpoint requires SendGrid signature verification in place of a Supabase user JWT. Use the target project's `/functions/v1/sendgrid-delivery` URL.
3. Configure a signed SendGrid Event Webhook for processed, deferred, delivered, bounced and dropped events. Set the base64 verification key in Supabase Edge secrets as `SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY`. No client environment variables. Enable the webhook after the key is configured.
4. Deploy the updated `send-marketplace-email` sender. The opaque log UUID travels as `equipd_email_log_id` in personalisation custom arguments. Unrelated mail and generic provider test events lacking this argument are ignored. No existing log status is altered by the webhook.
5. Validate signed provider requests and matching outcomes with controlled staging recipients before any production rollout. An unsigned request should fail. A valid batch returns 204 and database failure returns 503 for retry. Check matching rows as well as HTTP responses.
6. To pause monitoring, disable the provider webhook. The send path does not depend on the receiver or delivery tables.

## Local tests

Run `npm run test:sendgrid-delivery`. For the isolated SQL checks, pass the path to an installed PGlite ESM entry point as a positional argument after `--` (tested with @electric-sql/pglite 0.3.14). The fixture creates an in-memory database with a minimal email log and simulated Supabase roles. No Supabase connection or live email is needed.

[SendGrid webhook security](https://www.twilio.com/docs/sendgrid/for-developers/tracking-events/getting-started-event-webhook-security-features) · [Event reference](https://www.twilio.com/docs/sendgrid/for-developers/tracking-events/event)
