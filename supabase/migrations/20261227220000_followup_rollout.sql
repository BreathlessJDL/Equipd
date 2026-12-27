-- No schedule or activation. Preview and claim use the same eligibility and limits.
create function public.followup_queue(
  p_start_at timestamptz, p_enquiries integer, p_availability integer,
  p_since timestamptz, p_total integer
) returns table(job_key text, template text, recipient uuid, listing uuid, thread uuid,
                stage integer, due_at timestamptz, cohort text, items bigint, priority bigint)
language sql stable security invoker set search_path = '' as $$
  with limits as (
    select (date_trunc('day',now() at time zone 'Europe/London') at time zone 'Europe/London') as midnight
  ), budget as (
    -- Pending and uncertain sends also consume capacity.
    select p_enquiries - count(*) filter(where template_key='seller_enquiry_reminder' and created_at>=midnight) as enquiries,
      least(p_availability - count(*) filter(where template_key='listing_availability_check' and created_at>=midnight),
            p_total - count(*) filter(where template_key='listing_availability_check' and created_at>=p_since)) as availability
    from public.transactional_email_log cross join limits
    where created_at>=least(midnight,p_since)
      and template_key in ('listing_availability_check','seller_enquiry_reminder')
  ), eligible as (
    select j.*, p.last_active_at
    from public.due_seller_followups(case when p_enquiries>0 then p_start_at else now() end) j
    join public.profiles p on p.id=j.recipient
    where (j.stage>0 and p_enquiries>0)
       or (j.stage=0 and p_availability>0 and p_total>0 and p_since<=now()
           and not exists(select from public.transactional_email_log t
             where t.recipient_user_id=j.recipient and t.status in ('pending','sent')
               and t.created_at>now()-interval '7 days'))
  ), stock as (
    select l.id,l.seller_id from eligible e
    join public.listings l on e.stage=0 and l.seller_id=e.recipient
    left join public.listing_availability_confirmations a on a.listing_id=l.id and a.seller_id=l.seller_id
    where public.listing_is_publicly_visible(l) and l.source is distinct from 'import'
      and coalesce(l.quantity_reserved,0)=0
      and greatest(l.published_at,l.created_at,a.confirmed_at)<=now()-interval '30 days'
  ), buyers as (
    select id from public.profiles
    where not coalesce(is_admin,false) and not coalesce(is_official_equipd,false)
      and not coalesce(is_suspended,false) and deleted_at is null and deletion_requested_at is null
  ), signals as (
    select s.seller_id,count(*) as n,
      bool_or(exists(select from public.conversations c join buyers b on b.id=c.buyer_id
        where c.listing_id=s.id and c.seller_id=s.seller_id and b.id<>s.seller_id and (
          exists(select from public.messages m where m.conversation_id=c.id and m.sender_id=b.id
            and m.message_type='text' and m.created_at>=now()-interval '90 days')
          or exists(select from public.offers o where o.conversation_id=c.id and o.listing_id=s.id
            and o.buyer_id=b.id and o.seller_id=s.seller_id and coalesce(o.direction,'buyer_to_seller')='buyer_to_seller'
            and o.created_at>=now()-interval '90 days')))) as enquiry,
      bool_or(exists(select from public.saved_listings x join buyers b on b.id=x.user_id
        where x.listing_id=s.id and b.id<>s.seller_id and x.created_at>=now()-interval '30 days')) as saved
    from stock s group by s.seller_id
  ), ranked as (
    select e.*,s.n,case when e.stage>0 then 'conversation'
      when s.enquiry then 'enquiry' when s.saved then 'saved' when s.n>1 then 'multiple'
      when e.last_active_at>=now()-interval '90 days' then 'active' else 'inactive' end as segment,
      row_number() over(partition by e.template order by s.enquiry desc,s.saved desc,
        (s.n>1) desc,case when e.stage=0 then e.last_active_at end desc nulls last,e.due_at,e.recipient) as pos
    from eligible e left join signals s on s.seller_id=e.recipient
    where e.stage>0 or s.n>0
  )
  select r.job_key,r.template,r.recipient,r.listing,r.thread,r.stage,r.due_at,r.segment,r.n,r.pos
  from ranked r cross join budget b
  where r.pos<=case when r.stage>0 then b.enquiries else b.availability end
  order by (r.stage>0) desc,r.pos
  limit 25
$$;

create function public.claim_queued_followup(
  p_start_at timestamptz, p_enquiries integer, p_availability integer,
  p_since timestamptz, p_total integer, p_recipient uuid, p_key text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare log_id uuid;
begin
  -- Serialize across recipients so concurrent invocations cannot spend the same slot.
  perform pg_advisory_xact_lock(hashtextextended('equipd:followup-budget',0));
  perform pg_advisory_xact_lock(hashtextextended('seller-followup:'||p_recipient,0));
  insert into public.transactional_email_log(template_key,recipient_user_id,related_listing_id,idempotency_key)
  select template,recipient,listing,job_key
  from public.followup_queue(p_start_at,p_enquiries,p_availability,p_since,p_total)
  where recipient=p_recipient and job_key=p_key
  on conflict(idempotency_key) do nothing returning id into log_id;
  return log_id;
end $$;

revoke all on function public.followup_queue(timestamptz,int,int,timestamptz,int),
  public.claim_queued_followup(timestamptz,int,int,timestamptz,int,uuid,text) from public,anon,authenticated;
grant execute on function public.followup_queue(timestamptz,int,int,timestamptz,int),
  public.claim_queued_followup(timestamptz,int,int,timestamptz,int,uuid,text) to service_role;
-- Retire the uncapped worker path.
revoke execute on function public.claim_seller_followup(timestamptz,uuid,text) from service_role;

-- Aggregates only. Pass the same five settings as the worker for a next-run preview.
create function public.followup_report(
  p_start_at timestamptz, p_enquiries integer, p_availability integer,
  p_since timestamptz, p_total integer
) returns jsonb language sql stable security invoker set search_path = '' as $$
  with preview as (
    select cohort,stage,count(*) as recipients,sum(items) as listings
    from public.followup_queue(p_start_at,p_enquiries,p_availability,p_since,p_total)
    group by cohort,stage
  ), sends as (
    select d.*,l.recipient_user_id
    from public.marketplace_email_delivery d join public.transactional_email_log l using(id)
    where (d.template_key='listing_availability_check' and d.created_at>=p_since)
       or (d.template_key='seller_enquiry_reminder' and d.created_at>=p_start_at)
  ), outcomes as (
    select template_key,send_status,delivery_status,count(*) as attempts
    from sends group by template_key,send_status,delivery_status
  ), responses as (
    select distinct a.seller_id,a.listing_id from sends s
    join public.listing_availability_confirmations a on a.seller_id=s.recipient_user_id
    where s.template_key='listing_availability_check' and s.send_status='sent'
      and a.confirmed_at between s.sent_at and s.sent_at+interval '72 hours'
  )
  select jsonb_build_object(
    'next_run',coalesce((select jsonb_agg(p) from preview p),'[]'::jsonb),
    'outcomes',coalesce((select jsonb_agg(o) from outcomes o),'[]'::jsonb),
    'availability_claims',(select count(*) from sends where template_key='listing_availability_check'),
    'confirming_sellers_72h',(select count(distinct seller_id) from responses),
    'listings_confirmed_72h',(select count(*) from responses))
$$;
revoke all on function public.followup_report(timestamptz,int,int,timestamptz,int) from public,anon,authenticated;
grant execute on function public.followup_report(timestamptz,int,int,timestamptz,int) to service_role;
