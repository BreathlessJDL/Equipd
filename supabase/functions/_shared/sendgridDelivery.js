import { createHash, createPublicKey, verify } from 'node:crypto'
import { Buffer } from 'node:buffer'

const types = new Set(['processed', 'delivered', 'deferred', 'bounce', 'dropped'])
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const maxBytes = 4 * 1024 * 1024

export async function handleDelivery(request, publicKey, record, recordPreferences) {
  const respond = (status) => new Response(null, { status })
  if (request.method !== 'POST') return respond(405)
  if (!publicKey) return respond(503)
  const timestamp = request.headers.get('X-Twilio-Email-Event-Webhook-Timestamp')
  const signature = request.headers.get('X-Twilio-Email-Event-Webhook-Signature')
  // Allow delayed provider retries. The database deduplicates signed event IDs.
  if (!signature || !/^\d{10}$/.test(timestamp ?? '')) return respond(401)
  const age = Date.now() / 1000 - Number(timestamp)
  if (age < -300 || age > 25 * 3600) return respond(401)
  if (Number(request.headers.get('content-length')) > maxBytes) return respond(413)

  let key
  try {
    key = createPublicKey({ key: Buffer.from(publicKey.trim(), 'base64'), format: 'der', type: 'spki' })
    if (key.asymmetricKeyType !== 'ec') return respond(503)
  } catch {
    return respond(503)
  }
  const chunks = []
  let size = 0
  if (!request.body) return respond(400)
  for await (const chunk of request.body) {
    size += chunk.length
    if (size > maxBytes) return respond(413)
    chunks.push(chunk)
  }
  const body = Buffer.concat(chunks)
  try {
    const signed = Buffer.concat([Buffer.from(timestamp), body])
    if (!verify('sha256', signed, key, Buffer.from(signature, 'base64'))) return respond(401)
  } catch {
    return respond(401)
  }

  let events
  try {
    events = JSON.parse(body.toString('utf8'))
  } catch {
    return respond(400)
  }
  if (!Array.isArray(events)) return respond(400)
  const rows = []
  const preferences = []
  for (const event of events) {
    if (!event) continue
    if (typeof event.sg_event_id !== 'string' || !event.sg_event_id || event.sg_event_id.length > 512) continue
    if (!Number.isSafeInteger(event.timestamp) || event.timestamp <= 0 || event.timestamp > Date.now() / 1000 + 300) continue
    const groupEvent = event.event === 'group_unsubscribe' || event.event === 'group_resubscribe'
    if (event.event === 'unsubscribe' || (groupEvent && String(event.asm_group_id) === '37728')) {
      if (typeof event.email !== 'string' || !event.email.includes('@')) continue
      preferences.push({
        event_id: event.sg_event_id,
        kind: event.event,
        address_key: createHash('sha256').update(event.email.trim().toLowerCase()).digest('hex'),
        occurred_at: new Date(event.timestamp * 1000).toISOString(),
      })
      continue
    }
    if (!types.has(event.event) || !uuid.test(event.equipd_email_log_id)) continue
    rows.push({
      event_id: event.sg_event_id,
      log_id: event.equipd_email_log_id,
      outcome: event.event === 'bounce' && event.type === 'blocked' ? 'blocked' : event.event,
      occurred_at: new Date(event.timestamp * 1000).toISOString(),
    })
  }
  try {
    if (preferences.length) await recordPreferences(preferences)
    if (rows.length) await record(rows)
    return respond(204)
  } catch {
    // Ask SendGrid to retry. Never log the original event or database error details.
    return respond(503)
  }
}
