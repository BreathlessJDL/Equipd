export const MARKETPLACE_MESSAGE_BLOCK_MESSAGE =
  "For everyone's safety, please keep communication and payments on Equipd. Collection details are shared securely after payment."

export const MARKETPLACE_MESSAGE_PHONE_BLOCK_MESSAGE =
  'Please keep contact details on Equipd until payment is confirmed. Once this order is paid, you can share phone numbers, emails and collection or delivery details in this conversation.'

export const MARKETPLACE_MESSAGE_PAYMENT_CONTACT_NOTE =
  'Payment confirmed. You can now exchange contact details to arrange collection or delivery.'

export const MARKETPLACE_MESSAGE_SAFETY_NOTE =
  'Stay safe on Equipd. Keep payments on Equipd. Equipd will never contact you through a standard user conversation asking you to scan a QR code, make a bank transfer, or pay a fee to verify your account.'

export const MARKETPLACE_CONVERSATION_SAFETY_TITLE = 'Stay safe on Equipd'

export const MARKETPLACE_CONVERSATION_SAFETY_NOTE =
  'Be cautious of suspicious messages, links or requests for personal information. Equipd will never ask you to make payments through messages. Report anything suspicious and keep transactions within Equipd.'

export const MESSAGE_CONTEXT_MAX_RECENT_MESSAGES = 5
export const MESSAGE_CONTEXT_WINDOW_MINUTES = 10

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i
const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s]+/i
const DOMAIN_PATH_PATTERN =
  /\b(?:[a-z0-9-]+\.)+(?:com|co\.uk|net|org|io|me|app)(?:\/[^\s]*)?\b/i
const PHONE_PATTERN = /(?:\+?\d[\d\s().-]{7,}\d)/i
// Keep these in sync with marketplace_message_is_blocked. Bare "number"
// is common in model, serial and quantity questions.
const PHONE_REQUEST_PATTERNS = [
  /\b(?:phone|mobile|telephone|contact|whatsapp)\s*(?:number|no|num)\b/i,
  /\b(?:your|ur|my)\s+(?:number|digits|num|no)\b(?!\s+(?:of|one|1)\b)/i,
  /\b(?:your|ur|my)\s+mobile\b(?!\s+(?:phone\s+)?(?:app|holder|stand|device|data|site|signal|screen)\b)/i,
  /\b(?:(?:call|ring|phone|text)\s+(?:me|you)|give\s+(?:me|you)\s+a\s+(?:call|ring))\b/i,
  /\bnumber\s+(?:to|i\s+can|can\s+i)\s+(?:call|ring|text|reach|contact)\b/i,
  /\b(?:send|share|give|have|get|take)\s+(?:me\s+)?(?:your|ur)\s+phone\b(?!\s+(?:holder|stand|screen|charger)\b)/i,
  /\b(?:can|could|may)\s+i\s+(?:have|get|take)\s+a\s+number\b(?!\s+of\b)/i,
]

export function shouldShowPhoneReminder(body, contactExchangeAllowed) {
  return !contactExchangeAllowed &&
    (PHONE_PATTERN.test(body) || PHONE_REQUEST_PATTERNS.some(pattern => pattern.test(body)))
}
const SOCIAL_HANDLE_PATTERN = /(?:^|\s)@[A-Za-z0-9._]{2,}\b/

const UK_POSTCODE_PATTERN =
  /\b(?:GIR\s?0AA|[A-Z]{1,2}\d{1,2}[A-Z]?(?:\s+\d[A-Z]{2}|\d[A-Z]{2}))\b/i

const STREET_ADDRESS_PATTERN = new RegExp(
  String.raw`\b(?:` +
    String.raw`(?:flat|unit|apartment)\s+\d+[A-Za-z]?(?:\s*,\s*|\s+)\d+` +
    String.raw`|unit\s+\d+[A-Za-z]?\s*(?:,?\s*)?(?:industrial\s+estate|business\s+park)` +
    String.raw`|(?:unit\s+\d+[A-Za-z]?\s*,?\s*)?(?:industrial\s+estate|business\s+park)` +
    String.raw`|\d+[A-Za-z]?\s+(?:[\w'-]+\s+)*(?:road|avenue|crescent|terrace|high\s+street)\b` +
    String.raw`|\d+[A-Za-z]?\s+(?:[\w'-]+\s+)+street\b` +
    String.raw`|\d+[A-Za-z]?\s+(?:[\w'-]+\s+)+(?:lane|drive|close|court|way|place)\b` +
    String.raw`|\d+[A-Za-z]?\s+(?:[\w'-]+\s+)+(?:rd|st|ave|dr|ln)\b` +
    String.raw`)`,
  'i',
)

