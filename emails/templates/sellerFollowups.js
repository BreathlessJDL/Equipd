import { followupContent } from '../../supabase/functions/_shared/sellerFollowups.js'
import { EMAIL_TEMPLATE_REQUIRED_FIELDS, getTemplateEnvVarName } from '../../supabase/functions/_shared/emailTemplateConfig.js'
import { htmlToPlainText, layoutDefaults, sendGridPlainTextFooter } from './shared.js'

/** @returns {import('./types.js').EmailTemplateDefinition} */
function followupTemplate(key, label, description, copy) {
  // Both enquiry stages share the design and body. The job supplies the subject.
  const job = { template: key, stage: 24, thread: 'conv_preview_1' }
  return {
    key,
    label,
    description,
    sendGridEnvVar: getTemplateEnvVarName(key),
    layout: 'seller-followup',
    copy,
    contentFields: [],
    requiredFields: EMAIL_TEMPLATE_REQUIRED_FIELDS[key],
    buildPreviewData(baseUrl) {
      return layoutDefaults(baseUrl, followupContent(job, baseUrl))
    },
    buildSendGridPlainText() {
      return `{{title}}
{{subtitle}}

Hi,

${htmlToPlainText(copy.intro)}

${copy.heading}
${copy.label}
${copy.detail}
${copy.highlightLabel}
${copy.highlight}

${copy.closing}

Thanks,
The Equipd Team

{{cta_text}}: {{cta_url}}

{{secondary_text}}: {{secondary_url}}

${sendGridPlainTextFooter()}`
    },
  }
}

export const sellerEnquiryReminderTemplate = followupTemplate(
  'seller_enquiry_reminder',
  'Conversation reminder',
  'Remind the recipient of an unanswered message or offer after 24 and 72 hours.',
  {
    intro: 'Just a quick reminder about your conversation on <strong>Equipd</strong>.',
    heading: 'Your conversation',
    label: 'Status',
    detail: 'Awaiting your response',
    highlightLabel: 'What to do next',
    highlight: 'Open your conversation to reply or review an offer.',
    closing: 'If you’re no longer interested, a quick message lets the other person know.',
  },
)

export const listingAvailabilityCheckTemplate = followupTemplate(
  'listing_availability_check',
  'Listing availability check',
  'Ask sellers to check older listings in My listings.',
  {
    intro: 'Please check that the equipment you have listed on <strong>Equipd</strong> is still for sale.',
    heading: 'Review your listings',
    label: 'Still for sale?',
    detail: 'Select “Still available” beside each item you can still sell.',
    highlightLabel: 'Sold or no longer available?',
    highlight: 'Select “Sold elsewhere or remove” to open the listing and update its status.',
    closing: 'Keeping your listings up to date helps buyers find equipment they can buy.',
  },
)
