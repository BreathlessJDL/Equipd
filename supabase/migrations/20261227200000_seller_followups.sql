-- Confirmation never republishes inventory or changes listing timestamps.
create table public.listing_availability_confirmations (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  confirmed_at timestamptz not null
);
alter table public.listing_availability_confirmations enable row level security;
revoke all on public.listing_availability_confirmations from public, anon, authenticated;
grant select on public.listing_availability_confirmations to authenticated, service_role;
create policy read_own_confirmations on public.listing_availability_confirmations
  for select to authenticated using (seller_id = (select auth.uid()));

create function public.confirm_listing_availability(p_listing_id uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  seller uuid := auth.uid();
  stamp timestamptz;
begin
  perform 1 from public.listings l
  where l.id = p_listing_id and l.seller_id = seller
    and public.listing_is_publicly_visible(l) and coalesce(l.quantity_reserved,0) = 0
  for update;
  if not found then
    raise exception 'Listing unavailable for confirmation' using errcode = '42501';
  end if;
  stamp := clock_timestamp();
  insert into public.listing_availability_confirmations values (p_listing_id, seller, stamp)
  on conflict (listing_id) do update set seller_id = excluded.seller_id, confirmed_at = excluded.confirmed_at;
  return stamp;
end $$;
revoke all on function public.confirm_listing_availability(uuid) from public, anon;
grant execute on function public.confirm_listing_availability(uuid) to authenticated;

-- First unanswered enquiry per thread. A later buyer nudge cannot restart the clock.
create function public.due_seller_followups(p_start_at timestamptz)
returns table (job_key text, template text, recipient uuid, listing uuid,
               thread uuid, stage integer, due_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  with participants as (
    select id from public.profiles
    where not coalesce(is_admin,false) and not coalesce(is_official_equipd,false)
      and not coalesce(is_suspended,false) and deleted_at is null and deletion_requested_at is null
  ), stock as (
    select l.id, l.seller_id, greatest(l.published_at,l.created_at,a.confirmed_at) as checked
    from public.listings l join participants s on s.id = l.seller_id
    left join public.listing_availability_confirmations a on a.listing_id=l.id and a.seller_id=l.seller_id
    where public.listing_is_publicly_visible(l) and l.source is distinct from 'import'
      and coalesce(l.quantity_reserved,0)=0
  ), unanswered as (
    select c.*, first_inbound.at_time,
      case when first_inbound.at_time <= now()-interval '72 hours' then 72 else 24 end as hours
    from public.conversations c
    join stock l on l.id=c.listing_id and l.seller_id=c.seller_id
    join participants b on b.id=c.buyer_id
    cross join lateral (
      select min(t) as at_time from (
        select m.created_at as t from public.messages m where m.conversation_id=c.id
          and m.sender_id=c.buyer_id and m.message_type='text'
        union all
        select o.created_at from public.offers o where o.conversation_id=c.id
          and o.listing_id=c.listing_id and o.buyer_id=c.buyer_id and o.seller_id=c.seller_id
          and coalesce(o.direction,'buyer_to_seller')='buyer_to_seller' and o.status='pending'
      ) inbound
    ) first_inbound
    where c.buyer_id<>c.seller_id and first_inbound.at_time >= p_start_at
      and first_inbound.at_time between now()-interval '7 days' and now()-interval '24 hours'
      and not exists (select from public.messages m where m.conversation_id=c.id
                      and m.sender_id=c.seller_id and m.message_type='text')
      and not exists (select from public.offers o where o.conversation_id=c.id
                      and (o.status is distinct from 'pending' or o.direction='seller_to_buyer'))
      and not exists (select from public.orders o where o.listing_id=c.listing_id
                      and o.buyer_id=c.buyer_id and o.seller_id=c.seller_id)
  ), jobs as (
    select 'enquiry:'||id||':'||hours as k, 'seller_enquiry_reminder' as kind,
      seller_id, listing_id, id as conversation_id, hours, at_time + make_interval(hours=>hours) as due
    from unanswered
    union all
    select 'availability:'||s.seller_id||':'||(now() at time zone 'UTC')::date,
      'listing_availability_check',s.seller_id,null,null,0,min(s.checked)+interval '30 days'
    from stock s
    where s.checked<=now()-interval '30 days'
      and not exists (select from public.transactional_email_log t where t.recipient_user_id=s.seller_id
          and t.template_key='listing_availability_check' and t.created_at>now()-interval '30 days')
    group by s.seller_id
  )
  select distinct on (j.seller_id) j.k,j.kind,j.seller_id,j.listing_id,j.conversation_id,j.hours,j.due
  from jobs j
  where p_start_at<=now()
    and not exists (select from public.transactional_email_log t where t.idempotency_key=j.k)
    and not exists (select from public.transactional_email_log t where t.recipient_user_id=j.seller_id
        and t.template_key in ('listing_availability_check','seller_enquiry_reminder')
        and t.created_at>now()-interval '24 hours')
  order by j.seller_id,(j.hours>0) desc,j.due,j.k
$$;

-- Serialize per seller and recheck the entire decision after acquiring the lock.
create function public.claim_seller_followup(p_start_at timestamptz,p_recipient uuid,p_key text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare log_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('seller-followup:'||p_recipient,0));
  insert into public.transactional_email_log(template_key,recipient_user_id,related_listing_id,idempotency_key)
  select template,recipient,listing,job_key from public.due_seller_followups(p_start_at)
  where recipient=p_recipient and job_key=p_key
  on conflict (idempotency_key) do nothing returning id into log_id;
  return log_id;
end $$;
revoke all on function public.due_seller_followups(timestamptz), public.claim_seller_followup(timestamptz,uuid,text)
  from public, anon, authenticated;
grant execute on function public.due_seller_followups(timestamptz), public.claim_seller_followup(timestamptz,uuid,text)
  to service_role;

-- Extend delivery monitoring without changing existing event handling.
create or replace function public.record_sendgrid_delivery(events jsonb)
returns void language sql security invoker set search_path = '' as $$
  insert into public.sendgrid_delivery_events(event_id, log_id, outcome, occurred_at)
  select e.event_id, e.log_id, e.outcome, e.occurred_at
  from jsonb_to_recordset(events) as e(event_id text, log_id uuid, outcome text, occurred_at timestamptz)
  join public.transactional_email_log l on l.id = e.log_id
  where l.template_key in ('message_received', 'offer_received', 'counter_offer_received','seller_enquiry_reminder','listing_availability_check')
  on conflict (event_id) do nothing;
$$;
revoke all on function public.record_sendgrid_delivery(jsonb) from public, anon, authenticated;
grant execute on function public.record_sendgrid_delivery(jsonb) to service_role;

-- One row per notification, including accepted sends with no provider evidence.
create or replace view public.marketplace_email_delivery with (security_invoker = true) as
select l.id, l.template_key, l.created_at, l.sent_at, l.status as send_status,
       coalesce(d.outcome, 'unknown') as delivery_status, d.occurred_at as last_event_at
from public.transactional_email_log l
left join lateral (
  select e.outcome, e.occurred_at
  from public.sendgrid_delivery_events e
  where e.log_id = l.id
  order by (e.outcome not in ('processed','deferred')) desc,
           e.occurred_at desc,
           case e.outcome when 'processed' then 0 when 'delivered' then 1 else 2 end desc,
           e.event_id desc
  limit 1
) d on true
where l.template_key in ('message_received','offer_received','counter_offer_received','seller_enquiry_reminder','listing_availability_check');
revoke all on public.marketplace_email_delivery from public, anon, authenticated, service_role;
grant select on public.marketplace_email_delivery to service_role;
