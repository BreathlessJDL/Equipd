import { followupContent } from '../../supabase/functions/_shared/sellerFollowups.js'
import { EMAIL_TEMPLATE_REQUIRED_FIELDS, getTemplateEnvVarName } from '../../supabase/functions/_shared/emailTemplateConfig.js'
import { htmlToPlainText, layoutDefaults, sendGridPlainTextFooter } from './shared.js'

/** @returns {import('./types.js').EmailTemplateDefinition} */
function followupTemplate(key, label, description) {
  // Both enquiry stages share the design and body. The job supplies the subject.
  const job = { template: key, stage: 24, thread: 'conv_preview_1' }
  return {
    key,
    label,
    description,
    sendGridEnvVar: getTemplateEnvVarName(key),
    contentFields: [],
    requiredFields: EMAIL_TEMPLATE_REQUIRED_FIELDS[key],
    buildPreviewData(baseUrl) {
      return layoutDefaults(baseUrl, followupContent(job, baseUrl))
    },
    buildSendGridPlainText() {
      return `{{title}}
{{subtitle}}

${htmlToPlainText(followupContent(job, '{{base_url}}').body)}

{{cta_text}}: {{cta_url}}

{{secondary_text}}: {{secondary_url}}

${sendGridPlainTextFooter()}`
    },
  }
}

export const sellerEnquiryReminderTemplate = followupTemplate(
  'seller_enquiry_reminder',
  'Seller enquiry reminder',
  'Remind sellers about unanswered enquiries after 24 and 72 hours.',
)

export const listingAvailabilityCheckTemplate = followupTemplate(
  'listing_availability_check',
  'Listing availability check',
  'Ask sellers to check older listings in My listings.',
)
