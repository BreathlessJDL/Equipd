import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { runFollowups, followupContent } from '../supabase/functions/_shared/sellerFollowups.js'

const env = key => ({
  SELLER_FOLLOWUPS_ENABLED: 'true', EMAIL_DRY_RUN: 'false',
  SELLER_FOLLOWUPS_START_AT: '2026-12-27T00:00:00Z',
}[key] ?? 'stub')
const job = { template: 'seller_enquiry_reminder', thread: 'thread', stage: 24, recipient: 'seller', job_key: 'key' }
const actions = []
let claim = 'log'
const mock = {
  rpc: name => name === 'due_seller_followups'
    ? { order: () => ({ limit: () => ({ data: [job] }) }) } : { data: claim },
  auth: { admin: { getUserById: id => {
    assert.equal(id, 'seller')
    return { data: { user: { email: 'seller@example.invalid', email_confirmed_at: 'verified' } } }
  } } },
  from: () => ({ update: row => ({ eq: (_, id) => { assert.equal(id, 'log'); actions.push(row.status); return {} } }) }),
}
const fakeSend = payload => {
  assert.equal(payload.to, 'seller@example.invalid')
  assert.match(payload.dynamicData.cta_url, /messages\/thread$/)
  assert.equal(payload.emailLogId, 'log')
  actions.push('send')
  return { ok: true }
}
assert.deepEqual(await runFollowups(null, () => '', fakeSend), { disabled: true })
assert.deepEqual(await runFollowups(null, key => key === 'EMAIL_DRY_RUN' ? 'true' : env(key), fakeSend), { disabled: true })
await runFollowups(mock, env, fakeSend)
await runFollowups(mock, env, () => { throw Error('offline') })
claim = null
await runFollowups(mock, env, fakeSend)
assert.deepEqual(actions, ['send','sent','failed'])
assert.match(followupContent({ ...job, stage: 72 }, 'https://example.invalid').subject, /Final/)
assert.match(followupContent({ template: 'listing_availability_check' }, 'https://example.invalid').cta_url, /my-listings\?review=availability/)
console.log('Disabled, mock send, failed send, stale claim and CTA checks passed')

// Optional in-memory PostgreSQL only. Never read project connection settings.
if (process.argv[2]) {
  const { PGlite } = await import(pathToFileURL(process.argv[2]).href)
  const db = new PGlite()
  const sql = s => db.exec(s)
  const rows = async s => (await db.query(s)).rows
  const uid = i => "'00000000-0000-4000-8000-00000000000" + i + "'"
  const [seller,buyer,item,thread] = [1,2,3,4].map(uid)
  const migration = name => readFileSync('supabase/migrations/' + name + '.sql', 'utf8')
  try {
    await sql(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
      create table profiles(id uuid primary key, is_admin boolean, is_official_equipd boolean, is_suspended boolean,
        deleted_at timestamptz, deletion_requested_at timestamptz);
      create table listings(id uuid primary key,seller_id uuid,created_at timestamptz,published_at timestamptz,
        source text,quantity_reserved int,status text);
      create function listing_is_publicly_visible(l listings) returns boolean language sql as $$select l.status='active'$$;
      create table conversations(id uuid, listing_id uuid, buyer_id uuid, seller_id uuid);
      create table messages(conversation_id uuid,sender_id uuid,message_type text,created_at timestamptz);
      create table offers(conversation_id uuid,listing_id uuid,buyer_id uuid,seller_id uuid,direction text,status text,created_at timestamptz);
      create table orders(listing_id uuid,buyer_id uuid,seller_id uuid);
      create table transactional_email_log(id uuid primary key default gen_random_uuid(),template_key text,
        recipient_user_id uuid,related_listing_id uuid,idempotency_key text unique,created_at timestamptz default now(),
        status text default 'pending',sent_at timestamptz);
      grant select,insert on all tables in schema public to service_role;
      insert into profiles(id) values (${seller}),(${buyer});
      insert into listings values (${item},${seller},now(),now(),'manual',0,'active');
      insert into conversations values (${thread},${item},${buyer},${seller});
      insert into messages values (${thread},${buyer},'text',now()-interval '23 hours');
    `)
    await sql(migration('20261227150000_sendgrid_delivery'))
    await sql(migration('20261227200000_seller_followups'))
    const since = "now()-interval '10 days'"
    const due = () => rows('select * from due_seller_followups('+since+')')
    const stages = async expected => assert.deepEqual((await due()).map(r => r.stage), expected)
    const reserve = async key => (await rows(`select claim_seller_followup(${since},${seller},'${key}') id`))[0].id
    await sql('set role authenticated')
    await assert.rejects(due, /permission denied/)
    await sql('set role service_role')
    await stages([])
    await sql("reset role; update messages set created_at=now()-interval '24 hours'; set role service_role")
    await stages([24])
    assert.equal((await rows("select * from due_seller_followups(now())")).length, 0)
    const first = (await due())[0].job_key
    for (const statement of [
      "update listings set status='sold'", "update listings set quantity_reserved=1",
      "update listings set source='import'", "update profiles set is_suspended=true",
      "update profiles set is_admin=true", "update profiles set deleted_at=now()",
      `insert into orders values (${item},${buyer},${seller})`,
      `insert into messages values (${thread},${seller},'text',now())`,
    ]) {
      await sql('begin; reset role; '+statement+'; set role service_role')
      assert.equal(await reserve(first), null, statement)
      await sql('rollback')
    }
    const logId = await reserve(first)
    assert.ok(logId)
    await db.query('select record_sendgrid_delivery($1)', [JSON.stringify([{
      event_id: 'local', log_id: logId, outcome: 'delivered', occurred_at: new Date().toISOString(),
    }])])
    assert.equal((await rows('select delivery_status from marketplace_email_delivery'))[0].delivery_status,'delivered')
    assert.equal(await reserve(first), null)
    await sql("reset role; update messages set created_at=now()-interval '72 hours'; set role service_role")
    await stages([])
    await sql("reset role; update transactional_email_log set created_at=now()-interval '2 days'; set role service_role")
    await stages([72])
    assert.ok(await reserve((await due())[0].job_key))
    await stages([])
    await sql(`reset role; delete from transactional_email_log; delete from messages; -- isolate offer-only thread
      insert into offers values (${thread},${item},${buyer},${seller},'buyer_to_seller','pending',now()-interval '28 hours')`)
    await stages([24])
    for (const state of ['accepted','withdrawn','rejected','countered']) {
      await sql("update offers set status='"+state+"'")
      await stages([])
    }
    await sql("update listings set created_at=now()-interval '31 days',published_at=now()-interval '31 days'")
    await stages([0])
    await sql(`set role authenticated; set test.uid=${buyer}`)
    const confirm = () => rows(`select confirm_listing_availability(${item})`)
    await assert.rejects(confirm, /unavailable/)
    await sql('set test.uid='+seller)
    await confirm()
    await sql('set test.uid='+buyer)
    assert.equal((await rows('select * from listing_availability_confirmations')).length,0)
    await sql('reset role')
    await stages([])
    await sql("update listing_availability_confirmations set confirmed_at=now()-interval '31 days'")
    await stages([0])
    assert.ok(await reserve((await due())[0].job_key))
    await stages([])
    await sql("update listings set status='sold'")
    await assert.rejects(confirm, /unavailable/)
    console.log('Isolated PostgreSQL eligibility, claims, cooldowns, ownership and confirmation checks passed')
  } finally {
    await db.close()
  }
}