const MEASUREMENT_PATTERN =
  /\b\d+(?:\.\d+)?\s*(?:kg|kgs|kilograms?|cm|mm|m|metres?|meters?|miles?|mi|hours?|hrs?|hr)\b/i

const PRICE_NEGOTIATION_PATTERN =
  /\b(?:would you take|would you accept|can you do|could you do|i can offer|my offer|best price|lower the price|lower price|too low|accept|offer|price|£|\bpounds?\b|\bquid\b)\b/i

const STREET_ADDRESS_KEYWORD_PATTERN =
  /\b(?:road|street|high\s+street|avenue|lane|drive|close|court|way|place|terrace|crescent|industrial\s+estate|business\s+park|\brd\b|\bst\b|\bave\b|\bdr\b|\bln\b)\b/i

const SUSPICIOUS_ADDRESS_INTENT_PATTERN =
  /\b(?:address\s+is|postcode\s+is|my\s+postcode|pick\s+up\s+from|collect\s+from|collect\s+at|come\s+to\s+mine|come\s+to\s+my\s+(?:house|home|address|place)|my\s+house|my\s+home|send\s+my\s+address|i['’]ll\s+send\s+my\s+address)\b/i

const BLOCK_RULES = [
  { type: 'email', pattern: EMAIL_PATTERN },
  { type: 'url', pattern: URL_PATTERN },
  { type: 'url', pattern: DOMAIN_PATH_PATTERN },
  { type: 'phone', pattern: PHONE_PATTERN },
  { type: 'social_handle', pattern: SOCIAL_HANDLE_PATTERN },
  { type: 'whatsapp', pattern: /\bwhatsapp\b/i },
  { type: 'whatsapp_request', pattern: /\bwhatsapp\s+me\b/i },
  {
    type: 'social_platform',
    pattern:
      /\b(?:telegram|signal|instagram|insta|facebook|fb|snapchat|tiktok|twitter|discord)\b/i,
  },
  {
    type: 'contact_request',
    pattern:
      /\b(?:email me|message me on|contact me on|add me on|dm me|reach me on)\b/i,
  },
  ...PHONE_REQUEST_PATTERNS.map(pattern => ({ type: 'phone_request', pattern })),
  {
    type: 'off_platform_payment',
    pattern: /\b(?:pay outside equipd|pay off platform|outside equipd|off platform|direct payment)\b/i,
  },
  {
    type: 'bank_transfer',
    pattern: /\b(?:bank transfer|wire transfer|sort code|account number|bacs|faster payment)\b/i,
  },
  {
    type: 'cash_payment',
    pattern: /\b(?:cash on collection|pay cash|pay in cash|cash payment|cash instead|can i pay cash)\b/i,
  },
  {
    type: 'cash_payment',
    pattern: /\b(?:£\s*[\d,]+(?:\.\d{1,2})?|[\d,]+(?:\.\d{1,2})?)\s+cash\b/i,
  },
  { type: 'cash_payment', pattern: /\b(?:cash only|cash in hand)\b/i },
  { type: 'off_platform_payment', pattern: /\b(?:paypal(?:\.me)?|venmo)\b/i },
  { type: 'uk_postcode', pattern: UK_POSTCODE_PATTERN },
  { type: 'street_address', pattern: STREET_ADDRESS_PATTERN },
  {
    type: 'collection_location',
    pattern: /\bcollect\s+from\s+my\s+(?:house|home|address|place)\b/i,
  },
  {
    type: 'collection_location',
    pattern: /\bcome\s+to\s+my\s+(?:house|home|address|place)\b/i,
  },
  {
    type: 'collection_location',
    pattern: /\b(?:i['’]ll|i will)\s+send\s+(?:you\s+)?my\s+address\b/i,
  },
  {
    type: 'collection_location',
    pattern: /\bmeet\s+(?:at|me\s+at)\s+my\s+(?:house|home|address|place)\b/i,
  },
  { type: 'collection_location', pattern: /\bpick\s+up\s+from\b/i },
  { type: 'collection_location', pattern: /\bcollect\s+at\b/i },
  { type: 'collection_location', pattern: /\bmy\s+postcode\s+is\b/i },
  { type: 'collection_location', pattern: /\b(?:my\s+)?address\s+is\b/i },
]

const POST_PAYMENT_CONTACT_RULE_TYPES = new Set([
  'phone',
  'phone_request',
  'email',
  'uk_postcode',
  'street_address',
  'collection_location',
  'contact_request',
])

export function isPhoneExchangeBlockReason(reason) {
  return isPostPaymentContactBlockReason(reason)
}

export function isPostPaymentContactBlockReason(reason) {
  return POST_PAYMENT_CONTACT_RULE_TYPES.has(reason)
}

function resolveAllowPostPaymentContact(options = {}) {
  return Boolean(options.allowPostPaymentContact ?? options.allowPhoneNumbers)
}

function findBlockedMatch(value, options = {}) {
  const allowPriceNegotiation = options.allowPriceNegotiation !== false
  const allowPostPaymentContact = resolveAllowPostPaymentContact(options)
  const text = value?.trim() ?? ''
  const priceContext = allowPriceNegotiation && hasPriceNegotiationContext(text)
  const hasStreetTerms = containsStreetAddressKeyword(text)
  const suspiciousAddressIntent = hasSuspiciousAddressIntent(text)

  for (const rule of BLOCK_RULES) {
    if (allowPostPaymentContact && POST_PAYMENT_CONTACT_RULE_TYPES.has(rule.type)) continue

    if (priceContext && !hasStreetTerms && !suspiciousAddressIntent) {
      if (rule.type === 'street_address' || rule.type === 'uk_postcode') continue
      if (rule.type === 'collection_location') continue
    }

    const match = text.match(rule.pattern)

    if (match) {
      if (
        allowPostPaymentContact &&
        rule.type === 'url' &&
        isUrlMatchInsideEmail(text, match[0])
      ) {
        continue
      }

      return {
        type: rule.type,
        matchedPattern: match[0],
      }
    }
  }

  return null
}

function isUrlMatchInsideEmail(text, matched) {
  const emails = text.match(new RegExp(EMAIL_PATTERN.source, 'gi')) ?? []
  return emails.some((email) => email.toLowerCase().includes(matched.toLowerCase()))
}

function buildBlockedResult(blocked, context = 'single') {
  return {
    allowed: false,
    ok: false,
    reason: blocked.type,
    matchedPattern: blocked.matchedPattern,
    error: isPostPaymentContactBlockReason(blocked.type)
      ? MARKETPLACE_MESSAGE_PHONE_BLOCK_MESSAGE
      : MARKETPLACE_MESSAGE_BLOCK_MESSAGE,
    context,
  }
}

export function isNormalUserTextMessage(message) {
  if (!message?.body?.trim()) return false

  const type = message?.message_type ?? 'text'
  return type === 'text'
}

export function selectRecentTextMessagesForContext(
  recentMessages = [],
  senderId,
  {
    maxMessages = MESSAGE_CONTEXT_MAX_RECENT_MESSAGES,
    withinMinutes = MESSAGE_CONTEXT_WINDOW_MINUTES,
    now = new Date(),
  } = {},
) {
  if (!senderId) return []

  const cutoffMs = now.getTime() - withinMinutes * 60 * 1000

  return (recentMessages ?? [])
    .filter((message) => {
      if (!isNormalUserTextMessage(message)) return false
      if (message.sender_id !== senderId) return false

      const createdAt = message.created_at ? new Date(message.created_at).getTime() : now.getTime()
      return createdAt >= cutoffMs
    })
    .slice(-maxMessages)
}

function isMeasurementText(text) {
  return MEASUREMENT_PATTERN.test(text?.trim() ?? '')
}

function hasPriceNegotiationIntent(text) {
  return PRICE_NEGOTIATION_PATTERN.test(text?.trim() ?? '')
}

function containsStreetAddressKeyword(text) {
  return STREET_ADDRESS_KEYWORD_PATTERN.test(text?.trim() ?? '')
}

function isPriceAmountText(text) {
  const trimmed = text?.trim() ?? ''
  return (
    /^£[\d,]+(?:\.\d{1,2})?$/.test(trimmed) ||
    /^[\d,]+(?:\.\d{1,2})?(?:\s*(?:pounds?|quid))?$/i.test(trimmed)
  )
}

function hasPriceNegotiationContext(text) {
  const trimmed = text?.trim() ?? ''
  if (!trimmed) return false
  if (/£[\d,]/.test(trimmed)) return true
  if (hasPriceNegotiationIntent(trimmed)) return true
  if (isPriceAmountText(trimmed) && hasPriceNegotiationIntent(trimmed)) return true
  return false
}

function hasRecentPriceNegotiation(recentBodies = []) {
  return recentBodies.some((body) => hasPriceNegotiationContext(body))
}

function shouldAllowPriceNegotiationSequence(recentBodies, currentBody, combined) {
  const priceContext =
    hasPriceNegotiationContext(combined) ||
    hasPriceNegotiationContext(currentBody) ||
    (isPriceAmountText(currentBody) && hasRecentPriceNegotiation(recentBodies))

  if (!priceContext) return false
  if (containsStreetAddressKeyword(combined)) return false
  if (hasSuspiciousAddressIntent(combined)) return false
  return true
}

function isAddressNumberFragment(text) {
  const trimmed = text?.trim() ?? ''
  if (/^£/.test(trimmed)) return false

  return /^(?:\d+[A-Za-z]?|(?:flat|unit|apartment)\s+\d+[A-Za-z]?)$/i.test(trimmed)
}

function isPostcodeOutwardFragment(text) {
  return /^[A-Z]{1,2}\d{1,2}[A-Z]?$/i.test(text?.trim() ?? '')
}

function isPostcodeInwardFragment(text) {
  return /^\d[A-Z]{2}$/i.test(text?.trim() ?? '')
}

function isStreetSuffixFragment(text) {
  const trimmed = text?.trim() ?? ''
  if (!trimmed || isAddressNumberFragment(trimmed)) return false

  return /^(?:[\w'-]+\s+)*(?:road|street|high\s+street|avenue|lane|drive|close|court|way|place|terrace|crescent|industrial\s+estate|business\s+park|rd|st|ave|dr|ln)$/i.test(
    trimmed,
  )
}

function isUnitOrEstateFragment(text) {
  const trimmed = text?.trim() ?? ''
  return /^(?:unit\s+\d+[A-Za-z]?|industrial\s+estate|business\s+park)$/i.test(trimmed)
}

function hasSuspiciousAddressIntent(text) {
  return SUSPICIOUS_ADDRESS_INTENT_PATTERN.test(text?.trim() ?? '')
}

function buildContextCombinations(recentBodies, currentBody) {
  const tail = [...recentBodies, currentBody]
  const combinations = []

  for (let start = 0; start < tail.length; start += 1) {
    for (let end = start + 2; end <= tail.length; end += 1) {
      combinations.push(tail.slice(start, end).join(' '))
    }
  }

  return combinations
}

function validateMessageSequence(recentBodies, currentBody, options = {}) {
  const allowPhoneNumbers = resolveAllowPostPaymentContact(options)
  const combinations = buildContextCombinations(recentBodies, currentBody)

  for (const combined of combinations) {
    if (!shouldShowPhoneReminder(combined, allowPhoneNumbers) &&
        (isMeasurementText(combined) || shouldAllowPriceNegotiationSequence(recentBodies, currentBody, combined))) continue

    const blocked = findBlockedMatch(combined, { allowPhoneNumbers })
    if (blocked) {
      return buildBlockedResult(blocked, 'sequence')
    }
  }

  if (isMeasurementText(currentBody) || allowPhoneNumbers) {
    return null
  }

  const recentIntent = recentBodies.some((body) => hasSuspiciousAddressIntent(body))
  const recentPriceNegotiation = hasRecentPriceNegotiation(recentBodies)

  if (
    isAddressNumberFragment(currentBody) &&
    (recentIntent || hasSuspiciousAddressIntent(currentBody)) &&
    !(isPriceAmountText(currentBody) && recentPriceNegotiation)
  ) {
    return buildBlockedResult(
      { type: 'address_fragment_sequence', matchedPattern: currentBody.trim() },
      'sequence',
    )
  }

  if (recentBodies.length > 0) {
    const previousBody = recentBodies[recentBodies.length - 1]

    if (
      (isPostcodeOutwardFragment(previousBody) && isPostcodeInwardFragment(currentBody)) ||
      (isPostcodeInwardFragment(previousBody) && isPostcodeOutwardFragment(currentBody))
    ) {
      return buildBlockedResult(
        {
          type: 'split_postcode',
          matchedPattern: `${previousBody.trim()} ${currentBody.trim()}`,
        },
        'sequence',
      )
    }

    if (
      (isAddressNumberFragment(previousBody) &&
        (isStreetSuffixFragment(currentBody) || isUnitOrEstateFragment(currentBody))) ||
      (isUnitOrEstateFragment(previousBody) &&
        (isAddressNumberFragment(currentBody) || isStreetSuffixFragment(currentBody)))
    ) {
      const combined = `${previousBody.trim()} ${currentBody.trim()}`
      const blocked = findBlockedMatch(combined, { allowPhoneNumbers })

      if (blocked) {
        return buildBlockedResult(blocked, 'sequence')
      }
    }
  }

  return null
}

export function validateMarketplaceMessage(body, options = {}) {
  const allowPhoneNumbers = resolveAllowPostPaymentContact(options)
  const trimmed = body?.trim() ?? ''

  if (!trimmed) {
    return {
      allowed: false,
      ok: false,
      reason: 'empty',
      matchedPattern: null,
      error: 'Message cannot be empty.',
      context: 'single',
    }
  }

  if (isMeasurementText(trimmed) || hasPriceNegotiationContext(trimmed)) {
    const blockedWithoutPriceBypass = findBlockedMatch(trimmed, {
      allowPriceNegotiation: false,
      allowPhoneNumbers,
    })

    if (blockedWithoutPriceBypass) {
      return buildBlockedResult(blockedWithoutPriceBypass, 'single')
    }

    return {
      allowed: true,
      ok: true,
      reason: null,
      matchedPattern: null,
      sanitizedBody: trimmed,
      context: 'single',
    }
  }

  const blocked = findBlockedMatch(trimmed, { allowPhoneNumbers })

  if (blocked) {
    return buildBlockedResult(blocked, 'single')
  }

  return {
    allowed: true,
    ok: true,
    reason: null,
    matchedPattern: null,
    sanitizedBody: trimmed,
    context: 'single',
  }
}

export function validateMarketplaceMessageWithContext(
  body,
  recentMessages = [],
  options = {},
) {
  const {
    senderId = null,
    maxMessages = MESSAGE_CONTEXT_MAX_RECENT_MESSAGES,
    withinMinutes = MESSAGE_CONTEXT_WINDOW_MINUTES,
    now = new Date(),
  } = options
  const allowPhoneNumbers = resolveAllowPostPaymentContact(options)
  const singleResult = validateMarketplaceMessage(body, { allowPhoneNumbers })

  if (!singleResult.allowed) {
    return singleResult
  }

  const trimmed = singleResult.sanitizedBody ?? body?.trim() ?? ''
  const recent = selectRecentTextMessagesForContext(recentMessages, senderId, {
    maxMessages,
    withinMinutes,
    now,
  })
  const recentBodies = recent.map((message) => message.body.trim())
  const sequenceResult = validateMessageSequence(recentBodies, trimmed, { allowPhoneNumbers })

  if (sequenceResult) {
    return sequenceResult
  }

  return {
    ...singleResult,
    context: recentBodies.length > 0 ? 'context_checked' : 'single',
  }
}

export function validateOptionalMarketplaceMessage(body) {
  const trimmed = body?.trim() ?? ''

  if (!trimmed) {
    return {
      allowed: true,
      ok: true,
      reason: null,
      matchedPattern: null,
      sanitizedBody: '',
      context: 'single',
    }
  }

  return validateMarketplaceMessage(trimmed, { allowPhoneNumbers: false })
}

export function logBlockedMarketplaceMessage(details = {}) {
  if (typeof import.meta !== 'undefined' && import.meta.env?.DEV) {
    console.warn('[marketplace-message] blocked', details)
  }
}
