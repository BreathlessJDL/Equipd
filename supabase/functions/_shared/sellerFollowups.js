import { appUrl } from './emailFormatting.js'
import { layoutFields } from './marketplaceEmailCore.js'

export function followupContent(job, baseUrl) {
  if (job.template === 'listing_availability_check') {
    return layoutFields(baseUrl, {
      subject: 'Is your equipment still available?',
      preheader: 'Please check your older listings on Equipd.',
      title: 'Is your equipment still available?',
      subtitle: 'Help buyers find equipment they can buy.',
      body: '<p>Confirm which items are still available in My listings. If an item has sold elsewhere or is no longer for sale, use its listing controls to update it.</p>',
      cta_text: 'Review my listings',
      cta_url: appUrl(baseUrl, '/my-listings?review=availability'),
    })
  }
  if (job.template !== 'seller_enquiry_reminder' || !job.thread || ![24, 72].includes(job.stage)) {
    throw new Error('Unexpected follow-up')
  }
  return layoutFields(baseUrl, {
    subject: job.stage === 72 ? 'Final reminder about your Equipd conversation' : 'Someone is waiting for your reply',
    preheader: 'Check your messages and offers on Equipd.',
    title: 'Someone is waiting for your reply',
    subtitle: 'You have a message or offer on Equipd.',
    body: '<p>Open your conversation to reply or review an offer. If you’re no longer interested, a quick message lets the other person know.</p>',
    cta_text: 'View conversation',
    cta_url: appUrl(baseUrl, '/messages/' + job.thread),
  })
}

export async function runFollowups(admin, env, send) {
  if (env('SELLER_FOLLOWUPS_ENABLED') !== 'true' || env('EMAIL_DRY_RUN') !== 'false') {
    return { disabled: true }
  }
  const enquiries = env('ENQUIRY_REMINDERS_ENABLED') === 'true'
  const availability = env('AVAILABILITY_CHECKS_ENABLED') === 'true'
  if (!enquiries && !availability) return { disabled: true }

  const limit = key => {
    const value = env(key)
    if (!/^[1-9]\d*$/.test(value) || Number(value) > 2147483647) throw new Error('Invalid ' + key)
    return Number(value)
  }
  const args = {
    p_start_at: enquiries ? new Date(env('SELLER_FOLLOWUPS_START_AT')).toISOString() : null,
    p_enquiries: enquiries ? limit('ENQUIRY_DAILY_LIMIT') : 0,
    p_availability: availability ? limit('AVAILABILITY_DAILY_LIMIT') : 0,
    p_since: availability ? new Date(env('AVAILABILITY_START_AT')).toISOString() : null,
    p_total: availability ? limit('AVAILABILITY_TOTAL_LIMIT') : 0,
  }
  if (!env('SENDGRID_API_KEY') || !env('SENDGRID_FROM_EMAIL') ||
      (enquiries && !env('SENDGRID_TEMPLATE_SELLER_ENQUIRY_REMINDER')) ||
      (availability && !env('SENDGRID_TEMPLATE_LISTING_AVAILABILITY_CHECK'))) {
    throw new Error('Missing follow-up configuration')
  }

  const base = env('APP_BASE_URL') || env('EQUIPD_APP_URL') || 'https://www.equipd.co.uk'
  const { data, error } = await admin.rpc('followup_queue', args)
  if (error) throw error
  const counts = { sent: 0, skipped: 0, failed: 0 }
  for (const job of data) {
    if (job.template === 'listing_availability_check' ? !availability : !enquiries) continue
    const dynamicData = followupContent(job, base)
    const user = await admin.auth.admin.getUserById(job.recipient)
    if (user.error) throw user.error
    const account = user.data?.user
    const claim = await admin.rpc('claim_queued_followup', {
      ...args, p_recipient: job.recipient, p_key: job.job_key,
    })
    if (claim.error) throw claim.error
    if (!claim.data) {
      counts.skipped++
      continue
    }
    let status = 'skipped'
    let messageId = null
    if (account?.email_confirmed_at && account.email && !account.deleted_at &&
        !(Date.parse(account.banned_until) > Date.now())) {
      try {
        const result = await send({ to: account.email, templateKey: job.template, dynamicData, emailLogId: claim.data })
        status = result.dryRun ? 'skipped' : result.ok ? 'sent' : 'failed'
        messageId = result.messageId ?? null
      } catch {
        status = 'failed'
      }
    }
    const now = new Date().toISOString()
    const logged = await admin.from('transactional_email_log').update({
      status, provider_message_id: messageId,
      sent_at: status === 'sent' ? now : null,
      failed_at: status === 'failed' ? now : null,
      error_message: status === 'failed' ? 'Check provider before retrying' : null,
    }).eq('id', claim.data)
    if (logged.error) throw logged.error
    counts[status]++
  }
  return counts
}
