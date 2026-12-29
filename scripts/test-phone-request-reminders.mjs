import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import {
  shouldShowPhoneReminder,
  validateMarketplaceMessage,
  validateMarketplaceMessageWithContext,
  validateOptionalMarketplaceMessage,
} from '../src/lib/marketplaceMessageValidation.js'

const requests = [
  "What's your number?", 'Could I get your mobile?', 'send me ur number',
  'Can you share your phone?', 'Can I have a number?', 'Mobile no please',
  'What number can I call you on?', 'Give me a ring', 'Can I text you?',
  'Please send your\ncontact number', '07700 900123', '20 kg. Can I have your number?',
  'I can offer £200. My number is 07700 900123',
]
const ordinary = [
  'Can I have your model number?', 'What is the serial number?', 'Can I buy a number of plates?',
  'Does the console connect to your mobile app?', 'Can I use my mobile phone holder?',
  'Would you take £200?', 'What is the number of hours?', 'Delivery within 20 miles?',
]
for (const text of requests) {
  assert(shouldShowPhoneReminder(text, false), text)
  assert(!shouldShowPhoneReminder(text, true), text)
  assert(!validateMarketplaceMessage(text).allowed, text)
  assert(!validateOptionalMarketplaceMessage(text).allowed, text)
  assert(validateMarketplaceMessage(text, { allowPhoneNumbers: true }).allowed, text)
}
for (const text of ordinary) {
  assert(!shouldShowPhoneReminder(text, false), text)
  assert(validateMarketplaceMessage(text).allowed, text)
}
assert(!validateMarketplaceMessageWithContext('number?', [{
  sender_id: 'buyer', created_at: new Date().toISOString(), body: '£100. Can I have your',
}], { senderId: 'buyer' }).allowed)
console.log('PASS phone reminder, contact permissions, offer notes and ordinary queries')

// Optional isolated PostgreSQL, following the seller follow-up test convention.
if (process.argv[2]) {
  const { PGlite } = await import(pathToFileURL(process.argv[2]).href)
  const db = new PGlite()
  const migration = name => readFileSync('supabase/migrations/' + name + '.sql', 'utf8')
  const helpers = migration('20260703150000_prelaunch_security_hardening')
  const checks = migration('20261030120000_messaging_phone_exchange_and_account_deletion')
  const fn = name => 'create or replace function public.' + name
  try {
    await db.exec(`
      create role authenticated;
      create role service_role;
      create schema auth;
      create function auth.role() returns text language sql as $$ select 'authenticated'::text $$;
      create function auth.uid() returns uuid language sql as $$ select current_setting('test.actor')::uuid $$;
      create type public.message_type as enum ('text','system');
      create type public.payment_status as enum ('pending','paid');
      create table conversations(id uuid, listing_id uuid, buyer_id uuid, seller_id uuid);
      create table messages(conversation_id uuid, sender_id uuid, body text, message_type message_type default 'text', created_at timestamptz default now());
      create table payments(id uuid, status payment_status);
      create table orders(listing_id uuid, buyer_id uuid, seller_id uuid, payment_id uuid, fulfilment_status text);
      ${helpers.slice(helpers.indexOf(fn('marketplace_message_block_message')), helpers.indexOf(fn('marketplace_message_is_blocked')))}
      ${checks.slice(checks.indexOf(fn('assert_marketplace_message_allowed')), checks.indexOf('revoke all on function public.assert_marketplace_message_allowed'))}
      ${migration('20261116140000_post_payment_contact_exchange')}
      ${migration('20261228193000_phone_request_reminders')}
      insert into conversations values (gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid());
      insert into payments values (gen_random_uuid(),'pending');
      insert into orders select c.listing_id,c.buyer_id,c.seller_id,p.id,'awaiting_collection' from conversations c cross join payments p;
    `)
    for (const text of [...requests, ...ordinary]) {
      const { rows } = await db.query('select marketplace_message_is_blocked($1,false) unpaid, marketplace_message_is_blocked($1,true) paid', [text])
      assert.deepEqual(rows[0], { unpaid: requests.includes(text), paid: false }, text)
    }
    const send = text => db.query('insert into messages(conversation_id,sender_id,body) select id,auth.uid(),$1 from conversations', [text])
    for (const role of ['buyer_id','seller_id']) {
      await db.exec("select set_config('test.actor'," + role + "::text,false) from conversations")
      await db.exec("update payments set status='pending'")
      await assert.rejects(send("What's your number?"), /contact details/)
      await db.exec("update payments set status='paid'")
      await send('What is your number?')
      await send('07700 900123')
      await assert.rejects(send('Pay by bank transfer'), /safety|Equipd/)
    }
    console.log('PASS isolated PostgreSQL migration and message insert trigger for both participants')
  } finally {
    await db.close()
  }
}
