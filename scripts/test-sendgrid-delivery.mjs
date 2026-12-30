import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { handleDelivery } from '../supabase/functions/_shared/sendgridDelivery.js'
import { sendTransactionalEmail } from '../supabase/functions/_shared/transactionalEmailCore.js'
import { EMAIL_TEMPLATE_REQUIRED_FIELDS } from '../supabase/functions/_shared/emailTemplateConfig.js'

const logId = randomUUID()
for (const templateKey of ['message_received', 'offer_received', 'counter_offer_received', 'seller_enquiry_reminder', 'listing_availability_check', 'welcome']) {
  let payload
  const result = await sendTransactionalEmail({
    to: 'seller@example.invalid', templateKey, emailLogId: logId,
    dynamicData: Object.fromEntries(EMAIL_TEMPLATE_REQUIRED_FIELDS[templateKey].map(key => [key, 'example'])),
  }, {
    getEnv: key => key.startsWith('SENDGRID_TEMPLATE_') ? 'd-' + 'a'.repeat(32)
      : ({ SENDGRID_API_KEY: 'fake', SENDGRID_FROM_EMAIL: 'test@example.invalid' })[key] || '',
    log() {},
    sendViaApi: async args => { payload = args.payload; return { ok: true } },
  })
  assert.ok(result.ok, result.error)
  assert.deepEqual(payload.personalizations[0].custom_args,
    templateKey === 'welcome' ? undefined : { equipd_email_log_id: logId })
}

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const key = publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
const now = Math.floor(Date.now() / 1000)
const events = ['delivered','deferred','processed','bounce','dropped','bounce','open'].map((event, i) => ({
  event, sg_event_id: 'event-' + i, equipd_email_log_id: logId, timestamp: now - i,
  type: i === 5 ? 'blocked' : undefined, email: 'private@example.invalid', reason: 'private',
}))
events.push({ ...events[0], equipd_email_log_id: undefined }, { ...events[1], sg_event_id: null })
const raw = JSON.stringify(events, null, 2)
function request(body = raw, timestamp = now, signed = body) {
  return new Request('https://example.invalid', { method: 'POST', body, headers: {
    'X-Twilio-Email-Event-Webhook-Timestamp': String(timestamp),
    'X-Twilio-Email-Event-Webhook-Signature': sign('sha256', Buffer.from(timestamp + signed), privateKey).toString('base64'),
  } })
}
let rows
const capture = async batch => { rows = batch }
assert.equal((await handleDelivery(request(), '', capture)).status, 503)
assert.equal((await handleDelivery(request(raw + ' ', now, raw), key, capture)).status, 401)
assert.equal((await handleDelivery(request(raw, now - 100000), key, capture)).status, 401)
assert.equal((await handleDelivery(request('{'), key, capture)).status, 400)
assert.equal((await handleDelivery(request('[]'), key, capture)).status, 204)
assert.equal(rows, undefined)
assert.equal((await handleDelivery(request(), key, async () => { throw Error() })).status, 503)
assert.equal((await handleDelivery(request(), key, capture)).status, 204)
assert.deepEqual(rows.map(r => r.outcome), ['delivered','deferred','processed','bounce','dropped','blocked'])
assert.doesNotMatch(JSON.stringify(rows), /private|reason|email/)
console.log('Mocked sending, signed event handling, privacy and retry tests passed')

const unsubscribe = {event:'group_unsubscribe',asm_group_id:37728,sg_event_id:'stop',email:' Seller@example.invalid ',timestamp:now}
const mixed = JSON.stringify([events[0],unsubscribe,{...unsubscribe,asm_group_id:42},
  {...unsubscribe,sg_event_id:'global',event:'unsubscribe',asm_group_id:undefined},
  {...unsubscribe,sg_event_id:'restore',event:'group_resubscribe'},
  {...unsubscribe,email:undefined}, {...unsubscribe,sg_event_id:''}])
let preferences
const collect = async batch => { preferences = batch }
assert.equal((await handleDelivery(request(mixed,now,raw),key,capture,collect)).status,401)
assert.equal(preferences,undefined)
assert.equal((await handleDelivery(request(mixed),key,capture,async()=>{throw Error()})).status,503)
assert.equal((await handleDelivery(request(mixed),key,async batch=>assert.equal(batch.length,1),collect)).status,204)
assert.deepEqual(preferences.map(x=>x.kind),['group_unsubscribe','unsubscribe','group_resubscribe'])
assert.equal(preferences[0].address_key,createHash('sha256').update('seller@example.invalid').digest('hex'))
assert.doesNotMatch(JSON.stringify(preferences),/@|email|reason/)
console.log('Signed seller opt-outs, group isolation, privacy and retries passed')

// Optional in-memory PostgreSQL integration. No network clients or database URLs.
if (process.argv[2]) {
  const { PGlite } = await import(pathToFileURL(process.argv[2]).href)
  const db = new PGlite()
  await db.exec(`
    create role service_role bypassrls;
    create role anon;
    create role authenticated;
    create table public.transactional_email_log(id uuid primary key, template_key text, created_at timestamptz, sent_at timestamptz, status text);
    grant select on public.transactional_email_log to service_role;
    insert into public.transactional_email_log(id,template_key,status) values
      ('${logId}','message_received','sent'),(gen_random_uuid(),'offer_received','sent');
  `)
  await db.exec(readFileSync('supabase/migrations/20261227150000_sendgrid_delivery.sql','utf8'))
  for (const role of ['anon','authenticated']) {
    await db.exec('set role ' + role)
    await assert.rejects(db.query('select * from public.marketplace_email_delivery'), /permission denied/)
    await assert.rejects(db.query("select public.record_sendgrid_delivery('[]')"), /permission denied/)
    await assert.rejects(db.query('select * from public.sendgrid_delivery_events'), /permission denied/)
    await db.exec('reset role')
  }
  await db.exec('set role service_role')
  const record = batch => db.query('select public.record_sendgrid_delivery($1)', [JSON.stringify(batch)])
  await record([rows[0], rows[0], { ...rows[1], log_id: randomUUID() }])
  await record(rows)
  await record(rows.slice(1))
  assert.equal((await db.query('select count(*)::int n from public.sendgrid_delivery_events')).rows[0].n, 6)
  assert.deepEqual((await db.query('select delivery_status,send_status from public.marketplace_email_delivery order by template_key')).rows,
    [{ delivery_status: 'delivered', send_status: 'sent' }, { delivery_status: 'unknown', send_status: 'sent' }])
  await db.close()
  console.log('Isolated PostgreSQL migration, permissions, deduplication and status tests passed')
}
