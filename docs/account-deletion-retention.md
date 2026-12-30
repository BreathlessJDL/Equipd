# Equipd Ltd account closure and retention schedule

Owner-approved retention policy. Accounts with paid or refunded sales, or evidence of a completed sale or payout, go to support before closure. Support verifies the requester and the status of outstanding payments, reviews reporting evidence with Finance, and records the disposition before any removal. Do not bypass the guard or remove payment references to allow a request through. The website closes accounts. It does not run a timed purge. Linked records remain personal data even when the public name changes. Keep access to retained information limited to the people who need it for the stated purpose.

## Operating procedure

- Equipd Support owns requests sent to support@equipd.co.uk, including social login, inaccessible accounts and requests blocked by an order. Record receipt, verify identity proportionately, review the scope and normally respond within one month. If a lawful extension is needed, explain it within that month. A blocked self-service action must not end the erasure review.
- Remove what is no longer needed. Tell the requester what was removed, what remains, the reason, the review date and how to complain to the ICO or seek a judicial remedy. Notify recipients where required and review processor copies. Do not request account passwords by email.
- Record the lawful basis, necessary fields, owner, trigger and deadline for each exception. Document any applicable legal obligation or specific legal claim. Assess legitimate interests and objections individually. A general possibility of fraud does not justify indefinite retention.
- Finance must confirm applicable marketplace reporting duties and where required seller and payment records are kept before enabling deletion. Ensure those records survive profile and Auth changes. Never rely on the public profile as the only copy. Keep only required fields in restricted records.
- Support reviews closures and pending files weekly, and outstanding holds and due records monthly. These are proposed manual responsibilities, not scheduled jobs. Record the decision without copying message text, photos or credentials. At expiry remove or irreversibly anonymise unnecessary fields and record completion. A legal hold needs a reason and a next review date. Apply the longest applicable deadline only to shared required fields.
- Restrict backup copies from normal use until rotation. Before reopening restored data, reconcile closure events since the backup and reapply erasure, suspensions and storage cleanup. Confirm provider backup periods before launch.

## Record schedule

| Records | Automatic closure behaviour | Retention and manual review |
|---|---|---|
| Profile and login | Hide public identity, clear profile location and avatar, replace login email, lock account and revoke sessions. Linked social accounts require support. | Remove remaining identity data on review. Retain only a pseudonymous link while needed to preserve dependent records. Never cascade-delete orders. Review social identity unlinking and revocation with support. |
| Ordinary enquiries | Redact outgoing message bodies, offer notes and matching message previews, remove own notifications and eligible unshared private attachments. | At closure. No blanket chat period. Other participants’ messages and system events remain. Review any residual identifying material on request. |
| Listings, saved items and wanted requests | Archive eligible listings and requests, clear wanted contact and location, remove saves and eligible unsold media. | Check residual descriptions, photos, cached copies and any separate training copies for personal data at closure. Preserve only evidence still needed. |
| Company accounts, fees, payments and payouts | Transaction records remain linked. | Finance retains required accounting records six years from the end of the last company financial year to which they relate. Extend only where required, for example an ongoing HMRC check. Keep Connect references only for necessary reconciliation or reporting. |
| Platform seller reporting | No separate reporting archive is created by this migration. | If applicable, retain required seller due diligence and reporting evidence for five years after the end of the relevant reportable period. Check every period the information relates to. |
| Handover details, messages, reports, delivery evidence, refunds, chargebacks and support | Protected threads and order evidence remain. Unresolved transactions and unverifiable Stripe status block self-service. | Review at closure and again on resolution. Remove unnecessary contact details promptly. Record the specific remaining claim or payment deadline. Do not apply accounting periods to whole conversations or photographs. |
| Reviews and free text | Reviews remain associated with the account ID. | Check public content for personal information. Redact identifying text where appropriate. Review continued need when the associated order is reviewed. |
| Closure events | A restricted event tracks completion and failures. | Keep minimum proof while needed for accountability, cleanup and backup reconciliation. Review once those purposes end and at each monthly review. No automatic six-year rule. |

## Policy references

- [ICO guidance on erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/)
- [ICO storage limitation](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-protection-principles/a-guide-to-the-data-protection-principles/storage-limitation/)
- [Company accounting records](https://www.gov.uk/running-a-limited-company/company-and-accounting-records)
- [HMRC digital platform record keeping](https://www.gov.uk/hmrc-internal-manuals/international-exchange-of-information/ieim902240)

## What we deliberately do not do

- Do not `auth.admin.deleteUser()` — `profiles.id` references Auth and orders cascade.
- Do not delete Stripe PaymentIntents, charges, transfers or Connect accounts from Stripe while money movement exists.
- Do not delete message attachments or order evidence because a Storage cleanup failed.
- Do not hide historic orders from the remaining counterparty or from admin.

## Retry

If the marketplace profile closes before identity or storage cleanup finishes, it stays suspended. Session revocation, Auth locking and eligible media cleanup each get one retry for an interruption. Persistent failures leave a pending audit record for support. Do not repeat the customer request. Follow the recovery steps below.

## Website rollout and recovery

Keep both flags off until review. Apply the account closure migration after the two 20261030 migrations in a test project, deploy request-account-deletion there and set ACCOUNT_DELETION_ENABLED=true for that function. Build the test website with VITE_ACCOUNT_DELETION_ENABLED=true. Repeat password, impersonation, order, recent rename, Stripe test-mode dispute, sign-out and file checks. Confirm support coverage and review this retention schedule before release.

Enable the server before the client. Disable the server flag first to stop new requests. Never reverse an existing closure to roll back the UI. A profile closure and its event commit together. Auth and Storage run afterwards. Inspect incomplete work with:

```sql
select user_id, completed_at, storage_cleanup
from public.account_deletion_events
where storage_cleanup @> '{"pending":true}'::jsonb;
```

Investigate pending rows in a restricted administrator session. Check the Auth ban, replacement email and revoked sessions first. If incomplete, disable sign-in and escalate to the Auth administrator. Recheck eligible objects using list_account_media_cleanup_targets and confirm ownership and absence of order evidence before retrying individual failed objects. Check pending enquiryPaths separately against the private message-attachments bucket and verify that no retained message references each object before retrying. Record the verified result using record_account_media_cleanup. Do not ask a locked-out user to resubmit. No scheduled purge or background retry is enabled.
