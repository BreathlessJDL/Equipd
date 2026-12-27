import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { runFollowups, followupContent } from '../supabase/functions/_shared/sellerFollowups.js'

const env = key => ({
  ENQUIRY_REMINDERS_ENABLED: 'true', ENQUIRY_DAILY_LIMIT: '20',
  SELLER_FOLLOWUPS_ENABLED: 'true', EMAIL_DRY_RUN: 'false',
  SELLER_FOLLOWUPS_START_AT: '2026-12-27T00:00:00Z',
}[key] ?? 'stub')
const job = { template: 'seller_enquiry_reminder', thread: 'thread', stage: 24, recipient: 'seller', job_key: 'key' }
const actions = []
let claim = 'log'
const mock = {
  rpc: name => name === 'followup_queue'
    ? { data: [job] } : { data: claim },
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
const config = changes => key => changes[key] ?? env(key)
assert.deepEqual(await runFollowups(null, config({ENQUIRY_REMINDERS_ENABLED:'false'}), fakeSend), { disabled:true })
for (const value of ['', '0', '-1', '9.9', '10abc']) {
  await assert.rejects(runFollowups(null, config({ENQUIRY_DAILY_LIMIT:value}), fakeSend), /Invalid/)
}
const pilot = config({
  ENQUIRY_REMINDERS_ENABLED:'false', AVAILABILITY_CHECKS_ENABLED:'true',
  AVAILABILITY_START_AT:'2026-12-28T10:00:00Z', AVAILABILITY_DAILY_LIMIT:'10', AVAILABILITY_TOTAL_LIMIT:'10',
})
await assert.rejects(runFollowups(null, config({AVAILABILITY_CHECKS_ENABLED:'true'}), fakeSend))
const disabledChannel = await runFollowups({...mock, rpc(name,args) {
  assert.equal(name,'followup_queue')
  assert.deepEqual(args,{p_start_at:null,p_enquiries:0,p_availability:10,p_since:'2026-12-28T10:00:00.000Z',p_total:10})
  return {data:[job]}
}},pilot,fakeSend)
assert.equal(disabledChannel.sent,0)
const availabilityMock = {...mock, rpc(name,args) {
  assert.equal(args.p_total,10)
  if (name==='followup_queue') return {data:[{template:'listing_availability_check',recipient:'seller',job_key:'availability',stage:0}]}
  assert.equal(name,'claim_queued_followup')
  assert.equal(args.p_key,'availability')
  return {data:'log'}
}}
const result = await runFollowups(availabilityMock,pilot,payload => {
  assert.equal(payload.templateKey,'listing_availability_check')
  return {ok:true}
})
assert.equal(result.sent,1)
assert.equal(actions.pop(),'sent')
await runFollowups(mock, env, fakeSend)
await runFollowups(mock, env, () => { throw Error('offline') })
claim = null
await runFollowups(mock, env, fakeSend)
assert.deepEqual(actions, ['send','sent','failed'])
for (const stage of [24, 72]) {
  const data = followupContent({ ...job, stage }, 'https://example.invalid')
  assert.equal(data.title, 'Someone is waiting for your reply')
  assert.doesNotMatch(JSON.stringify(data), /buyer|seller/i)
}
for (const name of ['seller_enquiry_reminder', 'listing_availability_check']) {
  const html = readFileSync('emails/sendgrid/' + name + '.html', 'utf8')
  const header = html.split('<!-- Header -->')[1].split('{{#if tagline}}')[0]
  assert.equal(header.match(/<img\b/g)?.length, 1)
  assert.ok(header.includes('src="{{logo_url}}"'))
  assert.ok(html.includes('<meta name="color-scheme" content="light only"'))
  assert.ok(html.includes('<meta name="supported-color-schemes" content="light only"'))
  assert.doesNotMatch(html, /prefers-color-scheme|data-ogsc|apple-touch-icon|email-wordmark|filter:/)
  if (name === 'seller_enquiry_reminder') {
    assert.doesNotMatch(html.replace(/<!--.*?-->/gs, ''), /buyer|seller/i)
    assert.doesNotMatch(readFileSync('emails/sendgrid/' + name + '.txt', 'utf8'), /buyer|seller/i)
  }
}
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
    await sql('alter table offers add column updated_at timestamptz')
    await sql(migration('20261227210000_two_way_enquiry_reminders'))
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
    await sql(`begin; reset role;
      insert into messages values (${thread},${buyer},'text',now()-interval '1 hour'),
        (${thread},${seller},'system',now())`)
    assert.equal((await due())[0].job_key, first)
    await sql('rollback')
    await sql(`begin; reset role;
      update messages set created_at=now()-interval '6 days';
      insert into messages values (${thread},${seller},'text',now()-interval '73 hours')`)
    const [reply] = await due()
    assert.equal(reply.recipient, buyer.slice(1,-1))
    assert.equal(reply.stage,72)
    assert.equal(await reserve(reply.job_key),null)
    await sql(`insert into messages values (${thread},${buyer},'text',now())`)
    await stages([])
    await sql('rollback')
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
    await sql(`begin; insert into offers values
      (${thread},${item},${buyer},${seller},'seller_to_buyer','pending',now()-interval '25 hours')`)
    const [counter] = await due()
    assert.equal(counter.recipient, buyer.slice(1,-1))
    assert.equal(counter.stage,24)
    const claimBuyer = async () => (await rows(`select claim_seller_followup(${since},${buyer},'${counter.job_key}') id`))[0].id
    assert.ok(await claimBuyer())
    assert.equal(await claimBuyer(),null)
    await sql("rollback")
    await sql(`begin; insert into messages values (${thread},${buyer},'text',now()-interval '26 hours')`)
    await stages([24])
    await sql("update offers set status='withdrawn', updated_at=now()")
    await stages([])
    await sql('rollback')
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
    await sql(`alter table profiles add column last_active_at timestamptz;
      create table saved_listings(user_id uuid,listing_id uuid,created_at timestamptz);
      grant select on saved_listings to service_role;`)
    await sql(migration('20261227220000_followup_rollout'))
    const args = `${since},0,1,${since},2`
    const queue = (params=args) => rows('select * from followup_queue('+params+')')
    const report = async () => (await rows('select followup_report('+args+') as report'))[0].report
    const take = async j => (await rows(`select claim_queued_followup(${args},'${j.recipient}','${j.job_key}') id`))[0].id
    await sql('set role authenticated')
    await assert.rejects(queue, /permission denied/)
    await assert.rejects(report, /permission denied/)
    await sql('set role service_role')
    await assert.rejects(() => reserve(first), /permission denied/)
    await sql(`reset role; delete from transactional_email_log; update listings set status='active';
      update offers set status='pending';
      insert into profiles(id,last_active_at) values (${uid(5)},now()),(${uid(6)},now()),(${uid(7)},now()),(${uid(8)},null);
      insert into listings select gen_random_uuid(),p.id,now()-interval '50 days',null,'manual',0,'active'
        from profiles p where id not in (${seller},${buyer});
      insert into listings values(gen_random_uuid(),${uid(6)},now()-interval '50 days',null,'manual',0,'active');
      insert into saved_listings select ${buyer},id,now() from listings where seller_id=${uid(5)};
      insert into saved_listings select seller_id,id,now() from listings where seller_id=${uid(8)};
      set role service_role`)
    const all = `${since},0,10,${since},10`
    assert.deepEqual((await queue(all)).map(j=>j.cohort),['enquiry','saved','multiple','active','inactive'])
    assert.deepEqual((await queue(`${since},1,0,null,0`)).map(j=>j.stage),[24])
    assert.deepEqual((await queue(`${since},1,1,${since},1`)).map(j=>j.cohort),['conversation','saved'])
    assert.deepEqual(await queue(`${since},0,1,now()+interval '1 hour',1`),[])
    await sql(`begin; reset role; insert into transactional_email_log(template_key,recipient_user_id,status,created_at)
      values('message_received',${seller},'sent',now()-interval '6 days');set role service_role`)
    assert.equal((await queue())[0].cohort,'saved')
    await sql('rollback')
    const [top,second] = await queue(all)
    assert.equal((await report()).next_run[0].cohort,'enquiry')
    assert.ok(await take(top))
    assert.equal(await take(second),null)
    assert.deepEqual(await queue(),[])
    await sql(`reset role; update transactional_email_log set status='sent',sent_at=now()-interval '1 day',
      created_at=now()-interval '1 day';
      update listing_availability_confirmations set confirmed_at=now(); set role service_role`)
    assert.equal((await report()).confirming_sellers_72h,1)
    assert.equal((await report()).outcomes[0].delivery_status,'unknown')
    assert.ok(await take(second))
    await sql("reset role; update transactional_email_log set created_at=now()-interval '2 days'; set role service_role")
    assert.deepEqual(await queue(),[])
    assert.equal((await report()).availability_claims,2)
    assert.equal((await queue(all)).length,3)
    console.log('Queue priority, separate switches, cooldown, daily and cumulative caps and aggregate reporting passed')
    console.log('Isolated PostgreSQL eligibility, claims, cooldowns, ownership and confirmation checks passed')
  } finally {
    await db.close()
  }
}
