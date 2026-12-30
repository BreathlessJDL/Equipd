// Decisions are based on retrieved Stripe objects, never the browser return URL.
export function checkIntent(row, intent) {
  const amount = row.price_pence + row.protection
  if (intent.metadata?.buy_now_id !== row.id || (row.intent_id && row.intent_id !== intent.id)
      || intent.capture_method !== 'manual' || intent.currency !== 'gbp' || intent.amount !== amount) {
    throw new Error('Unexpected payment intent')
  }
  if (intent.status === 'canceled') return 'release'
  if (intent.status === 'succeeded' && intent.amount_received === amount
      && row.state === 'capturing' && intent.latest_charge?.captured) return 'paid'
  if (intent.status === 'requires_capture' && intent.amount_capturable === amount) {
    if (row.state === 'cancelling') return 'cancel'
    if (row.state === 'capturing') return 'capture'
    if (row.state === 'checkout') return 'authorise'
    if (row.state === 'authorised') return 'wait'
  }
  throw new Error('Payment requires reconciliation')
}

export function reminderStage(row, now) {
  const elapsed = (now - Date.parse(row.authorised_at)) / 3600000
  if (row.state !== 'authorised' || now >= Date.parse(row.deadline)) return null
  const stage = elapsed >= 20 ? 20 : elapsed >= 6 ? 6 : 0
  return stage > row.notice_stage ? stage : null
}
