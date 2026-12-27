-- Preserve the existing cron interface, service-only grants and availability checks.
-- Each uninterrupted run of messages from one participant is one turn.
create or replace function public.due_seller_followups(p_start_at timestamptz)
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
  ), threads as (
    select c.id, c.listing_id, c.buyer_id, c.seller_id
    from public.conversations c
    join stock l on l.id=c.listing_id and l.seller_id=c.seller_id
    join participants b on b.id=c.buyer_id
    where c.buyer_id<>c.seller_id
      and not exists (select from public.orders o where o.listing_id=c.listing_id
                      and o.buyer_id=c.buyer_id and o.seller_id=c.seller_id)
  ), events as (
    select c.id, m.created_at as happened, m.sender_id as author
    from threads c join public.messages m on m.conversation_id=c.id
    where m.message_type='text' and m.sender_id in (c.buyer_id,c.seller_id)
    union all
    -- A resolved offer closes the preceding turn. A counter is a fresh pending offer.
    -- A counter and its parent update can share a transaction timestamp.
    select c.id, case when o.status in ('pending','countered') then o.created_at
                      else greatest(o.created_at,o.updated_at) end,
      case when o.status='pending' then
        case coalesce(o.direction,'buyer_to_seller')
          when 'buyer_to_seller' then c.buyer_id
          when 'seller_to_buyer' then c.seller_id
        end
      end
    from threads c join public.offers o on o.conversation_id=c.id
      and o.listing_id=c.listing_id and o.buyer_id=c.buyer_id and o.seller_id=c.seller_id
  ), latest as (
    select c.id, c.listing_id, c.buyer_id, c.seller_id,
      max(e.happened) filter (where e.author=c.buyer_id) as buyer_at,
      max(e.happened) filter (where e.author=c.seller_id) as seller_at,
      max(e.happened) filter (where e.author is null) as resolved_at
    from threads c join events e on e.id=c.id
    group by c.id,c.listing_id,c.buyer_id,c.seller_id
  ), unanswered as (
    -- Only events after the opposite participant's last action count.
    -- Equal timestamps are ambiguous, so neither party gets a reminder.
    select c.id, c.listing_id,
      case when e.author=c.buyer_id then c.seller_id else c.buyer_id end as target_id,
      min(e.happened) as at_time,
      case when min(e.happened)<=now()-interval '72 hours' then 72 else 24 end as hours
    from latest c join events e on e.id=c.id
    where e.author is not null and e.happened > greatest(
      c.resolved_at, case when e.author=c.buyer_id then c.seller_at else c.buyer_at end,
      '-infinity'::timestamptz)
    group by c.id,c.listing_id,c.buyer_id,c.seller_id,e.author
    having min(e.happened)>=p_start_at
      and min(e.happened) between now()-interval '7 days' and now()-interval '24 hours'
  ), jobs as (
    select 'enquiry:'||id||':'||target_id||':'||extract(epoch from at_time)||':'||hours as k,
      'seller_enquiry_reminder' as kind, target_id, listing_id, id as conversation_id,
      hours, at_time + make_interval(hours=>hours) as due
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
  select distinct on (j.target_id) j.k,j.kind,j.target_id,j.listing_id,j.conversation_id,j.hours,j.due
  from jobs j
  where p_start_at<=now()
    and not exists (select from public.transactional_email_log t where t.idempotency_key=j.k)
    and not exists (select from public.transactional_email_log t where t.recipient_user_id=j.target_id
        and t.template_key in ('listing_availability_check','seller_enquiry_reminder')
        and t.created_at>now()-interval '24 hours')
  order by j.target_id,(j.hours>0) desc,j.due,j.k
$$;
